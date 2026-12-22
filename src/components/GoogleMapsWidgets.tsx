import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getAreasForCity,
  getCitiesForCountry,
  getDefaultCoordsForCountry,
} from '../data/countryCityAreasData';
import {
  escapeMapHtml,
  LeafletCircleSpec,
  LeafletMarkerSpec,
  LeafletPolylineSpec,
} from './LeafletMapCanvas';
import { GoogleMapCanvas } from './GoogleMapCanvas';
import { notifyGmpQuotaExceeded, useGoogleMapsClientConfig } from '../utils/mapsConfig';

export interface Coords {
  lat: number;
  lng: number;
}

export { useGoogleMapsClientConfig };

export function resolveEntityCoords(input: {
  lat?: number | null;
  lng?: number | null;
  liveLocation?: { lat?: number; lng?: number } | null;
  mapPin?: { lat?: number; lng?: number } | null;
  countryCode?: string | null;
  countryName?: string | null;
  city?: string | null;
  area?: string | null;
  offsetIndex?: number;
}): Coords {
  const {
    lat,
    lng,
    liveLocation,
    mapPin,
    countryCode,
    countryName,
    city,
    area,
    offsetIndex = 0,
  } = input;

  if (
    liveLocation &&
    typeof liveLocation.lat === 'number' &&
    typeof liveLocation.lng === 'number' &&
    Number.isFinite(liveLocation.lat) &&
    Number.isFinite(liveLocation.lng)
  ) {
    return { lat: liveLocation.lat, lng: liveLocation.lng };
  }

  if (
    mapPin &&
    typeof mapPin.lat === 'number' &&
    typeof mapPin.lng === 'number' &&
    Number.isFinite(mapPin.lat) &&
    Number.isFinite(mapPin.lng)
  ) {
    return { lat: mapPin.lat, lng: mapPin.lng };
  }

  const normalizedCountry = (countryCode || '').trim().toUpperCase();
  const isDefaultSeedDubai =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Math.abs(lat - 25.204) < 0.002 &&
    Math.abs(lng - 55.27) < 0.002;

  if (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0) &&
    !(isDefaultSeedDubai && normalizedCountry && normalizedCountry !== 'AE')
  ) {
    return { lat, lng };
  }

  if (countryCode && city) {
    const areas = getAreasForCity(countryCode, city, countryName);
    if (area) {
      const areaLower = area.trim().toLowerCase();
      const matchedArea = areas.find(
        (a) =>
          a.name.toLowerCase() === areaLower ||
          areaLower.includes(a.name.toLowerCase()) ||
          a.name.toLowerCase().includes(areaLower)
      );
      if (matchedArea) {
        return { lat: matchedArea.lat, lng: matchedArea.lng };
      }
    }
    const cities = getCitiesForCountry(countryCode, countryName);
    const cityLower = city.trim().toLowerCase();
    const matchedCity = cities.find(
      (c) =>
        c.name.toLowerCase() === cityLower ||
        cityLower.includes(c.name.toLowerCase()) ||
        c.name.toLowerCase().includes(cityLower)
    );
    if (matchedCity) {
      const jitter = offsetIndex > 0 ? ((offsetIndex % 5) - 2) * 0.0065 : 0;
      return {
        lat: Number((matchedCity.lat + jitter).toFixed(5)),
        lng: Number((matchedCity.lng - jitter * 0.8).toFixed(5)),
      };
    }
  }

  const base = getDefaultCoordsForCountry(countryCode, countryName);
  if (offsetIndex > 0) {
    const angle = (offsetIndex * 1.15) % (Math.PI * 2);
    const radius = 0.008 + (offsetIndex % 3) * 0.004;
    return {
      lat: Number((base.lat + Math.sin(angle) * radius).toFixed(5)),
      lng: Number((base.lng + Math.cos(angle) * radius).toFixed(5)),
    };
  }
  return base;
}

export function decodeGooglePolyline(encoded?: string): Coords[] {
  if (!encoded) return [];
  const points: Coords[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

const haversineMeters = (a: Coords, b: Coords): number => {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const x =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinDLng * sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

export interface LiveRouteMapProps {
  apiKey?: string;
  quotaExceeded?: boolean;
  pickupLabel: string;
  dropoffLabel: string;
  pickupCoords: Coords;
  dropoffCoords: Coords;
  routePath?: Coords[];
  encodedPolyline?: string;
  driverProgress: number;
  driverLabel?: string;
  driverCoords?: Coords | null;
  showDriverMarker?: boolean;
  liveGpsCoords?: (Coords & { accuracy?: number }) | null;
  onRequestLiveGps?: (notifyOnUpdate?: boolean) => void;
  language?: string;
  region?: string;
  heightClass?: string;
  pinSelectMode?: 'pickup' | 'dropoff' | null;
  onMapPinSelect?: (target: 'pickup' | 'dropoff', coords: Coords) => void;
}

export const LiveRouteMap: React.FC<LiveRouteMapProps> = ({
  apiKey: propApiKey,
  quotaExceeded: propQuotaExceeded,
  pickupLabel,
  dropoffLabel,
  pickupCoords,
  dropoffCoords,
  routePath,
  encodedPolyline,
  driverProgress,
  driverLabel = 'Driver',
  driverCoords = null,
  showDriverMarker = true,
  liveGpsCoords = null,
  onRequestLiveGps,
  language = 'en',
  region,
  heightClass = 'h-72',
  pinSelectMode = null,
  onMapPinSelect,
}) => {
  const clientMapsConfig = useGoogleMapsClientConfig();
  const effectiveApiKey = propApiKey ?? clientMapsConfig.apiKey;
  const effectiveQuotaExceeded = propQuotaExceeded ?? clientMapsConfig.quotaExceeded;
  const isGoogleMapsActive =
    Boolean(effectiveApiKey) && effectiveApiKey !== 'osm-free' && !effectiveQuotaExceeded;

  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [focusMode, setFocusMode] = useState<'route' | 'gps'>('route');
  const [gpsRecenterTick, setGpsRecenterTick] = useState(0);
  const [routeFitTick, setRouteFitTick] = useState(0);
  const [clientRoutePath, setClientRoutePath] = useState<Coords[] | null>(null);
  const prevGpsRef = useRef<Coords | null>(null);

  const precomputedPath = useMemo(() => {
    if (encodedPolyline) {
      const decoded = decodeGooglePolyline(encodedPolyline);
      if (decoded.length >= 2) return decoded;
    }
    if (Array.isArray(routePath) && routePath.length > 2) return routePath;
    return null;
  }, [routePath, encodedPolyline]);

  const pointsDifferent =
    Math.abs(pickupCoords.lat - dropoffCoords.lat) > 0.0008 ||
    Math.abs(pickupCoords.lng - dropoffCoords.lng) > 0.0008;

  // Fetch route geometry from backend proxy when only endpoints were passed
  useEffect(() => {
    if (precomputedPath || !pointsDifferent) {
      setClientRoutePath(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/maps/route', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pickup: pickupLabel || `${pickupCoords.lat},${pickupCoords.lng}`,
            dropoff: dropoffLabel || `${dropoffCoords.lat},${dropoffCoords.lng}`,
            regionCode: region,
            pickupCoords,
            dropoffCoords,
          }),
        });
        if (cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          encodedPolyline?: string;
          routePath?: Coords[];
          quotaExceeded?: boolean;
        };
        if (res.status === 429 || data.quotaExceeded) {
          notifyGmpQuotaExceeded();
        }
        if (cancelled) return;
        if (data.encodedPolyline) {
          const decoded = decodeGooglePolyline(data.encodedPolyline);
          if (decoded.length >= 2) {
            setClientRoutePath(decoded);
            return;
          }
        }
        if (Array.isArray(data.routePath) && data.routePath.length >= 2) {
          setClientRoutePath(data.routePath);
        }
      } catch {
        // ignore network error; straight line fallback still draws cleanly
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    precomputedPath,
    pointsDifferent,
    pickupCoords.lat,
    pickupCoords.lng,
    dropoffCoords.lat,
    dropoffCoords.lng,
    pickupLabel,
    dropoffLabel,
    region,
  ]);

  const activePath = useMemo(
    () =>
      precomputedPath ||
      clientRoutePath ||
      (Array.isArray(routePath) && routePath.length >= 2 ? routePath : [pickupCoords, dropoffCoords]),
    [precomputedPath, clientRoutePath, routePath, pickupCoords, dropoffCoords]
  );

  // Fit bounds when Pickup / Dropoff / Route changes
  useEffect(() => {
    setFocusMode('route');
    setRouteFitTick((t) => t + 1);
  }, [pickupCoords.lat, pickupCoords.lng, dropoffCoords.lat, dropoffCoords.lng]);

  // Live GPS track pan
  useEffect(() => {
    if (!liveGpsCoords) return;
    const prev = prevGpsRef.current;
    prevGpsRef.current = { lat: liveGpsCoords.lat, lng: liveGpsCoords.lng };
    if (!prev) return;
    if (haversineMeters(prev, liveGpsCoords) >= 5 && focusMode === 'gps') {
      setGpsRecenterTick((t) => t + 1);
    }
  }, [liveGpsCoords, focusMode]);

  const idx = Math.min(
    activePath.length - 1,
    Math.max(0, Math.round(driverProgress * (activePath.length - 1)))
  );
  const driverPos: Coords =
    driverCoords && Number.isFinite(driverCoords.lat) && Number.isFinite(driverCoords.lng)
      ? driverCoords
      : activePath.length > 2
        ? activePath[idx]
        : {
            lat: pickupCoords.lat + (dropoffCoords.lat - pickupCoords.lat) * driverProgress,
            lng: pickupCoords.lng + (dropoffCoords.lng - pickupCoords.lng) * driverProgress,
          };

  const markers = useMemo<LeafletMarkerSpec[]>(() => {
    const list: LeafletMarkerSpec[] = [];

    // Green Pickup Pin
    list.push({
      id: 'pickup-pin',
      lat: pickupCoords.lat,
      lng: pickupCoords.lng,
      title: `Pickup: ${pickupLabel || 'Origin'}`,
      draggable: Boolean(onMapPinSelect),
      zIndexOffset: 200,
      iconSize: [96, 36],
      iconAnchor: [48, 34],
      onDragEnd: onMapPinSelect ? (coords) => onMapPinSelect('pickup', coords) : undefined,
      badge: {
        text: 'Pickup',
        bg: '#16a34a',
        color: '#ffffff',
        border: '#ffffff',
        dotColor: '#bbf7d0',
        variant: 'pin',
      },
      html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
        <div style="background:#16a34a;color:#ffffff;font-size:10px;font-weight:800;padding:3px 8px;border-radius:9999px;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.3);white-space:nowrap;display:flex;align-items:center;gap:4px;">
          <span style="width:7px;height:7px;border-radius:9999px;background:#bbf7d0;display:inline-block;"></span>
          <span>Pickup</span>
        </div>
        <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #16a34a;margin-top:-1px;"></div>
      </div>`,
    });

    // Red Drop-off Pin
    if (pointsDifferent || Boolean(dropoffLabel.trim())) {
      list.push({
        id: 'dropoff-pin',
        lat: dropoffCoords.lat,
        lng: dropoffCoords.lng,
        title: `Drop-off: ${dropoffLabel || 'Destination'}`,
        draggable: Boolean(onMapPinSelect),
        zIndexOffset: 210,
        iconSize: [104, 36],
        iconAnchor: [52, 34],
        onDragEnd: onMapPinSelect ? (coords) => onMapPinSelect('dropoff', coords) : undefined,
        badge: {
          text: 'Drop-off',
          bg: '#dc2626',
          color: '#ffffff',
          border: '#ffffff',
          dotColor: '#fecaca',
          variant: 'pin',
        },
        html: `<div style="display:flex;flex-direction:column;align-items:center;pointer-events:auto;">
          <div style="background:#dc2626;color:#ffffff;font-size:10px;font-weight:800;padding:3px 8px;border-radius:9999px;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.3);white-space:nowrap;display:flex;align-items:center;gap:4px;">
            <span style="width:7px;height:7px;border-radius:9999px;background:#fecaca;display:inline-block;"></span>
            <span>Drop-off</span>
          </div>
          <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #dc2626;margin-top:-1px;"></div>
        </div>`,
      });
    }

    // Live GPS Blue Dot
    if (liveGpsCoords) {
      list.push({
        id: 'live-gps-dot',
        lat: liveGpsCoords.lat,
        lng: liveGpsCoords.lng,
        title: 'My Live GPS Location',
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
          <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.28),0 2px 6px rgba(0,0,0,0.3);display:inline-block;"></span>
        </div>`,
      });
    }

    // Driver / Vehicle Pin
    if (showDriverMarker && pointsDifferent) {
      const safeDriver = escapeMapHtml(driverLabel || 'Driver');
      list.push({
        id: 'driver-marker',
        lat: driverPos.lat,
        lng: driverPos.lng,
        title: driverLabel,
        zIndexOffset: 250,
        iconSize: [110, 28],
        iconAnchor: [55, 14],
        badge: {
          text: driverLabel || 'Driver',
          bg: '#FF6B00',
          color: '#ffffff',
          border: '#ffffff',
          icon: '🚕',
          variant: 'pill',
        },
        html: `<div style="background:#FF6B00;color:#ffffff;font-size:10px;font-weight:800;padding:3px 8px;border-radius:8px;border:2px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.32);white-space:nowrap;text-align:center;">🚕 ${safeDriver}</div>`,
      });
    }

    return list;
  }, [
    pickupCoords.lat,
    pickupCoords.lng,
    dropoffCoords.lat,
    dropoffCoords.lng,
    pickupLabel,
    dropoffLabel,
    pointsDifferent,
    liveGpsCoords?.lat,
    liveGpsCoords?.lng,
    showDriverMarker,
    driverLabel,
    driverPos.lat,
    driverPos.lng,
    onMapPinSelect,
  ]);

  const polylines = useMemo<LeafletPolylineSpec[]>(() => {
    if (!pointsDifferent || activePath.length < 2) return [];
    return [
      { path: activePath, color: '#0F1E36', weight: 8, opacity: 0.4 },
      { path: activePath, color: '#FF6B00', weight: 5, opacity: 0.95 },
    ];
  }, [pointsDifferent, activePath]);

  const circles = useMemo<LeafletCircleSpec[]>(() => {
    if (!liveGpsCoords) return [];
    return [
      {
        center: { lat: liveGpsCoords.lat, lng: liveGpsCoords.lng },
        radiusMeters: Math.min(Math.max(liveGpsCoords.accuracy || 40, 20), 220),
        color: '#2563EB',
        opacity: 0.45,
        weight: 1.5,
        fillColor: '#2563EB',
        fillOpacity: 0.14,
      },
    ];
  }, [liveGpsCoords]);

  const fitBoundsPoints = useMemo(() => {
    if (focusMode !== 'route') return null;
    if (!pointsDifferent) return [pickupCoords];
    const pts: Coords[] = [pickupCoords, dropoffCoords];
    if (liveGpsCoords && haversineMeters(pickupCoords, liveGpsCoords) < 200_000) {
      pts.push({ lat: liveGpsCoords.lat, lng: liveGpsCoords.lng });
    }
    if (activePath.length > 2) {
      const step = Math.max(1, Math.floor(activePath.length / 20));
      for (let i = 0; i < activePath.length; i += step) {
        pts.push(activePath[i]);
      }
      pts.push(activePath[activePath.length - 1]);
    }
    return pts;
  }, [focusMode, pointsDifferent, pickupCoords, dropoffCoords, liveGpsCoords, activePath]);

  const panToPoint = useMemo(() => {
    if (focusMode === 'gps') {
      return liveGpsCoords ? { lat: liveGpsCoords.lat, lng: liveGpsCoords.lng } : pickupCoords;
    }
    if (!pointsDifferent) {
      return pickupCoords;
    }
    return null;
  }, [focusMode, liveGpsCoords, pickupCoords, pointsDifferent]);

  const centerLat = (pickupCoords.lat + dropoffCoords.lat) / 2;
  const centerLng = (pickupCoords.lng + dropoffCoords.lng) / 2;

  const externalDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    `${pickupCoords.lat},${pickupCoords.lng}`
  )}&destination=${encodeURIComponent(`${dropoffCoords.lat},${dropoffCoords.lng}`)}&travelmode=driving`;

  const handleCenterOnLiveGps = () => {
    onRequestLiveGps?.(true);
    setFocusMode('gps');
    setGpsRecenterTick((t) => t + 1);
  };

  const handleFitRoute = () => {
    setFocusMode('route');
    setRouteFitTick((t) => t + 1);
  };

  return (
    <div className="w-full rounded-2xl overflow-hidden border-2 border-slate-300 bg-white shadow-md">
      <div
        className={`w-full ${heightClass} relative isolate z-0 ${
          pinSelectMode ? 'ring-2 ring-inset ring-orange' : ''
        }`}
      >
        <GoogleMapCanvas
          apiKey={effectiveApiKey}
          quotaExceeded={effectiveQuotaExceeded}
          language={language}
          region={region}
          center={{ lat: centerLat, lng: centerLng }}
          zoom={14}
          mapType={mapType}
          markers={markers}
          polylines={polylines}
          circles={circles}
          fitBoundsPoints={fitBoundsPoints}
          fitBoundsNonce={routeFitTick}
          panToPoint={panToPoint}
          panNonce={gpsRecenterTick + (pointsDifferent ? 0 : routeFitTick)}
          targetZoom={focusMode === 'gps' ? 16 : 15}
          onMapClick={
            pinSelectMode && onMapPinSelect
              ? (coords) => onMapPinSelect(pinSelectMode, coords)
              : undefined
          }
        />

        {pinSelectMode && (
          <div className="absolute bottom-2.5 left-2.5 bg-orange text-white text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-md z-[400] pointer-events-none flex items-center gap-1">
            <span className="material-symbols-outlined text-xs">touch_app</span>
            <span>
              Tap Map to drop {pinSelectMode === 'pickup' ? 'Pickup (Green Pin)' : 'Drop-off (Red Pin)'}
            </span>
          </div>
        )}

        {/* Top-left Map Controls: Streets/Satellite, My GPS, Route */}
        <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1 z-[400]">
          <button
            type="button"
            onClick={() => setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
            className="bg-white/95 hover:bg-white text-navy text-[10px] font-bold px-2 py-1 rounded-lg shadow-md border border-slate-300 flex items-center gap-1 cursor-pointer"
            title="Switch Streets / Satellite view"
          >
            <span className="material-symbols-outlined text-xs text-orange">
              {mapType === 'roadmap' ? 'satellite_alt' : 'map'}
            </span>
            <span>{mapType === 'roadmap' ? 'Satellite' : 'Streets'}</span>
          </button>

          <button
            type="button"
            onClick={handleCenterOnLiveGps}
            className={`text-[10px] font-bold px-2 py-1 rounded-lg shadow-md border flex items-center gap-1 cursor-pointer ${
              focusMode === 'gps'
                ? 'bg-blue-600 text-white border-blue-700'
                : 'bg-white/95 text-navy border-slate-300 hover:bg-white'
            }`}
            title="Center on my live GPS location"
          >
            <span className="material-symbols-outlined text-xs">my_location</span>
            <span>My GPS</span>
          </button>

          {focusMode === 'gps' && (
            <button
              type="button"
              onClick={handleFitRoute}
              className="bg-navy/95 hover:bg-navy text-white text-[10px] font-bold px-2 py-1 rounded-lg shadow-md border border-white/20 flex items-center gap-1 cursor-pointer"
              title="Fit full route"
            >
              <span className="material-symbols-outlined text-xs text-orange">route</span>
              <span>Route</span>
            </button>
          )}
        </div>

        <a
          href={externalDirectionsUrl}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-2.5 right-12 bg-navy/95 hover:bg-navy text-white text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-lg flex items-center gap-1 z-[400] border border-white/20"
        >
          <span className="material-symbols-outlined text-xs text-orange">open_in_new</span>
          <span>Open in Google Maps</span>
        </a>
      </div>

      {/* Live Map Footer */}
      <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[10px]">
        <span className="text-slate-600 font-semibold truncate">
          {liveGpsCoords
            ? `📡 GPS ${liveGpsCoords.lat.toFixed(4)}, ${liveGpsCoords.lng.toFixed(4)} • `
            : ''}
          {(pickupLabel || 'Pickup').split(',')[0]} ➜ {(dropoffLabel || 'Drop-off').split(',')[0]}
        </span>
        <span className="font-bold text-emerald-700 shrink-0 flex items-center gap-1">
          <span className="material-symbols-outlined text-xs text-emerald-600">verified</span>
          <span>{isGoogleMapsActive ? 'Google Maps Live' : 'Fallback Map'}</span>
        </span>
      </div>
    </div>
  );
};

export const LocationPinCard: React.FC<{
  apiKey?: string;
  quotaExceeded?: boolean;
  lat: number;
  lng: number;
  title: string;
  address: string;
  language?: string;
  region?: string;
  heightClass?: string;
  secondaryPin?: { lat: number; lng: number; label: string } | null;
  interactivePinSelect?: boolean;
  onPinChange?: (coords: Coords) => void;
  darkTheme?: boolean;
  showControls?: boolean;
}> = ({
  apiKey,
  quotaExceeded,
  lat,
  lng,
  title,
  address,
  language,
  region,
  heightClass = 'h-44',
  secondaryPin = null,
  interactivePinSelect = false,
  onPinChange,
  darkTheme = false,
  showControls = true,
}) => {
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [userGps, setUserGps] = useState<Coords | null>(null);
  const [panTarget, setPanTarget] = useState<{ lat: number; lng: number; tick: number }>({
    lat,
    lng,
    tick: 0,
  });
  const [gpsBusy, setGpsBusy] = useState(false);

  useEffect(() => {
    setPanTarget((prev) => ({ lat, lng, tick: prev.tick + 1 }));
  }, [lat, lng]);

  const gmapsLink = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setPanTarget((prev) => ({ lat, lng, tick: prev.tick + 1 }));
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setUserGps(next);
        setPanTarget((prev) => ({ lat: next.lat, lng: next.lng, tick: prev.tick + 1 }));
        if (onPinChange) onPinChange(next);
        setGpsBusy(false);
      },
      () => {
        setPanTarget((prev) => ({ lat, lng, tick: prev.tick + 1 }));
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const markers = useMemo<LeafletMarkerSpec[]>(() => {
    const safeTitle = escapeMapHtml(title);
    const list: LeafletMarkerSpec[] = [
      {
        id: 'primary-pin',
        lat,
        lng,
        title,
        draggable: Boolean(interactivePinSelect && onPinChange),
        zIndexOffset: 200,
        iconSize: [120, 32],
        iconAnchor: [60, 30],
        onDragEnd: interactivePinSelect && onPinChange ? (c) => onPinChange(c) : undefined,
        badge: {
          text: title,
          bg: '#FF6B00',
          color: '#ffffff',
          border: '#ffffff',
          icon: '📍',
          variant: 'pin',
        },
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="background:#FF6B00;color:#ffffff;font-size:10px;font-weight:800;padding:2px 8px;border-radius:8px;border:1.5px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.3);white-space:nowrap;">📍 ${safeTitle}</div>
          <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #FF6B00;margin-top:-1px;"></div>
        </div>`,
      },
    ];
    if (secondaryPin) {
      const safeSec = escapeMapHtml(secondaryPin.label);
      list.push({
        id: 'secondary-pin',
        lat: secondaryPin.lat,
        lng: secondaryPin.lng,
        title: secondaryPin.label,
        zIndexOffset: 180,
        iconSize: [120, 28],
        iconAnchor: [60, 26],
        badge: {
          text: secondaryPin.label,
          bg: '#16a34a',
          color: '#ffffff',
          border: '#ffffff',
          icon: '🏪',
          variant: 'pill',
        },
        html: `<div style="background:#16a34a;color:#ffffff;font-size:10px;font-weight:800;padding:2px 8px;border-radius:8px;border:1.5px solid #ffffff;box-shadow:0 3px 8px rgba(0,0,0,0.3);white-space:nowrap;">🏪 ${safeSec}</div>`,
      });
    }
    if (userGps) {
      list.push({
        id: 'user-gps-dot',
        lat: userGps.lat,
        lng: userGps.lng,
        title: 'My Live GPS',
        zIndexOffset: 300,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
        badge: {
          text: '',
          bg: '#2563eb',
          color: '#ffffff',
          border: '#ffffff',
          variant: 'gps',
        },
        html: `<span style="display:inline-block;width:14px;height:14px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 0 0 4px rgba(37,99,235,0.28),0 2px 6px rgba(0,0,0,0.3);"></span>`,
      });
    }
    return list;
  }, [lat, lng, title, secondaryPin, userGps, interactivePinSelect, onPinChange]);

  return (
    <div
      className={`rounded-xl overflow-hidden border shadow-sm ${
        darkTheme ? 'border-slate-700 bg-slate-900' : 'border-slate-300 bg-white'
      }`}
    >
      <div className={`w-full ${heightClass} relative isolate z-0`}>
        <GoogleMapCanvas
          apiKey={apiKey}
          quotaExceeded={quotaExceeded}
          language={language}
          region={region}
          center={{ lat, lng }}
          zoom={15}
          mapType={mapType}
          markers={markers}
          panToPoint={{ lat: panTarget.lat, lng: panTarget.lng }}
          panNonce={panTarget.tick}
          targetZoom={15}
          onMapClick={interactivePinSelect && onPinChange ? (coords) => onPinChange(coords) : undefined}
        />

        {showControls && (
          <div className="absolute top-2 left-2 flex items-center gap-1 z-[400]">
            <button
              type="button"
              onClick={() => setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
              className="bg-white/95 hover:bg-white text-slate-900 text-[10px] font-bold px-2 py-1 rounded-lg shadow border border-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px] text-orange">
                {mapType === 'roadmap' ? 'satellite_alt' : 'map'}
              </span>
              <span>{mapType === 'roadmap' ? 'Satellite' : 'Streets'}</span>
            </button>
            <button
              type="button"
              onClick={handleUseGps}
              className="bg-white/95 hover:bg-white text-slate-900 text-[10px] font-bold px-2 py-1 rounded-lg shadow border border-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px] text-blue-600">
                my_location
              </span>
              <span>{gpsBusy ? 'Locating...' : 'My GPS'}</span>
            </button>
          </div>
        )}

        {interactivePinSelect && (
          <div className="absolute bottom-2 left-2 bg-slate-900/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow pointer-events-none z-[400]">
            Tap map to pin exact location
          </div>
        )}
      </div>
      <div
        className={`px-3 py-2 flex items-center justify-between gap-2 text-[11px] ${
          darkTheme
            ? 'bg-slate-950 border-t border-slate-800 text-slate-200'
            : 'bg-slate-50 text-navy border-t border-slate-200'
        }`}
      >
        <span className="font-semibold truncate">{address}</span>
        <a
          href={gmapsLink}
          target="_blank"
          rel="noreferrer"
          className="text-orange font-bold hover:underline shrink-0 flex items-center gap-0.5"
        >
          <span>Open in Google Maps</span>
          <span className="material-symbols-outlined text-xs">open_in_new</span>
        </a>
      </div>
    </div>
  );
};

export interface ServiceMapPinItem {
  id: string;
  label: string;
  subtitle?: string;
  lat: number;
  lng: number;
  isLive?: boolean;
  isOnline?: boolean;
  isEmergency?: boolean;
  badge?: string;
  pinColor?: string;
  pinVariant?: 'pill' | 'pin';
}

export const MultiPinServiceMapCard: React.FC<{
  apiKey?: string;
  quotaExceeded?: boolean;
  title: string;
  pins: ServiceMapPinItem[];
  centerCoords: Coords;
  userGps?: Coords | null;
  language?: string;
  region?: string;
  heightClass?: string;
  darkTheme?: boolean;
  selectedPinId?: string;
  polylines?: LeafletPolylineSpec[];
  fitBoundsPoints?: Coords[] | null;
  directionsUrl?: string;
  directionsLabel?: string;
  onSelectPin?: (pin: ServiceMapPinItem) => void;
  onUserGpsDetected?: (coords: Coords) => void;
}> = ({
  apiKey,
  quotaExceeded,
  title,
  pins,
  centerCoords,
  userGps = null,
  language,
  region,
  heightClass = 'h-52',
  darkTheme = false,
  selectedPinId,
  polylines,
  fitBoundsPoints = null,
  directionsUrl,
  directionsLabel = 'Open in Google Maps',
  onSelectPin,
  onUserGpsDetected,
}) => {
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [localSelectedId, setLocalSelectedId] = useState<string>(
    selectedPinId || pins[0]?.id || ''
  );
  const [liveGps, setLiveGps] = useState<Coords | null>(userGps);
  const [gpsLoading, setGpsLoading] = useState(false);

  useEffect(() => {
    if (selectedPinId) {
      setLocalSelectedId(selectedPinId);
    }
  }, [selectedPinId]);

  useEffect(() => {
    if (userGps) {
      setLiveGps(userGps);
    }
  }, [userGps]);

  const activePin = useMemo(
    () => pins.find((p) => p.id === localSelectedId) || pins[0] || null,
    [pins, localSelectedId]
  );

  const [panState, setPanState] = useState<{ lat: number; lng: number; tick: number }>({
    lat: activePin?.lat ?? centerCoords.lat,
    lng: activePin?.lng ?? centerCoords.lng,
    tick: 0,
  });
  const [fitBoundsNonce, setFitBoundsNonce] = useState(0);

  useEffect(() => {
    const nextLat = activePin?.lat ?? centerCoords.lat;
    const nextLng = activePin?.lng ?? centerCoords.lng;
    setPanState((prev) => ({ lat: nextLat, lng: nextLng, tick: prev.tick + 1 }));
  }, [activePin?.lat, activePin?.lng, centerCoords.lat, centerCoords.lng]);

  useEffect(() => {
    if (fitBoundsPoints && fitBoundsPoints.length >= 2) {
      setFitBoundsNonce((n) => n + 1);
    }
  }, [fitBoundsPoints]);

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setPanState((prev) => ({ ...prev, tick: prev.tick + 1 }));
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setLiveGps(next);
        setPanState((prev) => ({ lat: next.lat, lng: next.lng, tick: prev.tick + 1 }));
        onUserGpsDetected?.(next);
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const gmapsTarget = activePin || centerCoords;
  const gmapsUrl =
    directionsUrl ||
    `https://www.google.com/maps/search/?api=1&query=${gmapsTarget.lat},${gmapsTarget.lng}`;

  const markers = useMemo<LeafletMarkerSpec[]>(() => {
    const list: LeafletMarkerSpec[] = pins.map((pin) => {
      const isSelected = activePin?.id === pin.id;
      const isEmergency = Boolean(pin.isEmergency);
      const dotColor = isEmergency
        ? '#fde047'
        : pin.pinColor
          ? '#ffffff'
          : pin.isOnline !== false
            ? '#34d399'
            : '#fbbf24';
      const bg = isEmergency
        ? '#dc2626'
        : pin.pinColor
          ? pin.pinColor
          : isSelected
            ? '#FF6B35'
            : pin.isOnline !== false
              ? '#0f172a'
              : '#334155';
      const border = isEmergency ? '#ffffff' : isSelected ? '#ffffff' : pin.pinColor ? '#ffffff' : '#34d399';
      const safeLabel = escapeMapHtml(isEmergency ? `SOS: ${pin.label}` : pin.label);
      const variant = isEmergency ? 'pill' : pin.pinVariant || 'pill';
      return {
        id: pin.id,
        lat: pin.lat,
        lng: pin.lng,
        title: isEmergency ? `SOS EMERGENCY: ${pin.label}` : pin.label,
        zIndexOffset: isEmergency ? 450 : isSelected ? 220 : 120,
        iconSize: [140, 30],
        iconAnchor: [70, 15],
        onClick: () => {
          setLocalSelectedId(pin.id);
          onSelectPin?.(pin);
        },
        badge: {
          text: isEmergency ? `SOS: ${pin.label}` : pin.label,
          bg,
          color: '#ffffff',
          border,
          dotColor,
          icon: isEmergency ? '🚨' : undefined,
          pulse: isEmergency,
          variant,
        },
        html: isEmergency
          ? `<div style="background:#dc2626;color:#ffffff;font-size:10px;font-weight:900;padding:4px 9px;border-radius:8px;border:2px solid #ffffff;box-shadow:0 0 0 6px rgba(220,38,38,0.42),0 4px 12px rgba(0,0,0,0.4);display:inline-flex;align-items:center;gap:4px;white-space:nowrap;max-width:160px;overflow:hidden;animation:pulse 1s cubic-bezier(0.4,0,0.6,1) infinite;">
          <span>🚨</span>
          <span style="overflow:hidden;text-overflow:ellipsis;">${safeLabel}</span>
        </div>`
          : `<div style="background:${bg};color:#ffffff;font-size:10px;font-weight:800;padding:3px 8px;border-radius:8px;border:1.5px solid ${border};box-shadow:0 3px 8px rgba(0,0,0,0.3);display:inline-flex;align-items:center;gap:4px;white-space:nowrap;max-width:140px;overflow:hidden;">
          <span style="width:6px;height:6px;border-radius:9999px;background:${dotColor};flex-shrink:0;display:inline-block;"></span>
          <span style="overflow:hidden;text-overflow:ellipsis;">${safeLabel}</span>
        </div>`,
      };
    });

    if (liveGps) {
      list.push({
        id: 'live-user-gps',
        lat: liveGps.lat,
        lng: liveGps.lng,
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

    return list;
  }, [pins, activePin?.id, liveGps, onSelectPin]);

  return (
    <div
      className={`rounded-2xl overflow-hidden border shadow-sm ${
        darkTheme
          ? 'bg-slate-900 border-slate-700 text-white'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div
        className={`px-3 py-2 flex items-center justify-between gap-2 border-b ${
          darkTheme
            ? 'bg-slate-950 border-slate-800'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          <span className="text-xs font-extrabold truncate">{title}</span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
              darkTheme
                ? 'bg-white/10 text-emerald-300'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {pins.length} Live {pins.length === 1 ? 'Pin' : 'Pins'}
          </span>
        </div>
        <a
          href={gmapsUrl}
          target="_blank"
          rel="noreferrer"
          className="text-[10px] font-bold text-[#FF6B35] hover:underline shrink-0 flex items-center gap-0.5"
        >
          <span>{directionsLabel}</span>
          <span className="material-symbols-outlined text-[13px]">open_in_new</span>
        </a>
      </div>

      <div className={`w-full ${heightClass} relative isolate z-0`}>
        <GoogleMapCanvas
          apiKey={apiKey}
          quotaExceeded={quotaExceeded}
          language={language}
          region={region}
          center={{ lat: panState.lat, lng: panState.lng }}
          zoom={pins.length > 1 ? 13 : 14}
          mapType={mapType}
          markers={markers}
          polylines={polylines}
          fitBoundsPoints={fitBoundsPoints}
          fitBoundsNonce={fitBoundsNonce}
          panToPoint={fitBoundsPoints && fitBoundsPoints.length >= 2 ? null : { lat: panState.lat, lng: panState.lng }}
          panNonce={panState.tick}
          targetZoom={pins.length > 1 ? 13 : 14}
        />

        <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1 z-[400]">
          <button
            type="button"
            onClick={() => setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
            className="bg-white/95 hover:bg-white text-slate-900 text-[10px] font-bold px-2 py-1 rounded-lg shadow border border-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[13px] text-[#FF6B35]">
              {mapType === 'roadmap' ? 'satellite_alt' : 'map'}
            </span>
            <span>{mapType === 'roadmap' ? 'Satellite' : 'Streets'}</span>
          </button>
          <button
            type="button"
            onClick={handleCaptureGps}
            className="bg-white/95 hover:bg-white text-slate-900 text-[10px] font-bold px-2 py-1 rounded-lg shadow border border-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[13px] text-blue-600">
              my_location
            </span>
            <span>{gpsLoading ? 'Locating...' : 'My GPS'}</span>
          </button>
        </div>
      </div>

      {pins.length > 0 && (
        <div
          className={`px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t ${
            darkTheme
              ? 'bg-slate-950 border-slate-800'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          {pins.map((pin) => {
            const active = activePin?.id === pin.id;
            return (
              <button
                key={`pill-${pin.id}`}
                type="button"
                onClick={() => {
                  setLocalSelectedId(pin.id);
                  setPanState((prev) => ({
                    lat: pin.lat,
                    lng: pin.lng,
                    tick: prev.tick + 1,
                  }));
                  onSelectPin?.(pin);
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FF6B35] border-[#FF6B35] text-white'
                    : darkTheme
                      ? 'bg-slate-800 border-slate-700 text-slate-200 hover:border-slate-500'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    pin.isOnline !== false ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span>{pin.label}</span>
                {pin.subtitle && (
                  <span className="opacity-75 font-normal">· {pin.subtitle}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
