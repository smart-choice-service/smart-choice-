import React, { useEffect, useMemo, useState } from 'react';
import { getCitiesForCountry, getDefaultCoordsForCountry } from '../../data/countryCityAreasData';
import { COUNTRY_PRIMARY_CITY } from './countries195';
import { UAE_MAP_ZONES } from './initialData';
import type { CountryItem } from './types';
import {
  escapeMapHtml,
  LeafletCircleSpec,
  LeafletMarkerSpec,
  LeafletPolylineSpec,
} from '../LeafletMapCanvas';
import { GoogleMapCanvas } from '../GoogleMapCanvas';
import { notifyGmpQuotaExceeded } from '../../utils/mapsConfig';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const km = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0.2, Number(km.toFixed(1)));
}

function findNearestZone(lat: number, lng: number) {
  let best = UAE_MAP_ZONES[0];
  let bestDist = Infinity;
  for (const z of UAE_MAP_ZONES) {
    const d = haversineKm(lat, lng, z.lat, z.lng);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
}

async function reverseGeocodeLabel(lat: number, lng: number, fallbackLabel: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/maps/reverse-geocode', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat, lng }),
    });
    window.clearTimeout(timer);
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      address?: string;
      quotaExceeded?: boolean;
    };
    if (res.status === 429 || data.quotaExceeded) {
      notifyGmpQuotaExceeded();
    }
    if (data.address && data.address.trim()) {
      return data.address.trim();
    }
  } catch {
    // ignore geocoding network errors
  }
  return fallbackLabel;
}

export interface LiveMapPartnerPin {
  id: string;
  name: string;
  trade?: string;
  lat: number;
  lng: number;
  online?: boolean;
}

interface LiveMapWidgetProps {
  activeCountry?: CountryItem;
  customerLabel: string;
  customerLat: number;
  customerLng: number;
  partnerPins?: LiveMapPartnerPin[];
  activePartnerName?: string | null;
  pinDropEnabled?: boolean;
  showNavigateButton?: boolean;
  showSatelliteBar?: boolean;
  compact?: boolean;
  onSelectLocation?: (loc: { label: string; lat: number; lng: number }) => void;
}

interface AnimatedPartnerPin extends LiveMapPartnerPin {
  isLead: boolean;
  km: number;
  etaMins: number;
}

export function LiveMapWidget({
  activeCountry,
  customerLabel,
  customerLat,
  customerLng,
  partnerPins,
  activePartnerName,
  pinDropEnabled = false,
  showNavigateButton = false,
  showSatelliteBar = false,
  compact = false,
  onSelectLocation,
}: LiveMapWidgetProps) {
  const [tick, setTick] = useState(0);
  const [navActive, setNavActive] = useState(false);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [liveGpsCoords, setLiveGpsCoords] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);
  const [recenterTick, setRecenterTick] = useState(0);
  const [osrmPath, setOsrmPath] = useState<Array<{ lat: number; lng: number }> | null>(null);

  // Live browser GPS watch so user's blue live dot tracks continuously when permission is granted
  useEffect(() => {
    if (!navigator.geolocation || typeof navigator.geolocation.watchPosition !== 'function') {
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setLiveGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          accuracy: pos.coords.accuracy,
        });
      },
      () => {
        // user hasn't granted GPS yet; Center GPS button prompts interactively
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 },
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTick((t) => (t + 1) % 8);
    }, 2400);
    return () => window.clearInterval(timer);
  }, []);

  const isUae = !activeCountry || activeCountry.isoCode === 'AE';
  const countryHub = activeCountry
    ? COUNTRY_PRIMARY_CITY[activeCountry.isoCode] || activeCountry.name
    : 'Al Majaz, Sharjah';

  const defaultPartners: LiveMapPartnerPin[] = useMemo(
    () => [
      {
        id: 'SP-102',
        name: isUae ? 'Tariq Mansoori' : `${countryHub.split(' ')[0]} Lead`,
        trade: 'AC Service',
        lat: Number((customerLat + 0.008).toFixed(5)),
        lng: Number((customerLng + 0.011).toFixed(5)),
        online: true,
      },
      {
        id: 'SP-101',
        name: isUae ? 'Amina Hassan' : 'Care Specialist',
        trade: 'Cleaning',
        lat: Number((customerLat - 0.011).toFixed(5)),
        lng: Number((customerLng - 0.009).toFixed(5)),
        online: true,
      },
    ],
    [isUae, countryHub, customerLat, customerLng],
  );

  const pins = partnerPins && partnerPins.length > 0 ? partnerPins : defaultPartners;
  const leadPartner =
    pins.find(
      (p) =>
        activePartnerName &&
        p.name.toLowerCase().includes(activePartnerName.split(' ')[0].toLowerCase()),
    ) ?? pins[0];

  const progress = [0.15, 0.25, 0.35, 0.45, 0.55, 0.42, 0.3, 0.2][tick];

  const animatedPartners: AnimatedPartnerPin[] = useMemo(
    () =>
      pins.map((p) => {
        const isLead = Boolean(leadPartner && p.id === leadPartner.id);
        const lat = isLead ? p.lat + (customerLat - p.lat) * progress : p.lat;
        const lng = isLead ? p.lng + (customerLng - p.lng) * progress : p.lng;
        const km = haversineKm(lat, lng, customerLat, customerLng);
        const etaMins = Math.max(3, Math.round(km * 2.2));
        return {
          ...p,
          isLead,
          lat,
          lng,
          km,
          etaMins,
        };
      }),
    [pins, leadPartner, customerLat, customerLng, progress],
  );

  const leadAnimated =
    animatedPartners.find((p) => p.isLead) ?? animatedPartners[0];

  // Fetch route road path from backend proxy when Navigation is enabled
  useEffect(() => {
    if (!navActive || !leadPartner) {
      setOsrmPath(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/maps/route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pickup: leadPartner.name || 'Specialist',
            dropoff: customerLabel || 'Customer',
            regionCode: activeCountry?.isoCode,
            pickupCoords: { lat: leadPartner.lat, lng: leadPartner.lng },
            dropoffCoords: { lat: customerLat, lng: customerLng },
          }),
        });
        if (cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          routePath?: Array<{ lat: number; lng: number }>;
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          notifyGmpQuotaExceeded();
        }
        if (!cancelled && Array.isArray(data.routePath) && data.routePath.length >= 2) {
          setOsrmPath(data.routePath);
        }
      } catch {
        // straight line fallback draws cleanly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    navActive,
    leadPartner?.id,
    leadPartner?.lat,
    leadPartner?.lng,
    leadPartner?.name,
    customerLat,
    customerLng,
    customerLabel,
    activeCountry?.isoCode,
  ]);

  const handlePinPick = async (lat: number, lng: number) => {
    if (!onSelectLocation) return;
    const fallbackLabel = isUae
      ? `Pinned near ${findNearestZone(lat, lng).label}`
      : `Pinned in ${countryHub}, ${activeCountry?.name || ''}`.trim();
    onSelectLocation({ label: fallbackLabel, lat, lng });
    const resolved = await reverseGeocodeLabel(lat, lng, fallbackLabel);
    if (resolved !== fallbackLabel) {
      onSelectLocation({ label: resolved, lat, lng });
    }
  };

  const handleCenterGps = () => {
    if (!navigator.geolocation) {
      const fallback = getDefaultCoordsForCountry(activeCountry?.isoCode, activeCountry?.name);
      const label = isUae ? UAE_MAP_ZONES[0].label : `${countryHub}, ${activeCountry?.name || ''}`;
      onSelectLocation?.({ label, lat: fallback.lat, lng: fallback.lng });
      setRecenterTick((t) => t + 1);
      setGpsFeedback('GPS unavailable in browser — centered on local city hub.');
      return;
    }

    setLocatingGps(true);
    setGpsFeedback(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const rawLat = Number(pos.coords.latitude.toFixed(5));
        const rawLng = Number(pos.coords.longitude.toFixed(5));
        setLiveGpsCoords({ lat: rawLat, lng: rawLng, accuracy: pos.coords.accuracy });
        setLocatingGps(false);
        setRecenterTick((t) => t + 1);

        const defaultLbl = isUae
          ? `Live GPS · ${findNearestZone(rawLat, rawLng).label}`
          : `Live GPS · ${countryHub}, ${activeCountry?.name || ''}`;
        onSelectLocation?.({ label: defaultLbl, lat: rawLat, lng: rawLng });
        const geocoded = await reverseGeocodeLabel(rawLat, rawLng, defaultLbl);
        if (geocoded !== defaultLbl) {
          onSelectLocation?.({ label: `Live GPS · ${geocoded}`, lat: rawLat, lng: rawLng });
        }
      },
      () => {
        setLocatingGps(false);
        const fallback = isUae
          ? { lat: UAE_MAP_ZONES[0].lat, lng: UAE_MAP_ZONES[0].lng }
          : getDefaultCoordsForCountry(activeCountry?.isoCode, activeCountry?.name);
        const label = isUae
          ? UAE_MAP_ZONES[0].label
          : `${countryHub}, ${activeCountry?.name || ''}`;
        onSelectLocation?.({ label, lat: fallback.lat, lng: fallback.lng });
        setRecenterTick((t) => t + 1);
        setGpsFeedback('GPS permission blocked — centered on active area.');
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 0 },
    );
  };

  const customZones = useMemo(() => {
    if (isUae) {
      return [UAE_MAP_ZONES[0], UAE_MAP_ZONES[1], UAE_MAP_ZONES[3], UAE_MAP_ZONES[5]];
    }
    const cities = getCitiesForCountry(activeCountry?.isoCode, activeCountry?.name);
    const areaPills: Array<{ id: string; label: string; addressExample: string; lat: number; lng: number }> = [];
    for (const c of cities.slice(0, 2)) {
      areaPills.push({
        id: `city-${c.name}`,
        label: c.name,
        addressExample: `${c.name}, ${activeCountry?.name || ''}`,
        lat: c.lat,
        lng: c.lng,
      });
      for (const ar of c.areas.slice(0, 1)) {
        areaPills.push({
          id: `area-${ar.name}`,
          label: ar.name,
          addressExample: `${ar.name}, ${c.name}, ${activeCountry?.name || ''}`,
          lat: ar.lat,
          lng: ar.lng,
        });
      }
    }
    return areaPills;
  }, [isUae, activeCountry?.isoCode, activeCountry?.name]);

  const markers = useMemo<LeafletMarkerSpec[]>(() => {
    const list: LeafletMarkerSpec[] = [
      {
        id: 'customer-pin',
        lat: customerLat,
        lng: customerLng,
        title: `Customer Pin: ${customerLabel}`,
        draggable: Boolean(pinDropEnabled && onSelectLocation),
        zIndexOffset: 220,
        iconSize: [110, 34],
        iconAnchor: [55, 32],
        onDragEnd: pinDropEnabled && onSelectLocation
          ? (coords) => void handlePinPick(coords.lat, coords.lng)
          : undefined,
        badge: {
          text: 'Customer Pin',
          bg: '#0f2c59',
          color: '#ffffff',
          border: '#ffffff',
          icon: '📍',
          variant: 'pin',
        },
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="background:#0f2c59;color:#ffffff;font-size:10px;font-weight:800;padding:2px 8px;border-radius:9999px;border:2px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.3);white-space:nowrap;">📍 Customer Pin</div>
          <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #0f2c59;margin-top:-1px;"></div>
        </div>`,
      },
    ];

    if (liveGpsCoords) {
      list.push({
        id: 'hs-live-gps',
        lat: liveGpsCoords.lat,
        lng: liveGpsCoords.lng,
        title: 'My Live GPS',
        zIndexOffset: 300,
        iconSize: [44, 34],
        iconAnchor: [22, 24],
        badge: {
          text: 'You',
          bg: '#2563eb',
          color: '#ffffff',
          border: '#ffffff',
          variant: 'gps',
        },
        html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:none;">
          <span style="background:#2563eb;color:#ffffff;font-size:9px;font-weight:800;padding:1px 5px;border-radius:4px;border:1.5px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.28);margin-bottom:2px;white-space:nowrap;">You</span>
          <span style="width:14px;height:14px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.28),0 2px 6px rgba(0,0,0,0.3);display:inline-block;"></span>
        </div>`,
      });
    }

    for (const p of animatedPartners) {
      const rawFirst = p.name.split(' ')[0];
      const firstName = escapeMapHtml(rawFirst);
      const bg = p.isLead ? '#c2410c' : '#ffffff';
      const fg = p.isLead ? '#ffffff' : '#111827';
      const border = p.isLead ? '#ffffff' : '#cbd5e1';
      list.push({
        id: `partner-${p.id}`,
        lat: p.lat,
        lng: p.lng,
        title: `${p.name} · ${p.trade || 'Specialist'} (${p.km} KM)`,
        zIndexOffset: p.isLead ? 200 : 150,
        iconSize: [120, 26],
        iconAnchor: [60, 13],
        badge: {
          text: `${rawFirst} · ${p.km} KM`,
          bg,
          color: fg,
          border,
          icon: '🔧',
          variant: 'pill',
        },
        html: `<div style="background:${bg};color:${fg};font-size:9px;font-weight:800;padding:2px 7px;border-radius:9999px;border:1.5px solid ${border};box-shadow:0 2px 8px rgba(0,0,0,0.25);white-space:nowrap;text-align:center;">🔧 ${firstName} · ${p.km} KM</div>`,
      });
    }

    return list;
  }, [customerLat, customerLng, customerLabel, pinDropEnabled, liveGpsCoords, animatedPartners]);

  const polylines = useMemo<LeafletPolylineSpec[]>(() => {
    if (!leadAnimated) return [];
    const pts =
      osrmPath && osrmPath.length >= 2
        ? osrmPath
        : [
            { lat: leadAnimated.lat, lng: leadAnimated.lng },
            { lat: customerLat, lng: customerLng },
          ];
    return [
      {
        path: pts,
        color: navActive ? '#FF6B00' : '#0B4380',
        weight: navActive ? 5 : 3,
        opacity: navActive ? 0.95 : 0.65,
      },
    ];
  }, [osrmPath, leadAnimated, customerLat, customerLng, navActive]);

  const circles = useMemo<LeafletCircleSpec[]>(() => {
    if (!liveGpsCoords) return [];
    return [
      {
        center: { lat: liveGpsCoords.lat, lng: liveGpsCoords.lng },
        radiusMeters: Math.min(Math.max(liveGpsCoords.accuracy || 40, 20), 220),
        color: '#2563EB',
        opacity: 0.4,
        weight: 1.5,
        fillColor: '#2563EB',
        fillOpacity: 0.14,
      },
    ];
  }, [liveGpsCoords]);

  const fitBoundsPoints = useMemo(() => {
    if (!navActive || !leadAnimated) return null;
    const pts = [
      { lat: customerLat, lng: customerLng },
      { lat: leadAnimated.lat, lng: leadAnimated.lng },
    ];
    if (liveGpsCoords) pts.push({ lat: liveGpsCoords.lat, lng: liveGpsCoords.lng });
    return pts;
  }, [navActive, customerLat, customerLng, leadAnimated?.id, liveGpsCoords]);

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${customerLat},${customerLng}`;
  const heightClass = compact ? 'h-48' : 'h-60';

  return (
    <div className="flex flex-col gap-2">
      {onSelectLocation && customZones.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {customZones.map((zone) => {
            const active =
              Math.abs(customerLat - zone.lat) < 0.025 &&
              Math.abs(customerLng - zone.lng) < 0.025;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => {
                  onSelectLocation({
                    label: zone.addressExample,
                    lat: zone.lat,
                    lng: zone.lng,
                  });
                  setRecenterTick((t) => t + 1);
                }}
                className={`rounded-full px-2.5 py-1 font-label text-[10px] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface border-outline-variant text-on-surface hover:bg-surface-container'
                }`}
              >
                {zone.label.split(',')[0]}
              </button>
            );
          })}
        </div>
      )}

      <div
        className={`relative isolate z-0 w-full ${heightClass} rounded-xl overflow-hidden border border-outline-variant bg-[#E6EFF6] select-none`}
      >
        <GoogleMapCanvas
          region={activeCountry?.isoCode}
          center={{ lat: customerLat, lng: customerLng }}
          zoom={14}
          mapType={mapType}
          markers={markers}
          polylines={polylines}
          circles={circles}
          fitBoundsPoints={fitBoundsPoints}
          fitBoundsNonce={navActive ? recenterTick + 1 : 0}
          panToPoint={navActive ? null : { lat: customerLat, lng: customerLng }}
          panNonce={recenterTick}
          targetZoom={14}
          onMapClick={
            pinDropEnabled && onSelectLocation
              ? (coords) => void handlePinPick(coords.lat, coords.lng)
              : undefined
          }
        />

        {/* Top-left live map controls — shown ONLY on active tracking / map page */}
        {showSatelliteBar && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2 left-2 flex flex-wrap items-center gap-1 z-[400]"
          >
            <button
              type="button"
              onClick={() => setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
              className="rounded bg-white/95 hover:bg-white border border-outline-variant px-2 py-0.5 font-label text-[10px] font-bold text-slate-900 shadow-xs flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[12px] text-primary" aria-hidden="true">
                {mapType === 'roadmap' ? 'satellite_alt' : 'map'}
              </span>
              <span>{mapType === 'roadmap' ? 'Satellite' : 'Streets'}</span>
            </button>
            <span className="rounded bg-emerald-600/95 text-white px-2 py-0.5 font-mono text-[9px] font-bold shadow-xs flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              <span>LIVE MAP</span>
            </span>
          </div>
        )}

        {pinDropEnabled && (
          <span className="absolute top-2 right-2 rounded-full bg-white/95 border border-outline-variant px-2 py-0.5 font-label text-[9px] font-bold text-primary shadow-xs pointer-events-none z-[400] hidden sm:inline-flex">
            Tap map to drop pin
          </span>
        )}

        {/* Bottom action bar */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-2 left-2 right-11 flex flex-wrap items-center justify-between gap-1.5 z-[400] pointer-events-none"
        >
          <span className="rounded bg-white/95 border border-outline-variant px-2 py-0.5 font-mono text-[10px] font-semibold text-primary tabular-nums truncate max-w-[165px] shadow-xs pointer-events-auto">
            {customerLat.toFixed(4)}°, {customerLng.toFixed(4)}°
          </span>
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={handleCenterGps}
              disabled={locatingGps}
              className="rounded bg-primary text-on-primary px-2 py-1 font-label text-[10px] font-semibold flex items-center gap-1 cursor-pointer shadow-xs disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                my_location
              </span>
              <span>{locatingGps ? 'Locating...' : 'Center GPS'}</span>
            </button>
            {showNavigateButton && (
              <button
                type="button"
                onClick={() => setNavActive((v) => !v)}
                className="rounded bg-accent text-white px-2 py-1 font-label text-[10px] font-bold flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-[12px]" aria-hidden="true">
                  navigation
                </span>
                <span>{navActive ? 'Hide Route' : 'Navigate'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {gpsFeedback && (
        <p className="font-label text-[10px] text-amber-700 font-semibold px-1">{gpsFeedback}</p>
      )}

      {showNavigateButton && navActive && (
        <div className="rounded-lg bg-primary-container/50 border border-primary/25 p-2.5 flex items-center justify-between gap-2 text-[11px]">
          <div className="min-w-0">
            <p className="font-title font-bold text-primary truncate">
              Route Active · {leadAnimated?.km ?? 1.2} KM ({leadAnimated?.etaMins ?? 4} mins)
            </p>
            <p className="font-body text-on-surface-variant truncate">
              Destination: {customerLabel} ({customerLat.toFixed(4)}, {customerLng.toFixed(4)})
            </p>
          </div>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md bg-primary text-on-primary px-2.5 py-1.5 font-label text-[11px] font-bold whitespace-nowrap shrink-0"
          >
            Open in Google Maps
          </a>
        </div>
      )}
    </div>
  );
}
