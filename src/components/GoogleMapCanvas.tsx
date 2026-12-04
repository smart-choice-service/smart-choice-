import React, { useEffect, useRef } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Circle,
  Map as GoogleMap,
  Polygon,
  Polyline,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  LeafletLatLng,
  LeafletMapCanvas,
  LeafletMapCanvasProps,
  LeafletMarkerSpec,
  MapMarkerBadge,
} from './LeafletMapCanvas';
import { notifyGmpQuotaExceeded, useGoogleMapsClientConfig } from '../utils/mapsConfig';

export interface GoogleMapCanvasProps extends LeafletMapCanvasProps {
  apiKey?: string;
  quotaExceeded?: boolean;
  language?: string;
  region?: string;
}

const MarkerBadgeContent: React.FC<{ marker: LeafletMarkerSpec }> = ({ marker }) => {
  const badge: MapMarkerBadge = marker.badge || {
    text: marker.title || 'Pin',
    bg: '#0f172a',
    color: '#ffffff',
    border: '#ffffff',
    variant: 'pill',
  };

  if (badge.variant === 'gps') {
    return (
      <div className="flex flex-col items-center pointer-events-none select-none">
        {badge.text ? (
          <span
            style={{
              backgroundColor: badge.bg || '#2563eb',
              color: badge.color || '#ffffff',
              borderColor: badge.border || '#ffffff',
            }}
            className="text-[9px] font-extrabold px-1.5 py-0.5 rounded border shadow-md mb-0.5 whitespace-nowrap"
          >
            {badge.text}
          </span>
        ) : null}
        <span
          style={{
            backgroundColor: badge.bg || '#2563eb',
            borderColor: badge.border || '#ffffff',
            boxShadow: '0 0 0 4px rgba(37,99,235,0.28), 0 2px 6px rgba(0,0,0,0.3)',
          }}
          className="inline-block w-3.5 h-3.5 rounded-full border-[2.5px]"
        />
      </div>
    );
  }

  if (badge.variant === 'pin') {
    const bg = badge.bg || '#FF6B00';
    return (
      <div className="flex flex-col items-center select-none">
        <div
          style={{
            backgroundColor: bg,
            color: badge.color || '#ffffff',
            borderColor: badge.border || '#ffffff',
          }}
          className="text-[10px] font-extrabold px-2 py-0.5 rounded-full border-2 shadow-md whitespace-nowrap flex items-center gap-1"
        >
          {badge.dotColor ? (
            <span
              style={{ backgroundColor: badge.dotColor }}
              className="w-1.5 h-1.5 rounded-full inline-block shrink-0"
            />
          ) : null}
          {badge.icon ? <span>{badge.icon}</span> : null}
          <span>{badge.text}</span>
        </div>
        <div
          style={{ borderTopColor: bg }}
          className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[7px] border-l-transparent border-r-transparent -mt-px"
        />
      </div>
    );
  }

  if (badge.pulse) {
    return (
      <div className="relative inline-flex items-center select-none">
        <span className="absolute -inset-1.5 rounded-xl bg-red-600/50 animate-ping pointer-events-none" />
        <div
          style={{
            backgroundColor: badge.bg || '#dc2626',
            color: badge.color || '#ffffff',
            borderColor: badge.border || '#ffffff',
          }}
          className="relative text-[10px] font-black px-2.5 py-1 rounded-lg border-2 shadow-lg whitespace-nowrap inline-flex items-center gap-1 max-w-[165px] truncate animate-pulse"
        >
          <span className="w-2 h-2 rounded-full bg-yellow-300 inline-block shrink-0" />
          {badge.icon ? <span>{badge.icon}</span> : null}
          <span className="truncate">{badge.text}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        backgroundColor: badge.bg || '#0f172a',
        color: badge.color || '#ffffff',
        borderColor: badge.border || '#ffffff',
      }}
      className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg border-[1.5px] shadow-md whitespace-nowrap inline-flex items-center gap-1 max-w-[150px] truncate select-none"
    >
      {badge.dotColor ? (
        <span
          style={{ backgroundColor: badge.dotColor }}
          className="w-1.5 h-1.5 rounded-full inline-block shrink-0"
        />
      ) : null}
      {badge.icon ? <span>{badge.icon}</span> : null}
      <span className="truncate">{badge.text}</span>
    </div>
  );
};

interface GoogleMapControllerProps {
  fitBoundsPoints?: LeafletLatLng[] | null;
  fitBoundsNonce?: number;
  panToPoint?: LeafletLatLng | null;
  panNonce?: number;
  zoomNonce?: number;
  targetZoom?: number;
}

const GoogleMapController: React.FC<GoogleMapControllerProps> = ({
  fitBoundsPoints,
  fitBoundsNonce = 0,
  panToPoint,
  panNonce = 0,
  zoomNonce = 0,
  targetZoom,
}) => {
  const map = useMap();
  const status = useApiLoadingStatus();
  const lastPanKeyRef = useRef<string>('');

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      notifyGmpQuotaExceeded();
    }
  }, [status]);

  useEffect(() => {
    if (!map || !fitBoundsPoints || fitBoundsPoints.length === 0) return;
    const valid = fitBoundsPoints.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length === 0) return;
    if (valid.length === 1) {
      map.panTo(valid[0]);
      const currentZoom = map.getZoom() ?? 14;
      if (currentZoom < 15) map.setZoom(15);
      return;
    }
    let south = valid[0].lat;
    let north = valid[0].lat;
    let west = valid[0].lng;
    let east = valid[0].lng;
    for (const pt of valid) {
      if (pt.lat < south) south = pt.lat;
      if (pt.lat > north) north = pt.lat;
      if (pt.lng < west) west = pt.lng;
      if (pt.lng > east) east = pt.lng;
    }
    if (Math.abs(north - south) < 0.0015 && Math.abs(east - west) < 0.0015) {
      map.panTo({ lat: (north + south) / 2, lng: (east + west) / 2 });
      map.setZoom(15);
    } else {
      map.fitBounds({ north, south, east, west }, { top: 46, right: 46, bottom: 46, left: 46 });
    }
  }, [map, fitBoundsPoints, fitBoundsNonce]);

  useEffect(() => {
    if (!map || !panToPoint || !Number.isFinite(panToPoint.lat) || !Number.isFinite(panToPoint.lng)) {
      return;
    }
    const key = `${panToPoint.lat.toFixed(5)}:${panToPoint.lng.toFixed(5)}:${panNonce}:${zoomNonce}:${targetZoom ?? ''}`;
    if (lastPanKeyRef.current === key) return;
    lastPanKeyRef.current = key;
    map.panTo(panToPoint);
    if (typeof targetZoom === 'number') {
      map.setZoom(targetZoom);
    }
  }, [map, panToPoint?.lat, panToPoint?.lng, panNonce, zoomNonce, targetZoom]);

  return null;
};

export const GoogleMapCanvas: React.FC<GoogleMapCanvasProps> = ({
  apiKey: propApiKey,
  quotaExceeded: propQuotaExceeded,
  language = 'en',
  region,
  center,
  zoom = 14,
  mapType = 'roadmap',
  className = 'w-full h-full',
  markers = [],
  polylines = [],
  circles = [],
  polygons = [],
  fitBoundsPoints = null,
  fitBoundsNonce = 0,
  panToPoint = null,
  panNonce = 0,
  zoomNonce = 0,
  targetZoom,
  onMapClick,
}) => {
  const clientConfig = useGoogleMapsClientConfig();
  const effectiveApiKey = propApiKey ?? clientConfig.apiKey;
  const effectiveQuotaExceeded = propQuotaExceeded ?? clientConfig.quotaExceeded;

  // Loading placeholder while resolving /api/config/maps on initial mount
  if (!effectiveApiKey) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-slate-100 text-slate-500 text-xs font-semibold`}
        style={{ width: '100%', height: '100%', minHeight: '140px' }}
      >
        Loading Google Map...
      </div>
    );
  }

  // Graceful fallback to OpenStreetMap if no key or quota exceeded
  if (effectiveApiKey === 'osm-free' || effectiveQuotaExceeded) {
    return (
      <LeafletMapCanvas
        center={center}
        zoom={zoom}
        mapType={mapType}
        className={className}
        markers={markers}
        polylines={polylines}
        circles={circles}
        polygons={polygons}
        fitBoundsPoints={fitBoundsPoints}
        fitBoundsNonce={fitBoundsNonce}
        panToPoint={panToPoint}
        panNonce={panNonce}
        zoomNonce={zoomNonce}
        targetZoom={targetZoom}
        onMapClick={onMapClick}
      />
    );
  }

  const safeLanguage = language && /^[a-z]{2}/i.test(language) ? language.slice(0, 2).toLowerCase() : 'en';
  const safeRegion = region && /^[a-z]{2}$/i.test(region) ? region.toUpperCase() : undefined;

  return (
    <div
      className={className}
      style={{ width: '100%', height: '100%', minHeight: '140px', position: 'relative' }}
    >
      <APIProvider
        apiKey={effectiveApiKey}
        libraries={['marker']}
        language={safeLanguage}
        region={safeRegion}
        onError={() => notifyGmpQuotaExceeded()}
      >
        <GoogleMap
          style={{ width: '100%', height: '100%' }}
          defaultCenter={center}
          defaultZoom={zoom}
          mapId="DEMO_MAP_ID"
          mapTypeId={mapType === 'hybrid' ? 'hybrid' : 'roadmap'}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          zoomControl={true}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          onClick={(ev) => {
            if (!onMapClick || !ev.detail.latLng) return;
            onMapClick({
              lat: Number(ev.detail.latLng.lat.toFixed(5)),
              lng: Number(ev.detail.latLng.lng.toFixed(5)),
            });
          }}
        >
          <GoogleMapController
            fitBoundsPoints={fitBoundsPoints}
            fitBoundsNonce={fitBoundsNonce}
            panToPoint={panToPoint}
            panNonce={panNonce}
            zoomNonce={zoomNonce}
            targetZoom={targetZoom}
          />

          {circles.map((c, idx) =>
            Number.isFinite(c.center.lat) && Number.isFinite(c.center.lng) ? (
              <Circle
                key={`circle-${idx}-${c.center.lat}-${c.center.lng}`}
                center={c.center}
                radius={Math.max(20, c.radiusMeters)}
                strokeColor={c.color}
                strokeOpacity={c.opacity ?? 0.9}
                strokeWeight={c.weight ?? 2}
                fillColor={c.fillColor ?? c.color}
                fillOpacity={c.fillOpacity ?? 0.18}
                clickable={Boolean(c.onClick)}
                onClick={c.onClick ? () => c.onClick?.() : undefined}
              />
            ) : null
          )}

          {polygons.map((poly, idx) =>
            poly.path.length >= 3 ? (
              <Polygon
                key={`polygon-${idx}-${poly.path.length}`}
                paths={poly.path}
                strokeColor={poly.color}
                strokeOpacity={poly.opacity ?? 0.95}
                strokeWeight={poly.weight ?? 2.5}
                fillColor={poly.fillColor ?? poly.color}
                fillOpacity={poly.fillOpacity ?? 0.2}
                clickable={Boolean(poly.onClick)}
                onClick={poly.onClick ? () => poly.onClick?.() : undefined}
              />
            ) : null
          )}

          {polylines.map((line, idx) =>
            line.path.length >= 2 ? (
              <Polyline
                key={`polyline-${idx}-${line.path.length}`}
                path={line.path}
                strokeColor={line.color}
                strokeWeight={line.weight ?? 4}
                strokeOpacity={line.opacity ?? 0.9}
              />
            ) : null
          )}

          {markers.map((m) =>
            Number.isFinite(m.lat) && Number.isFinite(m.lng) ? (
              <AdvancedMarker
                key={m.id}
                position={{ lat: m.lat, lng: m.lng }}
                title={m.title}
                draggable={Boolean(m.draggable)}
                zIndex={m.zIndexOffset ?? 0}
                clickable={Boolean(m.onClick)}
                onClick={m.onClick ? () => m.onClick?.() : undefined}
                onDragEnd={
                  m.draggable && m.onDragEnd
                    ? (ev) => {
                        const lat = ev.latLng?.lat();
                        const lng = ev.latLng?.lng();
                        if (typeof lat === 'number' && typeof lng === 'number') {
                          m.onDragEnd?.({
                            lat: Number(lat.toFixed(5)),
                            lng: Number(lng.toFixed(5)),
                          });
                        }
                      }
                    : undefined
                }
              >
                <MarkerBadgeContent marker={m} />
              </AdvancedMarker>
            ) : null
          )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
};
