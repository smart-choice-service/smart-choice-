import { type ChangeEvent, type FormEvent, useState } from 'react';
import {
  useBalanceVisibilityControl,
  useGlobalAccountVisibility,
} from '../../utils/adminPanelStore';
import {
  checkCountryPartnerAvailability,
  getCountryPaymentLabels,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import { useHomeServiceConfig } from '../../utils/homeServiceConfigStore';
import { usePartnerPortal } from '../../utils/partnerPortalStore';
import { useAppTranslations } from '../../utils/appTranslations';
import { HsResilientImage } from './HsResilientImage';
import { BOOKING_SERVICE_OPTIONS } from './initialData';
import { LiveMapWidget } from './LiveMapWidget';
import { PlasterWallIcon } from './PlasterWallIcon';
import { ServiceInvoiceModal } from '../ServiceInvoiceModal';
import type { ServiceBillData } from '../../utils/pdfGenerator';
import type {
  BookingItem,
  CountryItem,
  PreferredPayMethod,
  SmartPartner,
  UserProfile,
} from './types';

export type BookingSubmitPayload = Omit<BookingItem, 'id'>;

interface ServiceBookingScreenProps {
  initialServiceKey: string;
  activeCountry: CountryItem;
  userProfile: UserProfile;
  preferredPayMethod: PreferredPayMethod;
  customerLocation: { label: string; lat: number; lng: number };
  partners: SmartPartner[];
  bookings?: BookingItem[];
  onChangePayMethod: (method: PreferredPayMethod) => void;
  onChangeCustomerLocation: (loc: { label: string; lat: number; lng: number }) => void;
  onBack: () => void;
  onViewRequests: () => void;
  onChatWithPartner: (
    partnerName: string,
    serviceKey: string,
    partnerPhoto?: string | null,
  ) => void;
  onSubmitBooking: (payload: BookingSubmitPayload) => BookingItem | null;
}

export function ServiceBookingScreen({
  initialServiceKey,
  activeCountry,
  userProfile,
  preferredPayMethod,
  customerLocation,
  partners,
  bookings,
  onChangePayMethod,
  onChangeCustomerLocation,
  onBack,
  onViewRequests,
  onChatWithPartner,
  onSubmitBooking,
}: ServiceBookingScreenProps) {
  const { t: at } = useAppTranslations();
  const homeConfig = useHomeServiceConfig();
  const portal = usePartnerPortal();
  const { globalBankEnabled } = useGlobalAccountVisibility();
  const balanceVisibility = useBalanceVisibilityControl();
  const activeIsoUpper = activeCountry.isoCode.trim().toUpperCase();
  const partnerBookingOptions = (portal.catalogByService.homeservices || [])
    .filter(
      (item) =>
        item.available !== false &&
        (!item.countryCode || item.countryCode.trim().toUpperCase() === activeIsoUpper),
    )
    .map((item) => {
      const disc = Math.min(95, Math.max(0, Number(item.discountPct) || 0));
      const finalPrice =
        disc > 0 ? Math.round(item.price * (1 - disc / 100) * 100) / 100 : item.price;
      const subs = [
        item.name,
        ...(item.details ? [item.details] : []),
        'Standard Home Visit',
      ];
      return {
        key: item.id,
        label: item.name,
        subtitle: (item.offerText || item.serviceTime || item.serviceLocation) as
          | string
          | undefined,
        serviceCategory: item.category || item.name,
        icon: 'home_repair_service',
        defaultImage: item.photos?.[0] || BOOKING_SERVICE_OPTIONS[0].defaultImage,
        baseFeeAed: finalPrice,
        roomBaseFeeAed: undefined as number | undefined,
        priceUnitLabel:
          disc > 0
            ? `${disc}% OFF${item.offerText ? ` · ${item.offerText}` : ''}`
            : item.offerText || item.serviceLocation || 'Per Service',
        subServices: subs,
      };
    });
  const allOptions = [
    ...BOOKING_SERVICE_OPTIONS.map((opt) => {
      const matched = homeConfig.services.find((s) => s.bookingKey === opt.key);
      return matched
        ? {
            ...opt,
            baseFeeAed: matched.priceAed,
            priceUnitLabel: matched.priceUnitLabel || opt.priceUnitLabel,
          }
        : opt;
    }),
    ...partnerBookingOptions,
    ...homeConfig.services
      .filter((s) => s.isCustom && !BOOKING_SERVICE_OPTIONS.some((o) => o.key === s.bookingKey))
      .map((s) => ({
        key: s.bookingKey,
        label: s.name,
        subtitle: undefined as string | undefined,
        serviceCategory: s.serviceCategory,
        icon: 'home_repair_service',
        defaultImage: s.imageUrl,
        baseFeeAed: s.priceAed,
        roomBaseFeeAed: undefined as number | undefined,
        priceUnitLabel: s.priceUnitLabel,
        subServices: [s.name, s.details || 'Standard Home Visit'],
      })),
  ];

  const hasPreselectedService = Boolean(
    initialServiceKey &&
      initialServiceKey !== 'direct' &&
      allOptions.some((o) => o.key === initialServiceKey),
  );
  const [selectedKey, setSelectedKey] = useState(() =>
    allOptions.some((o) => o.key === initialServiceKey)
      ? initialServiceKey
      : 'ac',
  );
  const currentOption =
    allOptions.find((o) => o.key === selectedKey) ?? allOptions[0];
  const [selectedSubService, setSelectedSubService] = useState(currentOption.subServices[0]);
  const [plasterRateUnit, setPlasterRateUnit] = useState<'sqft' | 'room'>('sqft');
  const [plasterQty, setPlasterQty] = useState<number>(20);
  const [isUrgent, setIsUrgent] = useState(false);

  const getMatchingWorkersForCategory = (serviceCategory: string) => {
    const activePool = partners.filter((p) => p.availability !== 'Suspended');
    const catLower = serviceCategory.toLowerCase();
    const firstWord = catLower.split(' ')[0];
    const matched = activePool.filter(
      (p) =>
        p.trade.toLowerCase().includes(catLower) ||
        catLower.includes(p.trade.split(' ')[0].toLowerCase()) ||
        p.skills?.some((sk) => sk.toLowerCase().includes(catLower) || sk.toLowerCase().includes(firstWord)),
    );
    return matched.length > 0 ? matched : activePool;
  };

  const matchingWorkers = getMatchingWorkersForCategory(currentOption.serviceCategory);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(
    () => matchingWorkers[0]?.id ?? '',
  );
  const selectedWorker =
    matchingWorkers.find((p) => p.id === selectedPartnerId) ?? matchingWorkers[0] ?? null;

  const [customerName, setCustomerName] = useState(userProfile.fullName);
  const [customerPhone, setCustomerPhone] = useState(
    userProfile.phone || `${activeCountry.phoneCode} 50 912 4401`,
  );
  const [description, setDescription] = useState(
    `Need ${currentOption.label} specialist for ${currentOption.subServices[0]}.`,
  );
  const [photoPreview, setPhotoPreview] = useState(currentOption.defaultImage);
  const [bookingType, setBookingType] = useState('Scheduled');
  const [scheduledDate, setScheduledDate] = useState('2026-11-21');
  const [scheduledTime, setScheduledTime] = useState('10:00');
  const [address, setAddress] = useState(customerLocation.label || userProfile.address);
  const [pinCoords, setPinCoords] = useState({
    lat: customerLocation.lat,
    lng: customerLocation.lng,
  });
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);
  const [earlyCashNotice, setEarlyCashNotice] = useState(false);
  const [inAppCallConnected, setInAppCallConnected] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [invoiceBill, setInvoiceBill] = useState<ServiceBillData | null>(null);

  const finance = useServiceFinance();
  const homeRule = finance.rules.homeservices;
  const countryPay = getCountryPaymentLabels(activeCountry.isoCode);

  const isPlaster = currentOption.key === 'plaster';
  const safeQty = Math.max(1, Number.isFinite(plasterQty) ? plasterQty : 1);
  const sqFtUnitFee = currentOption.baseFeeAed || 18;
  const roomUnitFee = currentOption.roomBaseFeeAed || 350;
  const baseFee = isPlaster
    ? plasterRateUnit === 'room'
      ? safeQty * roomUnitFee
      : safeQty * sqFtUnitFee
    : currentOption.baseFeeAed || 99;
  const homeVatPct =
    typeof homeRule?.vatPct === 'number' && Number.isFinite(homeRule.vatPct)
      ? Math.max(0, Math.min(100, homeRule.vatPct))
      : 5;
  const preTaxFeeAed = isUrgent ? baseFee + 50 : baseFee;
  const vatFeeAed = Math.round(preTaxFeeAed * (homeVatPct / 100) * 100) / 100;
  const visitFeeAed = Math.round((preTaxFeeAed + vatFeeAed) * 100) / 100;
  const advance50Aed = Math.round(visitFeeAed * (homeRule.advancePct / 100) * 100) / 100;
  const remaining50Aed = Math.max(0, Math.round((visitFeeAed - advance50Aed) * 100) / 100);

  const formatLocalFee = (aed: number) => {
    if (activeCountry.currency === 'AED') return `AED ${aed}`;
    const converted = Math.round((aed / 3.6725) * activeCountry.fxRatePerUsd);
    return `${activeCountry.currency} ${converted.toLocaleString()}`;
  };

  const handleSelectCategory = (key: string) => {
    setSelectedKey(key);
    const nextOpt = allOptions.find((o) => o.key === key);
    if (nextOpt) {
      setSelectedSubService(nextOpt.subServices[0] || nextOpt.label);
      setPhotoPreview(nextOpt.defaultImage);
      setDescription(
        `Need ${nextOpt.label} specialist for ${nextOpt.subServices[0] || nextOpt.label}.`,
      );
      const nextWorkers = getMatchingWorkersForCategory(nextOpt.serviceCategory);
      setSelectedPartnerId(nextWorkers[0]?.id ?? '');
    }
  };

  const handlePhotoUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoPreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleMapSelect = (loc: { label: string; lat: number; lng: number }) => {
    setAddress(loc.label);
    setPinCoords({ lat: loc.lat, lng: loc.lng });
    onChangeCustomerLocation(loc);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (bookingBusy) return;
    if (!customerName.trim() || !address.trim()) return;
    setWalletError(null);
    setBookingBusy(true);
    try {
      const currentWalletAed = Number(userProfile.walletBalanceAed ?? 0);
      if (preferredPayMethod === 'wallet' && currentWalletAed < advance50Aed) {
        setWalletError(
          `Insufficient Smart Choice Wallet balance (${formatLocalFee(currentWalletAed)}). Required: ${formatLocalFee(advance50Aed)}. Please add funds or choose Bank / Mobile / Card.`,
        );
        return;
      }
      const availability = checkCountryPartnerAvailability({
        serviceId: 'homeservices',
        countryCode: activeCountry.isoCode,
        address: address.trim(),
        customerLat: pinCoords.lat,
        customerLng: pinCoords.lng,
        preferredPartnerId: selectedWorker?.id,
        preferredPartnerName: selectedWorker?.name,
        specialtyHint: currentOption.serviceCategory,
      });
      if (!availability.matched) {
        setWalletError(availability.message);
        return;
      }

      const rateNote = isPlaster
        ? ` [${safeQty} ${plasterRateUnit === 'room' ? 'Room(s) · Per Room' : 'Sq Ft · Per Sq Ft'}]`
        : '';
      const created = onSubmitBooking({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || `${activeCountry.phoneCode} 50 000 0000`,
        customerEmail: userProfile.email,
        area: address.trim(),
        customerLat: pinCoords.lat,
        customerLng: pinCoords.lng,
        service: currentOption.serviceCategory,
        subService: selectedSubService,
        description: `${description.trim()}${rateNote}`,
        issuePhotoUrl: photoPreview,
        scheduledDate,
        scheduledTime,
        bookingType,
        partnerId: availability.partnerId ?? selectedWorker?.id ?? null,
        partnerName: availability.partnerName ?? selectedWorker?.name ?? null,
        partnerPhone: selectedWorker?.phone ?? null,
        partnerPhoto: selectedWorker?.avatarUrl ?? null,
        paymentMethod: preferredPayMethod,
        cashPaid: preferredPayMethod === 'cash' ? false : true,
        amountAed: visitFeeAed,
        promoCode: null,
        status: 'Pending',
        urgent: isUrgent,
      });
      if (!created) {
        setWalletError(availability.message);
        return;
      }
      setEarlyCashNotice(false);
      setBookingSuccess(true);
      setConfirmedBooking(created);
    } finally {
      setBookingBusy(false);
    }
  };

  const liveConfirmedBooking = confirmedBooking
    ? bookings?.find((b) => b.id === confirmedBooking.id) ?? confirmedBooking
    : null;

  const partnerPins = partners
    .filter((p) => p.availability !== 'Suspended')
    .slice(0, 4)
    .map((p, idx) => ({
      id: p.id,
      name: p.name,
      trade: p.trade,
      lat: p.city === 'Abu Dhabi' ? 24.512 : p.city === 'Dubai' ? 25.192 : 25.31 + idx * 0.012,
      lng: p.city === 'Abu Dhabi' ? 54.425 : p.city === 'Dubai' ? 55.284 : 55.38 + idx * 0.01,
      online: p.availability === 'Online',
    }));

  const stepOffset = hasPreselectedService ? 0 : 1;

  return (
    <div className="w-full md:max-w-[430px] mx-auto bg-surface min-h-[100dvh] md:min-h-[760px] md:max-h-[calc(100dvh-5rem)] md:rounded-[26px] md:border md:border-outline-variant md:shadow-sm overflow-hidden flex flex-col">
      <header className="sticky top-0 z-30 bg-surface-container-low border-b border-outline-variant px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="p-1.5 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer shrink-0"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-headline text-[17px] leading-[22px] font-bold text-on-surface truncate">
            {hasPreselectedService ? `${currentOption.label} - Booking` : 'Book a Service'}
          </h1>
          <p className="font-label text-[11px] text-on-surface-variant truncate">
            Instant Specialist Match · Live Pin Map ({activeCountry.currency})
          </p>
        </div>
      </header>

      {liveConfirmedBooking ? (
        <div className="flex-1 overflow-y-auto p-5 flex flex-col justify-center gap-4">
          {(() => {
            const isPending = liveConfirmedBooking.status === 'Pending';
            const isCancelled = liveConfirmedBooking.status === 'Cancelled';
            const liveBadgeLabel = isPending
              ? 'Pending'
              : liveConfirmedBooking.status === 'Scheduled'
                ? 'Accepted · Confirmed'
                : liveConfirmedBooking.status;
            return (
              <>
                <div className="flex flex-col items-center text-center gap-2">
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center ${
                      isCancelled
                        ? 'bg-error-container text-on-error-container'
                        : isPending
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-success-container text-on-success-container'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                      {isCancelled ? 'cancel' : isPending ? 'hourglass_top' : 'check_circle'}
                    </span>
                  </div>
                  <h2 className="font-headline text-[20px] font-bold text-on-surface">
                    {isCancelled
                      ? 'Booking Cancelled'
                      : isPending
                        ? 'Waiting for Confirmation'
                        : 'Booking Confirmed'}
                  </h2>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[13px] font-bold text-primary">
                      #{liveConfirmedBooking.id}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-label text-[11px] font-bold ${
                        isCancelled
                          ? 'bg-error-container text-on-error-container'
                          : isPending
                            ? 'bg-warning-container text-on-warning-container'
                            : 'bg-success-container text-on-success-container'
                      }`}
                    >
                      Live Status: {liveBadgeLabel}
                    </span>
                  </div>
                  <p className="font-body text-[12px] text-on-surface-variant">
                    {isCancelled
                      ? 'This booking was cancelled or declined. You can place a new request anytime.'
                      : isPending
                        ? `Request sent for ${currentOption.label} (${selectedSubService}). Confirmation updates live as soon as the specialist accepts.`
                        : `${currentOption.label} (${selectedSubService}) accepted & confirmed with Specialist.`}
                  </p>
                </div>

                <div className="rounded-xl bg-primary text-on-primary p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-[10px] font-bold uppercase tracking-[0.5px] text-white/75">
                      {isPending ? 'Requested Specialist' : 'Assigned Specialist'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-label text-[10px] font-bold ${
                        isPending
                          ? 'bg-amber-400 text-black'
                          : isCancelled
                            ? 'bg-red-500 text-white'
                            : 'bg-emerald-400 text-black'
                      }`}
                    >
                      {liveBadgeLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white/30 bg-surface-container shrink-0">
                      <HsResilientImage
                        src={liveConfirmedBooking.partnerPhoto || currentOption.defaultImage}
                        alt={liveConfirmedBooking.partnerName || 'Assigned Specialist'}
                        className="w-full h-full object-cover"
                        fallbackIcon="engineering"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-headline text-[15px] font-bold truncate">
                        {liveConfirmedBooking.partnerName || 'Matching Nearby Specialist'}
                      </p>
                      {liveConfirmedBooking.companyName && (
                        <p className="font-label text-[11px] font-bold text-accent-container truncate">
                          Company: {liveConfirmedBooking.companyName}
                        </p>
                      )}
                      <p className="font-label text-[11px] text-white/80">
                        {liveConfirmedBooking.service} Specialist ·{' '}
                        {selectedWorker?.experienceYears
                          ? `${selectedWorker.experienceYears} yrs exp · `
                          : ''}
                        Verified (Number Private)
                      </p>
                      {selectedWorker?.equipment && selectedWorker.equipment.length > 0 && (
                        <p className="font-label text-[10px] text-amber-200 truncate">
                          Tools: {selectedWorker.equipment.join(', ')}
                        </p>
                      )}
                    </div>
                  </div>

                  {inAppCallConnected && (
                    <div className="rounded-lg bg-white/15 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-label font-semibold">
                        ● In-App Audio Connected (Personal numbers hidden)
                      </span>
                      <button
                        type="button"
                        onClick={() => setInAppCallConnected(false)}
                        className="rounded bg-error text-white px-2 py-0.5 font-label text-[10px] font-bold cursor-pointer"
                      >
                        End
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setInAppCallConnected((v) => !v)}
                      className="rounded-lg bg-white/15 hover:bg-white/25 py-2 font-label text-[12px] font-bold text-center text-white flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        {inAppCallConnected ? 'call_end' : 'call'}
                      </span>
                      {inAppCallConnected ? 'End In-App Call' : 'In-App Call'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChatWithPartner(
                          liveConfirmedBooking.partnerName || 'Smart Choice Specialist',
                          selectedKey,
                          liveConfirmedBooking.partnerPhoto,
                        )
                      }
                      className="rounded-lg bg-accent text-white py-2 font-label text-[12px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        chat
                      </span>
                      Chat Live
                    </button>
                  </div>
                </div>

                <div className="w-full rounded-xl bg-surface-container-low border border-outline-variant p-3.5 text-left flex flex-col gap-1.5 text-[12px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-on-surface-variant">Location Pin</span>
                    <span className="font-semibold text-on-surface text-right truncate">
                      {liveConfirmedBooking.area}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Schedule</span>
                    <span className="font-mono font-semibold text-on-surface tabular-nums">
                      {liveConfirmedBooking.scheduledDate} · {liveConfirmedBooking.scheduledTime}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-on-surface-variant">Payment Method</span>
                    <span className="font-label font-bold text-primary uppercase">
                      {(liveConfirmedBooking.paymentMethod || preferredPayMethod) === 'cash'
                        ? 'Cash On Visit · Pending Completion'
                        : liveConfirmedBooking.paymentMethod || preferredPayMethod}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-outline-variant">
                    <span className="text-on-surface-variant">Visit &amp; Inspection</span>
                    <span className="font-mono font-bold text-primary tabular-nums">
                      {formatLocalFee(liveConfirmedBooking.amountAed)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-outline-variant">
                    <span className="text-on-surface-variant">Completion OTP (Mandatory)</span>
                    <span className="rounded bg-emerald-100 text-emerald-900 border border-emerald-300 px-2 py-0.5 font-mono font-extrabold text-[12px] tracking-widest">
                      {liveConfirmedBooking.deliveryOtp || '4820'}
                    </span>
                  </div>

                  {(liveConfirmedBooking.paymentMethod || preferredPayMethod) === 'cash' && (
                    <div className="pt-2 border-t border-outline-variant flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEarlyCashNotice(true)}
                        className="w-full rounded-lg border border-outline-variant bg-surface-container text-on-surface-variant py-2 font-label text-[12px] font-semibold cursor-not-allowed"
                      >
                        Cash On Visit - Pay Now (Locked)
                      </button>
                      {earlyCashNotice && (
                        <p className="font-label text-[11px] font-bold text-accent text-center">
                          Service complete hone ke baad hi payment hogi
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </>
            );
          })()}

          <div className="w-full flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                setInvoiceBill({
                  orderId: liveConfirmedBooking.id,
                  serviceId: 'homeservices',
                  serviceName: 'Home Services',
                  customerName: liveConfirmedBooking.customerName,
                  customerPhone: liveConfirmedBooking.customerPhone,
                  customerAddress: liveConfirmedBooking.area,
                  partnerName: liveConfirmedBooking.partnerName || 'Smart Choice Specialist',
                  createdAt: `${liveConfirmedBooking.scheduledDate} · ${liveConfirmedBooking.scheduledTime}`,
                  status: liveConfirmedBooking.status,
                  countryCode: liveConfirmedBooking.countryIso || activeCountry.isoCode,
                  paymentMethod: liveConfirmedBooking.paymentMethod || preferredPayMethod,
                  deliveryOtp: liveConfirmedBooking.deliveryOtp,
                  summary: `${liveConfirmedBooking.service}${liveConfirmedBooking.subService ? ` — ${liveConfirmedBooking.subService}` : ''}`,
                  totalAmount: liveConfirmedBooking.amountAed ?? visitFeeAed,
                  viewerRole: 'customer',
                })
              }
              className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white py-3 font-label text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                receipt_long
              </span>
              <span>Bill / Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={onViewRequests}
              className="w-full rounded-lg bg-primary text-on-primary py-3 font-label text-[13px] font-bold cursor-pointer"
            >
              Track Order in My Requests
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-low py-2.5 font-label text-[13px] font-semibold text-on-surface cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {hasPreselectedService && (
            <section className="rounded-xl bg-primary text-on-primary p-3.5 flex items-center gap-3">
              <div className="w-14 h-14 rounded-lg overflow-hidden bg-surface-container shrink-0 border border-white/20 relative">
                <HsResilientImage
                  src={currentOption.defaultImage}
                  alt={currentOption.label}
                  className={`w-full h-full ${
                    currentOption.key === 'hourly'
                      ? 'object-contain p-1 bg-white'
                      : 'object-cover'
                  }`}
                  fallbackIcon={currentOption.icon === 'plaster_wall' ? 'handyman' : currentOption.icon}
                />
                {currentOption.icon === 'plaster_wall' && (
                  <span className="absolute bottom-1 left-1 w-5 h-5 rounded bg-slate-900/80 text-amber-300 flex items-center justify-center">
                    <PlasterWallIcon className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-label text-[10px] font-bold uppercase tracking-[0.5px] text-white/75">
                  {currentOption.subtitle || 'Selected Service'}
                </span>
                <h2 className="font-headline text-[19px] leading-[24px] font-bold truncate">
                  {currentOption.label} - Booking
                </h2>
                <p className="font-mono text-[11px] text-white/85">
                  {isPlaster
                    ? `${formatLocalFee(sqFtUnitFee)} / Sq Ft · ${formatLocalFee(roomUnitFee)} / Room`
                    : `Starts from ${formatLocalFee(baseFee)} · Verified Pros`}
                </p>
              </div>
            </section>
          )}

          {!hasPreselectedService && (
            <section className="flex flex-col gap-2.5">
              <h2 className="font-headline text-[14px] font-bold text-on-surface">
                1. Select Service Category
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {allOptions.map((opt) => {
                  const active = opt.key === selectedKey;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleSelectCategory(opt.key)}
                      className={`rounded-lg border p-2.5 flex items-center gap-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-primary bg-primary-container text-on-primary-container'
                          : 'border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      {opt.icon === 'plaster_wall' ? (
                        <PlasterWallIcon className="w-[18px] h-[18px] shrink-0" />
                      ) : (
                        <span
                          className="material-symbols-outlined text-[18px] shrink-0"
                          aria-hidden="true"
                        >
                          {opt.icon}
                        </span>
                      )}
                      <div className="min-w-0">
                        <span className="font-label text-[12px] font-semibold truncate block">
                          {opt.label}
                        </span>
                        {opt.subtitle && (
                          <span className="font-body text-[9px] opacity-80 truncate block">
                            {opt.subtitle}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="rounded-xl bg-accent-container/40 border border-accent/30 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className="material-symbols-outlined text-[22px] text-accent shrink-0 mt-0.5"
                aria-hidden="true"
              >
                emergency_home
              </span>
              <div>
                <h2 className="font-title text-[13px] font-bold text-on-surface">
                  Emergency Home Service?
                </h2>
                <p className="font-body text-[11px] text-on-surface-variant">
                  30-minute priority dispatch (+{formatLocalFee(50)})
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isUrgent}
              onClick={() => setIsUrgent((v) => !v)}
              className={`px-3 py-1.5 rounded-full font-label text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isUrgent
                  ? 'bg-accent text-white'
                  : 'bg-surface-container-low border border-outline-variant text-on-surface'
              }`}
            >
              {isUrgent ? 'Urgent ON' : 'Standard'}
            </button>
          </section>

          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[14px] font-bold text-on-surface">
                {1 + stepOffset}. {isPlaster ? 'Select Plaster Service' : 'Select Sub-Service'}
              </h2>
              {currentOption.priceUnitLabel && (
                <span className="font-mono text-[10px] font-bold text-primary">
                  {currentOption.priceUnitLabel}
                </span>
              )}
            </div>
            <div className={isPlaster ? 'flex flex-col gap-2' : 'flex flex-wrap gap-2'}>
              {currentOption.subServices.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubService(sub)}
                  className={`${
                    isPlaster
                      ? 'rounded-lg px-3 py-2 text-left flex items-center justify-between gap-2'
                      : 'rounded-full px-3 py-1.5'
                  } font-label text-[11px] font-semibold border transition-colors cursor-pointer ${
                    sub === selectedSubService
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface-container-low text-on-surface border-outline-variant hover:bg-surface-container'
                  }`}
                >
                  <span>{sub}</span>
                  {isPlaster && (
                    <span className="font-mono text-[10px] opacity-85 shrink-0">
                      {sub === selectedSubService ? '✓ Selected' : 'Select'}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {isPlaster && (
              <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2.5 mt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[11px] font-bold text-on-surface">
                    Pricing Unit (Per Sq Ft / Per Room)
                  </span>
                  <span className="font-mono text-[11px] font-bold text-primary">
                    {formatLocalFee(baseFee)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlasterRateUnit('sqft');
                      setPlasterQty(20);
                    }}
                    className={`rounded-lg border py-2 px-2.5 text-left font-label text-[11px] font-semibold cursor-pointer ${
                      plasterRateUnit === 'sqft'
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-outline-variant bg-surface text-on-surface'
                    }`}
                  >
                    <div className="font-bold">Per Sq Ft</div>
                    <div className="font-mono text-[10px] opacity-80">
                      {formatLocalFee(sqFtUnitFee)} / Sq Ft
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlasterRateUnit('room');
                      setPlasterQty(1);
                    }}
                    className={`rounded-lg border py-2 px-2.5 text-left font-label text-[11px] font-semibold cursor-pointer ${
                      plasterRateUnit === 'room'
                        ? 'border-primary bg-primary-container text-on-primary-container'
                        : 'border-outline-variant bg-surface text-on-surface'
                    }`}
                  >
                    <div className="font-bold">Per Room</div>
                    <div className="font-mono text-[10px] opacity-80">
                      {formatLocalFee(roomUnitFee)} / Room
                    </div>
                  </button>
                </div>
                <label className="flex items-center justify-between gap-3">
                  <span className="font-body text-[11px] text-on-surface-variant">
                    {plasterRateUnit === 'room' ? 'Number of Rooms:' : 'Estimated Area (Sq Ft):'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={plasterRateUnit === 'room' ? 20 : 5000}
                    value={plasterQty}
                    onChange={(e) => setPlasterQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-24 rounded-md bg-surface border border-outline-variant px-2.5 py-1.5 font-mono text-[12px] font-bold text-on-surface text-right"
                  />
                </label>
              </div>
            )}
          </section>

          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[14px] font-bold text-on-surface">
                {2 + stepOffset}. Select Worker
              </h2>
              <span className="font-label text-[10px] font-semibold text-on-surface-variant">
                {matchingWorkers.length} Verified
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {matchingWorkers.slice(0, 4).map((w) => {
                const isSelected = selectedWorker?.id === w.id;
                const tools =
                  w.equipment && w.equipment.length > 0
                    ? w.equipment
                    : isPlaster
                      ? ['Trowel (Karandi)', 'Spirit Level', 'Aluminium Phatti']
                      : w.skills || ['Standard Trade Tools'];
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedPartnerId(w.id)}
                    className={`rounded-xl border p-3 flex flex-col gap-2 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary-container/50 shadow-xs'
                        : 'border-outline-variant bg-surface-container-low hover:bg-surface-container'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <HsResilientImage
                        src={w.avatarUrl || currentOption.defaultImage}
                        alt={w.name}
                        className="w-10 h-10 rounded-full object-cover border border-outline-variant shrink-0"
                        fallbackIcon="engineering"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title text-[13px] font-bold text-on-surface truncate">
                            {w.name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-label text-[10px] font-bold shrink-0 ${
                              isSelected
                                ? 'bg-primary text-on-primary'
                                : 'bg-success-container text-on-success-container'
                            }`}
                          >
                            {isSelected ? 'Selected' : w.availability}
                          </span>
                        </div>
                        <p className="font-body text-[11px] text-on-surface-variant truncate">
                          {w.trade} · {w.serviceArea || w.city} · ★ {w.rating.toFixed(1)} ·{' '}
                          {w.completedJobs} jobs ·{' '}
                          <strong className="text-on-surface">
                            {w.experienceYears ?? 5} yrs exp
                          </strong>
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-outline-variant/60">
                      <span className="font-label text-[10px] font-bold text-on-surface-variant mr-1">
                        Tools / Saman:
                      </span>
                      {tools.slice(0, 4).map((tool) => (
                        <span
                          key={tool}
                          className="rounded-md bg-surface border border-outline-variant px-1.5 py-0.5 font-label text-[9px] font-semibold text-on-surface"
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-headline text-[14px] font-bold text-on-surface">
              {3 + stepOffset}. Describe Work &amp; Attach Issue Photo
            </h2>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue, floor/unit access, or preferred tools..."
              className="rounded-lg bg-surface-container-low border border-outline-variant px-3 py-2.5 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
            />
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-3 flex items-center gap-3">
              <div className="w-16 h-14 rounded-md overflow-hidden bg-surface-container shrink-0">
                <HsResilientImage
                  src={photoPreview}
                  alt="Issue preview"
                  className="w-full h-full object-cover"
                  fallbackIcon="photo_camera"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-label text-[12px] font-semibold text-on-surface">
                  Issue Photo / Camera
                </p>
                <p className="font-body text-[11px] text-on-surface-variant truncate">
                  Helps specialist bring exact spare parts
                </p>
              </div>
              <label className="rounded-md bg-primary-container text-on-primary-container px-3 py-1.5 font-label text-[11px] font-semibold cursor-pointer whitespace-nowrap">
                Upload
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="font-headline text-[14px] font-bold text-on-surface">
              {4 + stepOffset}. Schedule, Pin Location &amp; Address
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {['Instant', 'Scheduled', 'Recurring Package'].map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setBookingType(type)}
                  className={`rounded-md border py-2 px-2 font-label text-[11px] font-semibold text-center cursor-pointer ${
                    bookingType === type
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline-variant bg-surface-container-low text-on-surface'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                  Preferred Date
                </span>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-2 font-mono text-[12px] text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                  Time Window
                </span>
                <input
                  type="time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-2 font-mono text-[12px] text-on-surface"
                />
              </label>
            </div>

            <div className="rounded-xl bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-2">
              <span className="font-label text-[11px] font-bold text-primary">
                Confirm Pin Location (Al Majaz, Al Nahda, Dubai, Abu Dhabi)
              </span>
              <LiveMapWidget
                activeCountry={activeCountry}
                customerLabel={address}
                customerLat={pinCoords.lat}
                customerLng={pinCoords.lng}
                partnerPins={partnerPins}
                pinDropEnabled
                compact
                onSelectLocation={handleMapSelect}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                  Your Name *
                </span>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-2 font-body text-[12px] text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                  Mobile
                </span>
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-2 font-mono text-[12px] text-on-surface"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                Villa / Apartment Address *
              </span>
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[12px] text-on-surface"
              />
            </label>
          </section>

          <section className="rounded-xl bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
            <span className="font-headline text-[14px] font-bold text-on-surface">
              Select Payment Method
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'visa', label: 'Visa ••4242', icon: 'credit_card' },
                  { id: 'apple', label: 'Apple Pay', icon: 'contactless' },
                  { id: 'wallet', label: 'Smart Wallet', icon: 'account_balance_wallet' },
                  { id: 'cash', label: 'Cash On Visit', icon: 'payments' },
                  { id: 'company_bank', label: 'Company Bank', icon: 'account_balance' },
                  { id: 'company_mobile', label: 'Mobile Pay', icon: 'smartphone' },
                  ...(globalBankEnabled
                    ? [{ id: 'company_global' as const, label: 'Global Bank', icon: 'public' }]
                    : []),
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChangePayMethod(m.id);
                    setWalletError(null);
                  }}
                  className={`rounded-lg border py-2 px-2 flex flex-col items-center gap-0.5 font-label text-[11px] font-semibold cursor-pointer ${
                    preferredPayMethod === m.id
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-outline-variant bg-surface text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    {m.icon}
                  </span>
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            {preferredPayMethod === 'wallet' && balanceVisibility.showCustomerBalance && (
              <div className="rounded-lg bg-[#FFF7ED] border border-[#FDBA74] px-3 py-2 text-[11px] text-[#9A3412] flex items-center justify-between gap-2">
                <span>
                  Your Balance:{' '}
                  <strong className="font-mono">
                    {formatLocalFee(Number(userProfile.walletBalanceAed ?? 0))}
                  </strong>
                </span>
                <span className="font-semibold">Deducts {formatLocalFee(advance50Aed)}</span>
              </div>
            )}

            {walletError && (
              <div className="rounded-lg bg-error-container border border-error/30 px-3 py-2 text-[11px] font-semibold text-on-error-container">
                {walletError}
              </div>
            )}

            <div className="rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-[11px] text-slate-800 space-y-1">
              <div className="font-extrabold text-indigo-950">
                {homeRule.advancePct >= 100
                  ? `${homeRule.advancePct}% Advance Online (${formatLocalFee(advance50Aed)})`
                  : `${homeRule.advancePct}% Advance Online (${formatLocalFee(advance50Aed)}) + ${homeRule.remainingPct}% On Work Complete (${formatLocalFee(remaining50Aed)})`}
              </div>
              <div>
                <strong>{countryPay.flag} Banks:</strong> {countryPay.bankNames.join(', ')} ·{' '}
                <strong>Mobile Pay:</strong> {countryPay.mobileNames.join(', ')}
              </div>
            </div>

            {preferredPayMethod === 'cash' && (
              <div className="rounded-lg bg-warning-container/60 border border-warning/30 px-3 py-2 font-body text-[11px] text-on-surface">
                <span className="font-bold">Cash / COD Allowed:</span> Pay cash directly after job completion with your 4-digit OTP.
              </div>
            )}

            <div className="pt-2 border-t border-outline-variant flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-body text-on-surface-variant">
                  {isPlaster
                    ? `Plaster Rate (${safeQty} ${plasterRateUnit === 'room' ? 'Room' : 'Sq Ft'} · Per Sq Ft / Per Room)`
                    : 'Visit & Inspection Fee'}
                </span>
                <span className="font-mono font-semibold text-on-surface tabular-nums">
                  {formatLocalFee(baseFee)}
                </span>
              </div>
              {isUrgent && (
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-body text-accent font-semibold">
                    Urgent Dispatch (30 mins)
                  </span>
                  <span className="font-mono font-semibold text-accent tabular-nums">
                    +{formatLocalFee(50)}
                  </span>
                </div>
              )}
              <div className="pt-1.5 border-t border-outline-variant flex items-center justify-between">
                <span className="font-title text-[14px] font-bold text-on-surface">
                  {preferredPayMethod === 'cash'
                    ? `Cash On Completion · Total ${formatLocalFee(visitFeeAed)}`
                    : `${homeRule.advancePct}% Advance Now / Total ${formatLocalFee(visitFeeAed)}`}
                </span>
                <span className="font-headline text-[18px] font-bold text-primary tabular-nums">
                  {preferredPayMethod === 'cash' ? formatLocalFee(visitFeeAed) : formatLocalFee(advance50Aed)}
                </span>
              </div>
            </div>
          </section>

          <button
            type="submit"
            disabled={bookingBusy}
            aria-busy={bookingBusy}
            className={`w-full rounded-xl ${
              bookingSuccess ? 'sc-btn-success-flash' : 'bg-accent'
            } text-white py-3.5 font-label text-[14px] font-bold hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer`}
          >
            {bookingBusy ? (
              <>
                <span className="inline-block w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                <span>{at.loadingWait}</span>
              </>
            ) : bookingSuccess ? (
              <>
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span>{at.bookingConfirmedSuccess}</span>
              </>
            ) : (
              <span>
                {preferredPayMethod === 'cash'
                  ? 'Confirm Booking (Pay Cash After Service)'
                  : 'Confirm Smart Choice Booking'}
              </span>
            )}
          </button>
        </form>
      )}
      <ServiceInvoiceModal
        open={Boolean(invoiceBill)}
        onClose={() => setInvoiceBill(null)}
        bill={invoiceBill}
      />
    </div>
  );
}
