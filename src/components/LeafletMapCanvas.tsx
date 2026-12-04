import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export function escapeMapHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface LeafletLatLng {
  lat: number;
  lng: number;
}

export interface MapMarkerBadge {
  text: string;
  bg?: string;
  color?: string;
  border?: string;
  dotColor?: string;
  variant?: 'pin' | 'pill' | 'gps';
  icon?: string;
  pulse?: boolean;
}

export interface LeafletMarkerSpec {
  id: string;
  lat: number;
  lng: number;
  html: string;
  badge?: MapMarkerBadge;
  title?: string;
  draggable?: boolean;
  zIndexOffset?: number;
  iconSize?: [number, number];
  iconAnchor?: [number, number];
  onDragEnd?: (coords: LeafletLatLng) => void;
  onClick?: () => void;
}

export interface LeafletPolylineSpec {
  path: LeafletLatLng[];
  color: string;
  weight?: number;
  opacity?: number;
  dashArray?: string;
}

export interface LeafletCircleSpec {
  center: LeafletLatLng;
  radiusMeters: number;
  color: string;
  opacity?: number;
  weight?: number;
  fillColor?: string;
  fillOpacity?: number;
  onClick?: () => void;
}

export interface LeafletPolygonSpec {
  path: LeafletLatLng[];
  color: string;
  opacity?: number;
  weight?: number;
  fillColor?: string;
  fillOpacity?: number;
  onClick?: () => void;
}

export interface LeafletMapCanvasProps {
  center: LeafletLatLng;
  zoom?: number;
  mapType?: 'roadmap' | 'hybrid';
  className?: string;
  markers?: LeafletMarkerSpec[];
  polylines?: LeafletPolylineSpec[];
  circles?: LeafletCircleSpec[];
  polygons?: LeafletPolygonSpec[];
  fitBoundsPoints?: LeafletLatLng[] | null;
  fitBoundsNonce?: number;
  panToPoint?: LeafletLatLng | null;
  panNonce?: number;
  zoomNonce?: number;
  targetZoom?: number;
  onMapClick?: (coords: LeafletLatLng) => void;
}

export const LeafletMapCanvas: React.FC<LeafletMapCanvasProps> = ({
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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const streetTileRef = useRef<L.TileLayer | null>(null);
  const satTileRef = useRef<L.TileLayer | null>(null);
  const shapeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  // Initialize Leaflet Map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
      attributionControl: false,
      dragging: true,
      touchZoom: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      boxZoom: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true,
    });
    const satLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        crossOrigin: true,
      }
    );

    if (mapType === 'hybrid') {
      satLayer.addTo(map);
    } else {
      streetLayer.addTo(map);
    }

    const shapeGroup = L.layerGroup().addTo(map);
    const markerGroup = L.layerGroup().addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current({
          lat: Number(ev.latlng.lat.toFixed(5)),
          lng: Number(ev.latlng.lng.toFixed(5)),
        });
      }
    });

    mapRef.current = map;
    streetTileRef.current = streetLayer;
    satTileRef.current = satLayer;
    shapeLayerRef.current = shapeGroup;
    markerLayerRef.current = markerGroup;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(el);

    const t1 = window.setTimeout(() => map.invalidateSize({ animate: false }), 100);
    const t2 = window.setTimeout(() => map.invalidateSize({ animate: false }), 350);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      streetTileRef.current = null;
      satTileRef.current = null;
      shapeLayerRef.current = null;
      markerLayerRef.current = null;
    };
  }, []);

  // Switch between OpenStreetMap Streets & Esri Satellite
  useEffect(() => {
    const map = mapRef.current;
    const street = streetTileRef.current;
    const sat = satTileRef.current;
    if (!map || !street || !sat) return;
    if (mapType === 'hybrid') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }, [mapType]);

  // Cursor styling when tap-to-pin is active
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.style.cursor = onMapClick ? 'crosshair' : 'grab';
  }, [Boolean(onMapClick)]);

  // Update polylines, circles, polygons
  useEffect(() => {
    const group = shapeLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const c of circles) {
      if (!Number.isFinite(c.center.lat) || !Number.isFinite(c.center.lng)) continue;
      const circle = L.circle([c.center.lat, c.center.lng], {
        radius: Math.max(20, c.radiusMeters),
        color: c.color,
        opacity: c.opacity ?? 0.9,
        weight: c.weight ?? 2,
        fillColor: c.fillColor ?? c.color,
        fillOpacity: c.fillOpacity ?? 0.18,
        interactive: Boolean(c.onClick),
      });
      if (c.onClick) {
        const cb = c.onClick;
        circle.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          cb();
        });
      }
      circle.addTo(group);
    }

    for (const poly of polygons) {
      if (poly.path.length < 3) continue;
      const polygon = L.polygon(
        poly.path.map((pt) => [pt.lat, pt.lng] as [number, number]),
        {
          color: poly.color,
          opacity: poly.opacity ?? 0.95,
          weight: poly.weight ?? 2.5,
          fillColor: poly.fillColor ?? poly.color,
          fillOpacity: poly.fillOpacity ?? 0.2,
          interactive: Boolean(poly.onClick),
        }
      );
      if (poly.onClick) {
        const cb = poly.onClick;
        polygon.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          cb();
        });
      }
      polygon.addTo(group);
    }

    for (const line of polylines) {
      if (line.path.length < 2) continue;
      L.polyline(
        line.path.map((pt) => [pt.lat, pt.lng] as [number, number]),
        {
          color: line.color,
          weight: line.weight ?? 4,
          opacity: line.opacity ?? 0.9,
          dashArray: line.dashArray,
        }
      ).addTo(group);
    }
  }, [polylines, circles, polygons]);

  // Update markers cleanly
  useEffect(() => {
    const group = markerLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const m of markers) {
      if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) continue;
      const icon = L.divIcon({
        className: 'sc-leaflet-div-icon',
        html: m.html,
        iconSize: m.iconSize,
        iconAnchor: m.iconAnchor,
      });
      const marker = L.marker([m.lat, m.lng], {
        icon,
        title: m.title,
        draggable: Boolean(m.draggable),
        zIndexOffset: m.zIndexOffset ?? 0,
      });
      if (m.onClick) {
        const clickCb = m.onClick;
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          clickCb();
        });
      }
      if (m.draggable && m.onDragEnd) {
        const dragCb = m.onDragEnd;
        marker.on('dragend', () => {
          const ll = marker.getLatLng();
          dragCb({
            lat: Number(ll.lat.toFixed(5)),
            lng: Number(ll.lng.toFixed(5)),
          });
        });
      }
      marker.addTo(group);
    }
  }, [markers]);

  // Fit bounds when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitBoundsPoints || fitBoundsPoints.length === 0) return;
    const valid = fitBoundsPoints.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (valid.length === 0) return;
    if (valid.length === 1) {
      map.setView([valid[0].lat, valid[0].lng], Math.max(map.getZoom(), 15), { animate: true });
      return;
    }
    const bounds = L.latLngBounds(valid.map((p) => [p.lat, p.lng] as [number, number]));
    if (!bounds.isValid()) return;
    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();
    if (Math.abs(sw.lat - ne.lat) < 0.0015 && Math.abs(sw.lng - ne.lng) < 0.0015) {
      map.setView([sw.lat, sw.lng], 15, { animate: true });
    } else {
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 16, animate: true });
    }
  }, [fitBoundsPoints, fitBoundsNonce]);

  // Pan to specific point when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !panToPoint || !Number.isFinite(panToPoint.lat) || !Number.isFinite(panToPoint.lng)) return;
    const nextZoom = targetZoom ?? Math.max(map.getZoom(), 14);
    map.setView([panToPoint.lat, panToPoint.lng], nextZoom, { animate: true });
  }, [panToPoint?.lat, panToPoint?.lng, panNonce, zoomNonce, targetZoom]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ width: '100%', height: '100%', minHeight: '140px' }}
    />
  );
};
