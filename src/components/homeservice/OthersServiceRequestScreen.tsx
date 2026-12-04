import { type FormEvent, useState } from 'react';
import {
  createOthersServiceRequest,
  type OthersRequestRecord,
} from '../../utils/homeServiceConfigStore';
import {
  AdminPhotoUploadBox,
  FullScreenPhotoZoomModal,
  triggerHaptic,
} from '../ui/AdminPhotoUploadBox';
import { LiveMapWidget } from './LiveMapWidget';
import type { CountryItem, SmartPartner, UserProfile } from './types';

interface OthersServiceRequestScreenProps {
  activeCountry: CountryItem;
  userProfile: UserProfile;
  customerLocation: { label: string; lat: number; lng: number };
  partners: SmartPartner[];
  onChangeCustomerLocation: (loc: { label: string; lat: number; lng: number }) => void;
  onBack: () => void;
  onViewRequests: () => void;
  onNotify?: (msg: string) => void;
}

export function OthersServiceRequestScreen({
  activeCountry,
  userProfile,
  customerLocation,
  partners,
  onChangeCustomerLocation,
  onBack,
  onViewRequests,
  onNotify,
}: OthersServiceRequestScreenProps) {
  const [serviceName, setServiceName] = useState('');
  const [details, setDetails] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [budgetAed, setBudgetAed] = useState('');
  const [address, setAddress] = useState(customerLocation.label || userProfile.address || '');
  const [pinCoords, setPinCoords] = useState({
    lat: customerLocation.lat,
    lng: customerLocation.lng,
  });
  const [preferredDate, setPreferredDate] = useState('2026-11-25');
  const [preferredTime, setPreferredTime] = useState('10:00');
  const [customerName, setCustomerName] = useState(userProfile.fullName || 'Customer');
  const [customerPhone, setCustomerPhone] = useState(
    userProfile.phone || `${activeCountry.phoneCode} 50 912 4401`,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<OthersRequestRecord | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  const partnerMapPins = partners.slice(0, 3).map((p, idx) => ({
    id: p.id,
    name: p.name,
    trade: p.trade,
    lat: Number((pinCoords.lat + (idx === 0 ? 0.012 : idx === 1 ? -0.014 : 0.018)).toFixed(4)),
    lng: Number((pinCoords.lng + (idx === 0 ? 0.015 : idx === 1 ? -0.011 : -0.016)).toFixed(4)),
    online: p.availability === 'Online',
  }));

  const handleMapSelect = (loc: { label: string; lat: number; lng: number }) => {
    setAddress(loc.label);
    setPinCoords({ lat: loc.lat, lng: loc.lng });
    onChangeCustomerLocation(loc);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = serviceName.trim();
    const cleanDetails = details.trim();
    const budgetNum = Number(budgetAed);

    if (!cleanName) {
      setErrorMsg('Please enter Service Name (Service Ka Naam Likho).');
      triggerHaptic([35, 25, 35]);
      return;
    }
    if (!cleanDetails) {
      setErrorMsg('Please describe the work needed (Kaam Ki Detail Likho).');
      triggerHaptic([35, 25, 35]);
      return;
    }
    if (!budgetAed.trim() || !Number.isFinite(budgetNum) || budgetNum <= 0) {
      setErrorMsg('Please enter your expected budget in AED.');
      triggerHaptic([35, 25, 35]);
      return;
    }
    if (!address.trim()) {
      setErrorMsg('Please select or enter your service location.');
      triggerHaptic([35, 25, 35]);
      return;
    }

    setErrorMsg(null);
    const created = createOthersServiceRequest({
      serviceName: cleanName,
      details: cleanDetails,
      photoUrl: photoUrl.trim() || undefined,
      budgetAed: budgetNum,
      locationLabel: address.trim(),
      lat: pinCoords.lat,
      lng: pinCoords.lng,
      preferredDate,
      preferredTime,
      customerName: customerName.trim() || userProfile.fullName || 'Customer',
      customerPhone: customerPhone.trim() || userProfile.phone || '+971 50 912 4401',
      countryIso: activeCountry.isoCode,
    });

    triggerHaptic(35);
    setSubmittedRequest(created);
    onNotify?.('Your Request Sent, Admin Will Call You Soon');
  };

  if (submittedRequest) {
    return (
      <div className="w-full md:max-w-[430px] mx-auto bg-surface min-h-[100dvh] md:min-h-[760px] md:rounded-[26px] md:border md:border-outline-variant md:shadow-sm overflow-hidden flex flex-col">
        <header className="sticky top-0 z-20 bg-surface-container-low border-b border-outline-variant px-4 py-3 flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div>
            <h1 className="font-headline text-[16px] font-bold text-on-surface">
              Request Submitted
            </h1>
            <p className="font-label text-[11px] text-on-surface-variant">
              OTHERS - Other Service
            </p>
          </div>
        </header>

        <div className="p-5 flex-1 flex flex-col items-center justify-center text-center gap-4">
          <div className="w-16 h-16 rounded-full bg-emerald-100 border-2 border-emerald-400 flex items-center justify-center text-emerald-700">
            <span className="material-symbols-outlined text-[34px]" aria-hidden="true">
              check_circle
            </span>
          </div>

          <div className="space-y-1.5">
            <h2 className="font-headline text-[19px] font-extrabold text-emerald-800">
              Your Request Sent, Admin Will Call You Soon
            </h2>
            <p className="font-body text-[13px] text-on-surface-variant">
              Request ID <span className="font-mono font-bold text-on-surface">{submittedRequest.id}</span> has been received by our team.
            </p>
          </div>

          <div className="w-full rounded-xl bg-surface-container-low border border-outline-variant p-4 text-left space-y-2 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant font-semibold">Service:</span>
              <span className="font-bold text-on-surface">{submittedRequest.serviceName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant font-semibold">Your Budget:</span>
              <span className="font-mono font-bold text-primary">
                AED {submittedRequest.budgetAed}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-on-surface-variant font-semibold">Schedule:</span>
              <span className="font-semibold text-on-surface">
                {submittedRequest.preferredDate} · {submittedRequest.preferredTime}
              </span>
            </div>
            <div className="pt-1 border-t border-outline-variant/60">
              <span className="text-on-surface-variant font-semibold block mb-0.5">Location:</span>
              <span className="text-on-surface">{submittedRequest.locationLabel}</span>
            </div>
          </div>

          <div className="w-full flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={onViewRequests}
              className="w-full rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white py-3 font-label text-[13px] font-bold cursor-pointer shadow-xs"
            >
              View My Requests
            </button>
            <button
              type="button"
              onClick={onBack}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-low text-on-surface py-2.5 font-label text-[13px] font-semibold cursor-pointer"
            >
              Back to Services
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full md:max-w-[430px] mx-auto bg-surface min-h-[100dvh] md:min-h-[760px] md:max-h-[calc(100dvh-5rem)] md:rounded-[26px] md:border md:border-outline-variant md:shadow-sm overflow-hidden flex flex-col">
      <header className="sticky top-0 z-20 bg-surface-container-low border-b border-outline-variant px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to services"
            className="p-2 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="min-w-0">
            <h1 className="font-headline text-[16px] font-bold text-on-surface truncate">
              OTHERS - Other Service
            </h1>
            <p className="font-label text-[11px] font-semibold text-primary truncate">
              Others - AED - Price On Request
            </p>
          </div>
        </div>
        <span className="text-[20px] shrink-0" aria-hidden="true">
          ❓
        </span>
      </header>

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 pb-10 space-y-4">
        <div className="rounded-xl bg-primary-container/40 border border-primary/25 p-3 text-[12px] text-on-surface">
          Need a service not listed above? Describe your requirement and expected budget below — our team will confirm price and send a specialist.
        </div>

        {/* 1. Service Ka Naam Likho */}
        <label className="block space-y-1">
          <span className="font-label text-[12px] font-bold text-on-surface block">
            1. Service Ka Naam Likho *
          </span>
          <input
            type="text"
            required
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="Example: Gardener Chahiye, Mason Chahiye, Driver Chahiye"
            className="w-full rounded-lg bg-surface-container-low border border-outline-variant px-3 py-2.5 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
          />
        </label>

        {/* 2. Kaam Ki Detail Likho */}
        <label className="block space-y-1">
          <span className="font-label text-[12px] font-bold text-on-surface block">
            2. Kaam Ki Detail Likho (Kya kaam karwana hai?) *
          </span>
          <textarea
            rows={4}
            required
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Kya kaam karwana hai? Poori detail yahan likhein..."
            className="w-full rounded-lg bg-surface-container-low border border-outline-variant px-3 py-2.5 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
          />
        </label>

        {/* 3. Photo Upload Karo (Optional) */}
        <div className="space-y-1.5">
          <span className="font-label text-[12px] font-bold text-on-surface block">
            3. Photo Upload Karo (Agar kaam ki Photo hai to Upload kare · Optional)
          </span>
          <AdminPhotoUploadBox
            label="Work / Issue Photo (Optional)"
            value={photoUrl}
            onChange={setPhotoUrl}
            onZoom={(url) => setZoomUrl(url)}
            variant="200"
          />
        </div>

        {/* 4. Apna Budget Likho */}
        <label className="block space-y-1">
          <span className="font-label text-[12px] font-bold text-on-surface block">
            4. Apna Budget Likho (Kitne AED tak de sakte ho?) *
          </span>
          <div className="relative">
            <input
              type="number"
              min="1"
              step="1"
              required
              value={budgetAed}
              onChange={(e) => setBudgetAed(e.target.value)}
              placeholder="Example: 150"
              className="w-full rounded-lg bg-surface-container-low border border-outline-variant pl-3 pr-14 py-2.5 font-mono text-[14px] font-bold text-on-surface focus:outline-none focus:border-primary"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[12px] font-bold text-primary">
              AED
            </span>
          </div>
        </label>

        {/* 5. Location + Time Select kare */}
        <div className="space-y-2.5 rounded-xl bg-surface-container-low border border-outline-variant p-3">
          <span className="font-label text-[12px] font-bold text-on-surface block">
            5. Location + Time Select kare *
          </span>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                Your Name
              </span>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full rounded-md bg-surface border border-outline-variant px-2.5 py-2 text-[12px] text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                Mobile Number
              </span>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full rounded-md bg-surface border border-outline-variant px-2.5 py-2 font-mono text-[12px] text-on-surface"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                Date
              </span>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-md bg-surface border border-outline-variant px-2.5 py-2 text-[12px] text-on-surface"
              />
            </label>
            <label className="space-y-1">
              <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
                Time
              </span>
              <input
                type="time"
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="w-full rounded-md bg-surface border border-outline-variant px-2.5 py-2 text-[12px] text-on-surface"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-label text-[11px] font-semibold text-on-surface-variant block">
              Location / Address
            </span>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Villa / Building, Street, Area"
              className="w-full rounded-md bg-surface border border-outline-variant px-2.5 py-2 text-[12px] text-on-surface"
            />
          </label>

          <LiveMapWidget
            activeCountry={activeCountry}
            customerLabel={address}
            customerLat={pinCoords.lat}
            customerLng={pinCoords.lng}
            partnerPins={partnerMapPins}
            pinDropEnabled
            compact
            onSelectLocation={handleMapSelect}
          />
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-red-50 border border-red-300 px-3 py-2 text-[12px] font-bold text-red-700">
            {errorMsg}
          </div>
        )}

        {/* 6. Request Service Button - GREEN */}
        <button
          type="submit"
          className="w-full rounded-xl bg-[#22C55E] hover:bg-[#16A34A] active:scale-[0.99] transition-all text-white py-3.5 font-headline text-[15px] font-extrabold shadow-sm cursor-pointer"
        >
          Request Service
        </button>
      </form>

      {zoomUrl && (
        <FullScreenPhotoZoomModal
          photoUrl={zoomUrl}
          title={serviceName || 'Uploaded Work Photo'}
          onClose={() => setZoomUrl(null)}
        />
      )}
    </div>
  );
}
