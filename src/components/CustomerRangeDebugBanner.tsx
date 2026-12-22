import { useEffect, useMemo, useState } from 'react';
import { checkCountryPartnerAvailability } from '../utils/serviceFinanceStore';
import { useGlobalServiceRadiusKm } from '../utils/zoneControlStore';

export interface CustomerRangeDebugBannerProps {
  serviceId: string;
  countryCode?: string | null;
  city?: string | null;
  address?: string | null;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  preferredPartnerId?: string | null;
  preferredPartnerName?: string | null;
  specialtyHint?: string;
  vehicleType?: string;
  theme?: 'dark' | 'light';
}

export function CustomerRangeDebugBanner({
  serviceId,
  countryCode,
  city,
  address,
  lat,
  lng,
  distanceKm,
  preferredPartnerId,
  preferredPartnerName,
  specialtyHint,
  vehicleType,
  theme = 'light',
}: CustomerRangeDebugBannerProps) {
  const adminRangeKm = useGlobalServiceRadiusKm(serviceId);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const bump = () => setRefreshTick((t) => t + 1);
    window.addEventListener('sc-firestore-partners-updated', bump);
    window.addEventListener('sc-admin-config-updated', bump);
    window.addEventListener('sc-zone-control-updated', bump);
    return () => {
      window.removeEventListener('sc-firestore-partners-updated', bump);
      window.removeEventListener('sc-admin-config-updated', bump);
      window.removeEventListener('sc-zone-control-updated', bump);
    };
  }, []);

  const availability = useMemo(
    () =>
      checkCountryPartnerAvailability({
        serviceId,
        countryCode,
        city,
        address,
        lat,
        lng,
        customerLat: lat,
        customerLng: lng,
        distanceKm,
        preferredPartnerId,
        preferredPartnerName,
        specialtyHint,
        vehicleType,
      }),
    [
      serviceId,
      countryCode,
      city,
      address,
      lat,
      lng,
      distanceKm,
      preferredPartnerId,
      preferredPartnerName,
      specialtyHint,
      vehicleType,
      adminRangeKm,
      refreshTick,
    ],
  );

  const effectiveRangeKm = availability.maxRadiusKm || adminRangeKm;
  const nearestText =
    typeof availability.nearestPartnerKm === 'number' && Number.isFinite(availability.nearestPartnerKm)
      ? `${availability.nearestPartnerKm.toFixed(1)} KM`
      : 'N/A';

  const containerClass =
    theme === 'dark'
      ? availability.available
        ? 'rounded-xl bg-emerald-950/50 border border-emerald-500/40 px-3 py-2 text-[11px] font-semibold text-emerald-200 flex flex-wrap items-center gap-x-2 gap-y-1'
        : 'rounded-xl bg-rose-950/50 border border-rose-500/40 px-3 py-2 text-[11px] font-semibold text-rose-200 flex flex-wrap items-center gap-x-2 gap-y-1'
      : availability.available
        ? 'rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-semibold text-emerald-900 flex flex-wrap items-center gap-x-2 gap-y-1'
        : 'rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-semibold text-rose-900 flex flex-wrap items-center gap-x-2 gap-y-1';

  return (
    <div className={containerClass} data-testid="customer-range-debug-banner">
      <span>
        Admin Range: <strong>{effectiveRangeKm} KM</strong>
      </span>
      <span aria-hidden="true">|</span>
      <span>
        Nearest Partner: <strong>{nearestText}</strong>
      </span>
      <span aria-hidden="true">|</span>
      <span>
        Status: <strong>{availability.available ? 'Available' : 'Not Available'}</strong>
      </span>
    </div>
  );
}
