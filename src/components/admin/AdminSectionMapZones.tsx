import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCitiesForCountry, type CityOption } from '../../data/countryCityAreasData';
import {
  escapeMapHtml,
  LeafletCircleSpec,
  LeafletMarkerSpec,
  LeafletPolygonSpec,
} from '../LeafletMapCanvas';
import { GoogleMapCanvas } from '../GoogleMapCanvas';
import type { ManagedServiceItem } from '../../utils/adminServicesStore';
import {
  EightServiceKey,
  getEffectiveAdminCountryFilter,
  getServiceControlModes,
  matchesAdminCountryFilter,
  setAllServicesControlMode,
  setServiceControlMode,
  type SuperAdminPanelState,
} from '../../utils/adminPanelStore';
import {
  acceptDispatchRequest,
  createDispatchRequest,
  DEFAULT_GLOBAL_RADIUS_KM,
  deleteServiceZone,
  haversineDistanceKm,
  LatLngPoint,
  reassignRiderZone,
  rejectDispatchRequest,
  saveServiceZone,
  ServiceZone,
  toggleServiceZoneEnabled,
  updateAllServiceRadiusKm,
  updateGlobalServiceRadiusKm,
  updateRiderTelemetry,
  updateServiceRadiusKm,
  useZoneControl,
  ZONE_SERVICE_IDS,
  ZoneServiceId,
  ZoneShapeType,
} from '../../utils/zoneControlStore';
import { ActionButton, ConfirmActionModal } from '../ui/ActionButton';

interface AdminSectionMapZonesProps {
  panel: SuperAdminPanelState;
  services: ManagedServiceItem[];
  canManageArea: boolean;
  onNotify: (msg: string) => void;
}

const SERVICE_LABELS: Record<ZoneServiceId, string> = {
  eats: 'EATS',
  mart: 'MART',
  marketplace: 'MARKETPLACE',
  drive: 'SMART DRIVE',
  homeservices: 'HOME SERVICE',
  spa: 'SPA CENTER',
  taxi: 'TAXI SERVICE',
  delivery: 'DELIVERY BOY',
};

const ZONE_COLOR_PRESETS = [
  { label: 'Green', hex: '#22C55E' },
  { label: 'Blue', hex: '#2563EB' },
  { label: 'Orange', hex: '#F97316' },
  { label: 'Teal', hex: '#06B6D4' },
  { label: 'Purple', hex: '#7C3AED' },
  { label: 'Rose', hex: '#EC4899' },
];

export function AdminSectionMapZones({
  panel,
  services,
  canManageArea,
  onNotify,
}: AdminSectionMapZonesProps) {
  const zoneState = useZoneControl();

  const [mapReloadKey, setMapReloadKey] = useState(0);

  const effectiveCountry = getEffectiveAdminCountryFilter(panel);
  const matchedCountryMeta = useMemo(
    () => panel.masterCountries.find((c) => c.code.toUpperCase() === effectiveCountry),
    [panel.masterCountries, effectiveCountry]
  );

  const countryCities: CityOption[] = useMemo(() => {
    if (effectiveCountry === 'ALL') {
      return [
        ...getCitiesForCountry('AE', 'UAE'),
        ...getCitiesForCountry('PK', 'Pakistan'),
        ...getCitiesForCountry('SA', 'Saudi Arabia'),
        ...getCitiesForCountry('IN', 'India'),
      ];
    }
    return getCitiesForCountry(effectiveCountry, matchedCountryMeta?.name || effectiveCountry);
  }, [effectiveCountry, matchedCountryMeta?.name]);

  const initialCity = countryCities[0] || { name: 'Dubai', lat: 25.2048, lng: 55.2708, areas: [] };

  const [mapCenter, setMapCenter] = useState<LatLngPoint>({
    lat: initialCity.lat,
    lng: initialCity.lng,
  });
  const [mapZoom, setMapZoom] = useState(11);
  const [viewportSyncNonce, setViewportSyncNonce] = useState(0);
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [zoneSearch, setZoneSearch] = useState('');

  const handleReloadMap = useCallback(() => {
    setMapReloadKey((k) => k + 1);
    setViewportSyncNonce((n) => n + 1);
    onNotify('Reloading Google Maps Zone View...');
  }, [onNotify]);

  // Zone Creator / Editor State
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState<ZoneShapeType>('circle');
  const [zoneName, setZoneName] = useState('');
  const [zoneCity, setZoneCity] = useState(initialCity.name);
  const [zoneColor, setZoneColor] = useState('#22C55E');
  const [zoneRadiusKm, setZoneRadiusKm] = useState('6');
  const [draftCenter, setDraftCenter] = useState<LatLngPoint>({
    lat: initialCity.lat,
    lng: initialCity.lng,
  });
  const [draftPolygon, setDraftPolygon] = useState<LatLngPoint[]>([]);
  const [zoneServices, setZoneServices] = useState<Record<ZoneServiceId, boolean>>({
    eats: true,
    mart: true,
    marketplace: true,
    drive: true,
    homeservices: true,
    spa: true,
    taxi: true,
    delivery: true,
  });

  // Confirm delete modal
  const [confirmDeleteZone, setConfirmDeleteZone] = useState<ServiceZone | null>(null);

  // Manual Rider Zone Reassignment
  const [selectedRiderId, setSelectedRiderId] = useState<string>(
    Object.keys(zoneState.riderTelemetry)[0] || 'prov-drive-1'
  );
  const [targetZoneId, setTargetZoneId] = useState<string>(
    zoneState.zones[0]?.id || 'zone-dubai-jumeirah'
  );

  // Live Nearest-Rider Dispatch Test
  const [simServiceId, setSimServiceId] = useState<ZoneServiceId>('eats');
  const [simCustomerLat, setSimCustomerLat] = useState(String(initialCity.lat));
  const [simCustomerLng, setSimCustomerLng] = useState(String(initialCity.lng));
  const nowMs = Date.now();

  const prevCountryRef = useRef<string>(effectiveCountry);

  useEffect(() => {
    const firstCity = countryCities[0];
    if (!firstCity) return;
    const countryChanged = prevCountryRef.current !== effectiveCountry;
    const cityValidForCountry = countryCities.some(
      (c) => c.name.toLowerCase() === zoneCity.trim().toLowerCase()
    );
    if (countryChanged || !cityValidForCountry) {
      prevCountryRef.current = effectiveCountry;
      setZoneCity(firstCity.name);
      const nextCenter = { lat: firstCity.lat, lng: firstCity.lng };
      setMapCenter(nextCenter);
      setDraftCenter(nextCenter);
      setMapZoom(11);
      setSimCustomerLat(String(firstCity.lat));
      setSimCustomerLng(String(firstCity.lng));
      setEditingZoneId(null);
      setDraftPolygon([]);
      setViewportSyncNonce((n) => n + 1);
    }
  }, [effectiveCountry, countryCities, zoneCity]);

  const handleSelectCity = (cityName: string) => {
    setZoneCity(cityName);
    const matched = countryCities.find(
      (c) => c.name.toLowerCase() === cityName.trim().toLowerCase()
    );
    if (matched) {
      const nextCenter = { lat: matched.lat, lng: matched.lng };
      setMapCenter(nextCenter);
      setDraftCenter(nextCenter);
      setMapZoom(11);
      setSimCustomerLat(String(matched.lat));
      setSimCustomerLng(String(matched.lng));
      setViewportSyncNonce((n) => n + 1);
    }
  };

  // Timestamp refreshes on mount or manual action rather than background polling

  const ridersList = useMemo(
    () => Object.values(zoneState.riderTelemetry),
    [zoneState.riderTelemetry]
  );

  const zoneById = useMemo(() => {
    const map = new Map<string, ServiceZone>();
    zoneState.zones.forEach((z) => map.set(z.id, z));
    return map;
  }, [zoneState.zones]);

  const cityFilteredZones = useMemo(() => {
    const activeCityLower = zoneCity.trim().toLowerCase();
    return zoneState.zones.filter((z) => {
      if (!matchesAdminCountryFilter(z, effectiveCountry)) return false;
      if (!activeCityLower) return true;
      return z.city.trim().toLowerCase() === activeCityLower;
    });
  }, [zoneState.zones, effectiveCountry, zoneCity]);

  const cityFilteredRiders = useMemo(() => {
    const activeCityLower = zoneCity.trim().toLowerCase();
    return ridersList.filter((r) => {
      const assignedZone = zoneById.get(r.zoneId);
      const matchesCountry = matchesAdminCountryFilter(
        {
          countryCode: r.countryCode || assignedZone?.countryCode || 'AE',
          city: assignedZone?.city,
        },
        effectiveCountry
      );
      if (!matchesCountry) return false;
      if (!activeCityLower) return true;
      if (assignedZone) {
        return assignedZone.city.trim().toLowerCase() === activeCityLower;
      }
      return r.name.toLowerCase().includes(activeCityLower);
    });
  }, [ridersList, zoneById, effectiveCountry, zoneCity]);

  const cityFilteredCustomerPins = useMemo(() => {
    const activeCityLower = zoneCity.trim().toLowerCase();
    return zoneState.customerPins.filter((c) => {
      if (!matchesAdminCountryFilter(c, effectiveCountry)) return false;
      if (!activeCityLower) return true;
      return (c.city || '').toLowerCase().includes(activeCityLower);
    });
  }, [zoneState.customerPins, effectiveCountry, zoneCity]);

  const cityFilteredProviders = useMemo(() => {
    const activeCityLower = zoneCity.trim().toLowerCase();
    return panel.providers.filter((prov) => {
      if (!matchesAdminCountryFilter(prov, effectiveCountry)) return false;
      if (!activeCityLower) return true;
      return (prov.city || '').trim().toLowerCase() === activeCityLower;
    });
  }, [panel.providers, effectiveCountry, zoneCity]);

  useEffect(() => {
    if (cityFilteredZones.length > 0 && !cityFilteredZones.some((z) => z.id === targetZoneId)) {
      setTargetZoneId(cityFilteredZones[0].id);
    }
  }, [cityFilteredZones, targetZoneId]);

  useEffect(() => {
    if (cityFilteredRiders.length > 0 && !cityFilteredRiders.some((r) => r.riderId === selectedRiderId)) {
      setSelectedRiderId(cityFilteredRiders[0].riderId);
    }
  }, [cityFilteredRiders, selectedRiderId]);

  const filteredZones = useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    if (!q) return cityFilteredZones;
    return cityFilteredZones.filter(
      (z) =>
        z.name.toLowerCase().includes(q) ||
        z.city.toLowerCase().includes(q) ||
        z.shape.toLowerCase().includes(q)
    );
  }, [cityFilteredZones, zoneSearch]);

  const selectedCityObj = useMemo(() => {
    return (
      countryCities.find(
        (c) => c.name.toLowerCase() === zoneCity.trim().toLowerCase()
      ) || countryCities[0] || initialCity
    );
  }, [countryCities, zoneCity, initialCity]);

  const selectedCityCenter = useMemo<LatLngPoint>(
    () => ({ lat: selectedCityObj.lat, lng: selectedCityObj.lng }),
    [selectedCityObj.lat, selectedCityObj.lng]
  );

  const handleMapClickCoords = (pt: LatLngPoint) => {
    if (drawMode === 'circle') {
      setDraftCenter(pt);
      onNotify(`Circle Zone center pinned (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}).`);
    } else {
      setDraftPolygon((prev) => [...prev, pt]);
      onNotify(`Added Polygon Point #${draftPolygon.length + 1} (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}).`);
    }
  };

  const handleStartEditZone = (z: ServiceZone) => {
    setEditingZoneId(z.id);
    setDrawMode(z.shape);
    setZoneName(z.name);
    setZoneCity(z.city);
    setZoneColor(z.color);
    setZoneRadiusKm(String(z.radiusKm));
    setDraftCenter(z.center);
    setDraftPolygon(z.polygonPath || []);
    setZoneServices({
      ...z.enabledServices,
      taxi: z.enabledServices?.taxi ?? true,
      delivery: z.enabledServices?.delivery ?? true,
    });
    setMapCenter(z.center);
    setMapZoom(12);
    setViewportSyncNonce((n) => n + 1);
    onNotify(`Editing "${z.name}". Click map to reposition or edit fields and Save.`);
  };

  const handleSaveZone = () => {
    if (!canManageArea) {
      onNotify('Permission required to manage Map & Zones.');
      return false;
    }
    if (!zoneName.trim()) {
      onNotify('Please enter a Zone Name first (e.g. Jumeirah Zone).');
      return false;
    }
    if (drawMode === 'polygon' && draftPolygon.length < 3) {
      onNotify('Click at least 3 points on the Google Map to finish Polygon Zone.');
      return false;
    }
    const radiusNum = Math.max(1, Math.min(100, Number(zoneRadiusKm) || 5));
    const computedCenter =
      drawMode === 'polygon' && draftPolygon.length >= 3
        ? {
            lat:
              draftPolygon.reduce((s, p) => s + p.lat, 0) / draftPolygon.length,
            lng:
              draftPolygon.reduce((s, p) => s + p.lng, 0) / draftPolygon.length,
          }
        : draftCenter;

    const existing = editingZoneId
      ? zoneState.zones.find((z) => z.id === editingZoneId)
      : null;

    const payload: ServiceZone = {
      id: editingZoneId || `zone-${Date.now()}`,
      name: zoneName.trim(),
      city: zoneCity.trim() || countryCities[0]?.name || 'Dubai',
      countryCode: effectiveCountry !== 'ALL' ? effectiveCountry : 'AE',
      shape: drawMode,
      center: computedCenter,
      radiusKm: radiusNum,
      polygonPath: drawMode === 'polygon' ? draftPolygon : [],
      color: zoneColor,
      enabled: existing ? existing.enabled : true,
      enabledServices: { ...zoneServices },
      createdAt: existing?.createdAt || new Date().toISOString().slice(0, 10),
    };

    saveServiceZone(payload);
    setEditingZoneId(null);
    setZoneName('');
    setDraftPolygon([]);
    onNotify(`Zone "${payload.name}" Saved ✅`);
    return true;
  };

  const handleCancelEdit = () => {
    setEditingZoneId(null);
    setZoneName('');
    setDraftPolygon([]);
  };

  const handleSaveAllRadiusSettings = () => {
    const nextMap: Partial<Record<ZoneServiceId, number>> = {};
    ZONE_SERVICE_IDS.forEach((sid) => {
      nextMap[sid] = zoneState.serviceRadiusKm[sid] ?? DEFAULT_GLOBAL_RADIUS_KM;
    });
    const resolvedMax = Math.max(
      zoneState.maxServiceRadiusKm ?? DEFAULT_GLOBAL_RADIUS_KM,
      ...ZONE_SERVICE_IDS.map((sid) => nextMap[sid] ?? DEFAULT_GLOBAL_RADIUS_KM)
    );
    updateAllServiceRadiusKm(nextMap, { maxServiceRadiusKm: resolvedMax });
    onNotify(`All 8 Services KM Radius Settings Saved & Synced Live (${resolvedMax} KM Global Max) ✅`);
  };

  const handleSimulateZoneDispatch = () => {
    const lat = Number(simCustomerLat) || 25.1972;
    const lng = Number(simCustomerLng) || 55.2544;
    const res = createDispatchRequest({
      orderId: `${simServiceId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
      serviceId: simServiceId,
      customerName: 'Live Zone Test Customer',
      customerLat: lat,
      customerLng: lng,
      summary: `${SERVICE_LABELS[simServiceId]} Dispatch Test`,
      amount: 125,
    });
    if (!res.ok) {
      onNotify(res.error || 'Service Not Available In Your Area');
      return false;
    }
    const candCount = res.dispatch?.candidates.length || 0;
    onNotify(
      candCount > 0
        ? `Dispatch #${res.dispatch?.orderId} sent to ${res.dispatch?.candidates[0].name} (${res.dispatch?.candidates[0].distanceKm} KM) · 30s Timer Started`
        : `Zone "${res.dispatch?.zoneName}" verified, no online rider within ${res.dispatch?.radiusLimitKm} KM.`
    );
    return true;
  };

  return (
    <div className="space-y-5">
      {/* 1. OPENSTREETMAP ZONE & LIVE PIN WORKBENCH */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-950">
              Live Map — Zone, Area &amp; KM Radius Control (All 8 Services)
            </h3>
            <p className="text-xs text-slate-600">
              Live Customers (Blue), Online Riders/Drivers (Green), Offline (Grey), On Trip (Red),
              Partners (Orange) &amp; Colored Service Zones
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select City"
              value={zoneCity}
              onChange={(e) => handleSelectCity(e.target.value)}
              className="bg-white border-2 border-slate-300 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900"
            >
              {countryCities.map((c) => (
                <option key={c.name} value={c.name}>
                  City: {c.name}
                </option>
              ))}
            </select>
            <ActionButton
              variant={mapTypeId === 'roadmap' ? 'view' : 'add'}
              size="xs"
              hideEmoji
              onClick={() =>
                setMapTypeId((t) => (t === 'roadmap' ? 'hybrid' : 'roadmap'))
              }
            >
              {mapTypeId === 'roadmap' ? '🛰️ Satellite View' : '🗺️ Street View'}
            </ActionButton>
            <ActionButton
              variant="back"
              size="xs"
              hideEmoji
              flashSuccess={false}
              onClick={handleReloadMap}
            >
              🔄 Reload Map
            </ActionButton>
          </div>
        </div>

        {/* Legend Strip */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-blue-600 inline-block" /> Customer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Rider/Driver Online
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-red-600 inline-block" /> On Trip / Delivery
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-slate-500 inline-block" /> Offline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-orange-500 inline-block" /> Partner / Restaurant / SPA
          </span>
          <span className="ml-auto text-emerald-700">
            {cityFilteredZones.length} Zones ·{' '}
            {cityFilteredRiders.filter((r) => r.status === 'online').length} Online Units
          </span>
        </div>

        {/* Zone Creation / Drawing Bar */}
        <div className="rounded-xl bg-[#F5F7FA] border-2 border-slate-300 p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-sm text-slate-950">
              {editingZoneId ? '✏️ Edit Selected Zone' : '➕ Create New Service Zone (2 Modes)'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                variant={drawMode === 'circle' ? 'save' : 'back'}
                size="xs"
                hideEmoji
                onClick={() => {
                  setDrawMode('circle');
                  onNotify('Circle Zone Mode active — click map center & enter KM.');
                }}
              >
                ⭕ Mode 1: Circle Zone (KM Radius)
              </ActionButton>
              <ActionButton
                variant={drawMode === 'polygon' ? 'save' : 'back'}
                size="xs"
                hideEmoji
                onClick={() => {
                  setDrawMode('polygon');
                  onNotify('Polygon Draw Mode active — click 3+ points on the map.');
                }}
              >
                🔷 Mode 2: Draw Polygon Zone ({draftPolygon.length} pts)
              </ActionButton>
              {drawMode === 'polygon' && draftPolygon.length > 0 && (
                <ActionButton
                  variant="delete"
                  size="xs"
                  onClick={() => setDraftPolygon([])}
                  flashSuccess={false}
                >
                  Clear Points
                </ActionButton>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <input
              type="text"
              value={zoneName}
              onChange={(e) => setZoneName(e.target.value)}
              placeholder="Zone Name (e.g. Jumeirah Zone) *"
              className="lg:col-span-2 bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
            />
            <select
              aria-label="Zone City"
              value={zoneCity}
              onChange={(e) => handleSelectCity(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
            >
              {countryCities.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5">
              <span className="font-bold text-slate-600 shrink-0">KM:</span>
              <input
                type="number"
                min={1}
                max={100}
                value={zoneRadiusKm}
                onChange={(e) => setZoneRadiusKm(e.target.value)}
                className="w-full font-black text-slate-900 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5">
              <span className="font-bold text-slate-600 shrink-0">Color:</span>
              <div className="flex items-center gap-1">
                {ZONE_COLOR_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setZoneColor(c.hex)}
                    title={c.label}
                    style={{ backgroundColor: c.hex }}
                    className={`w-5 h-5 rounded-full cursor-pointer border-2 ${
                      zoneColor === c.hex ? 'border-black scale-110' : 'border-white'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Per-Zone Service Checkboxes */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="font-bold text-slate-700 mr-1">Services in this Zone:</span>
            {ZONE_SERVICE_IDS.map((sid) => {
              const checked = zoneServices[sid] ?? true;
              return (
                <label
                  key={sid}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer font-bold ${
                    checked
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                      : 'bg-white border-slate-300 text-slate-600'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setZoneServices((prev) => ({ ...prev, [sid]: !checked }))
                    }
                    className="accent-emerald-600"
                  />
                  <span>{SERVICE_LABELS[sid]}</span>
                </label>
              );
            })}

            <div className="ml-auto flex items-center gap-2">
              {editingZoneId && (
                <ActionButton variant="back" size="sm" onClick={handleCancelEdit} flashSuccess={false}>
                  Cancel Edit
                </ActionButton>
              )}
              <ActionButton
                variant="save"
                size="sm"
                loadingLabel="Saving..."
                successLabel="Zone Saved!"
                onClick={handleSaveZone}
              >
                {editingZoneId ? 'Save Zone Changes' : 'Save New Zone'}
              </ActionButton>
            </div>
          </div>
        </div>

        {/* Interactive Google Maps Zone Canvas */}
        <div className="relative w-full h-[360px] sm:h-[500px] min-h-[340px] rounded-xl overflow-hidden border-2 border-slate-300 bg-sky-50 shadow-inner">
          <GoogleMapCanvas
            key={mapReloadKey}
            region={effectiveCountry !== 'ALL' ? effectiveCountry : undefined}
            center={selectedCityCenter}
            zoom={mapZoom}
            mapType={mapTypeId}
            panToPoint={mapCenter}
            panNonce={viewportSyncNonce}
            targetZoom={mapZoom}
            onMapClick={handleMapClickCoords}
            circles={[
              ...cityFilteredZones
                .filter((z) => !(z.shape === 'polygon' && z.polygonPath.length >= 3))
                .map(
                  (z): LeafletCircleSpec => ({
                    center: z.center,
                    radiusMeters: Math.max(200, z.radiusKm * 1000),
                    color: z.enabled ? z.color : '#EF4444',
                    opacity: z.enabled ? 0.95 : 0.6,
                    weight: z.enabled ? 2.5 : 2,
                    fillColor: z.enabled ? z.color : '#EF4444',
                    fillOpacity: z.enabled ? 0.22 : 0.1,
                    onClick: () => handleStartEditZone(z),
                  })
                ),
              ...(drawMode === 'circle'
                ? [
                    {
                      center: draftCenter,
                      radiusMeters: Math.max(200, (Number(zoneRadiusKm) || 5) * 1000),
                      color: zoneColor,
                      opacity: 0.95,
                      weight: 3,
                      fillColor: zoneColor,
                      fillOpacity: 0.16,
                    },
                  ]
                : []),
            ]}
            polygons={[
              ...cityFilteredZones
                .filter((z) => z.shape === 'polygon' && z.polygonPath.length >= 3)
                .map(
                  (z): LeafletPolygonSpec => ({
                    path: z.polygonPath,
                    color: z.enabled ? z.color : '#EF4444',
                    opacity: z.enabled ? 0.95 : 0.6,
                    weight: z.enabled ? 2.5 : 2,
                    fillColor: z.enabled ? z.color : '#EF4444',
                    fillOpacity: z.enabled ? 0.22 : 0.1,
                    onClick: () => handleStartEditZone(z),
                  })
                ),
              ...(drawMode === 'polygon' && draftPolygon.length >= 3
                ? [
                    {
                      path: draftPolygon,
                      color: zoneColor,
                      opacity: 0.95,
                      weight: 3,
                      fillColor: zoneColor,
                      fillOpacity: 0.2,
                    },
                  ]
                : []),
            ]}
            polylines={
              drawMode === 'polygon' && draftPolygon.length === 2
                ? [{ path: draftPolygon, color: zoneColor, weight: 3, opacity: 0.95 }]
                : []
            }
            markers={[
              {
                id: 'city-center-pin',
                lat: selectedCityCenter.lat,
                lng: selectedCityCenter.lng,
                title: `City Center: ${selectedCityObj.name}`,
                zIndexOffset: 240,
                iconSize: [130, 26],
                iconAnchor: [65, 13],
                badge: {
                  text: `${selectedCityObj.name} Center`,
                  bg: '#020617',
                  color: '#fcd34d',
                  border: '#ffffff',
                  icon: '📍',
                  variant: 'pill',
                },
                html: `<div style="background:#020617;color:#fcd34d;border:2px solid #ffffff;border-radius:9999px;padding:2px 8px;font-size:10px;font-weight:800;box-shadow:0 4px 10px rgba(0,0,0,0.3);white-space:nowrap;text-align:center;">📍 ${escapeMapHtml(selectedCityObj.name)} Center</div>`,
              },
              ...cityFilteredZones.map(
                (z): LeafletMarkerSpec => ({
                  id: `zpin-${z.id}`,
                  lat: z.center.lat,
                  lng: z.center.lng,
                  title: `Zone: ${z.name} (${z.shape})`,
                  zIndexOffset: 150,
                  iconSize: [130, 24],
                  iconAnchor: [65, 12],
                  onClick: () => handleStartEditZone(z),
                  badge: {
                    text: `${z.name} (${z.shape === 'circle' ? `${z.radiusKm}KM` : 'Poly'})`,
                    bg: 'rgba(255,255,255,0.95)',
                    color: '#0f172a',
                    border: z.color,
                    variant: 'pill',
                  },
                  html: `<div style="background:rgba(255,255,255,0.95);color:#0f172a;border:2px solid ${escapeMapHtml(z.color)};border-radius:8px;padding:1px 7px;font-size:10px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,0.18);white-space:nowrap;text-align:center;">${escapeMapHtml(z.name)} (${z.shape === 'circle' ? `${z.radiusKm}KM` : 'Poly'})</div>`,
                })
              ),
              ...cityFilteredCustomerPins.map(
                (cust): LeafletMarkerSpec => ({
                  id: `cust-${cust.id}`,
                  lat: cust.lat,
                  lng: cust.lng,
                  title: `Customer: ${cust.name} (${cust.city})`,
                  zIndexOffset: 180,
                  iconSize: [90, 22],
                  iconAnchor: [45, 11],
                  badge: {
                    text: cust.name.split(' ')[0],
                    bg: '#2563eb',
                    color: '#ffffff',
                    border: '#ffffff',
                    dotColor: '#ffffff',
                    variant: 'pill',
                  },
                  html: `<div style="background:#2563eb;color:#ffffff;border:2px solid #ffffff;border-radius:9999px;padding:1px 7px;font-size:10px;font-weight:700;display:inline-flex;align-items:center;gap:4px;box-shadow:0 2px 6px rgba(0,0,0,0.25);white-space:nowrap;"><span style="width:6px;height:6px;border-radius:9999px;background:#ffffff;display:inline-block;"></span><span>${escapeMapHtml(cust.name.split(' ')[0])}</span></div>`,
                })
              ),
              ...cityFilteredRiders.map((r): LeafletMarkerSpec => {
                const bg =
                  r.status === 'online'
                    ? '#059669'
                    : r.status === 'busy'
                      ? '#dc2626'
                      : '#475569';
                return {
                  id: `rider-${r.riderId}`,
                  lat: r.lat,
                  lng: r.lng,
                  title: `${r.name} · ${r.status.toUpperCase()}`,
                  zIndexOffset: 200,
                  iconSize: [95, 22],
                  iconAnchor: [48, 11],
                  onClick: () => {
                    setSelectedRiderId(r.riderId);
                    onNotify(
                      `Selected ${r.name} (${r.status.toUpperCase()}). Use Reassign box below to move Zone.`
                    );
                  },
                  badge: {
                    text: r.name.split(' ')[0],
                    bg,
                    color: '#ffffff',
                    border: '#ffffff',
                    icon: '🛵',
                    variant: 'pill',
                  },
                  html: `<div style="background:${bg};color:#ffffff;border:2px solid #ffffff;border-radius:9999px;padding:1px 7px;font-size:10px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.25);white-space:nowrap;">🛵 ${escapeMapHtml(r.name.split(' ')[0])}</div>`,
                };
              }),
              ...cityFilteredProviders.map(
                (prov): LeafletMarkerSpec => ({
                  id: `prov-${prov.id}`,
                  lat: prov.lat,
                  lng: prov.lng,
                  title: `Partner: ${prov.name} (${prov.area})`,
                  zIndexOffset: 170,
                  iconSize: [95, 22],
                  iconAnchor: [48, 11],
                  badge: {
                    text: prov.name.split(' ')[0],
                    bg: '#f97316',
                    color: '#ffffff',
                    border: '#ffffff',
                    icon: '🏪',
                    variant: 'pill',
                  },
                  html: `<div style="background:#f97316;color:#ffffff;border:2px solid #ffffff;border-radius:9999px;padding:1px 7px;font-size:10px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.25);white-space:nowrap;">🏪 ${escapeMapHtml(prov.name.split(' ')[0])}</div>`,
                })
              ),
            ]}
          />
          <div className="absolute bottom-2 left-2 z-[400] bg-white/95 border border-slate-300 rounded-lg px-2.5 py-1 text-[10px] font-bold text-slate-800 shadow-xs pointer-events-none">
            Click anywhere on map to place {drawMode === 'circle' ? 'Circle Center' : 'Polygon Point'}
          </div>
        </div>
      </section>

      {/* 2. PER-SERVICE KM RADIUS SETTINGS (ALL 8 SERVICES WITH AUTO / MANUAL) */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-extrabold text-slate-950">
                Service KM Radius Control — All 8 Services (Live Cloud Setting: {zoneState.maxServiceRadiusKm ?? DEFAULT_GLOBAL_RADIUS_KM} KM)
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-blue-100 border border-blue-300 text-blue-900 text-[11px] font-extrabold">
                Total {ZONE_SERVICE_IDS.length} Services
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Default Global Service Range: {DEFAULT_GLOBAL_RADIUS_KM} KM across all 8 services (synced live via Firestore).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                updateGlobalServiceRadiusKm(100);
                onNotify('Global Service Range reset to 100 KM across all 8 services!');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-900 text-[11px] font-extrabold cursor-pointer"
            >
              Set All 100 KM
            </button>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('kmRangeMode', 'auto');
                onNotify('All 8 Services Kilometer Range Mode set to AUTO.');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Auto
            </button>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('kmRangeMode', 'manual');
                onNotify('All 8 Services Kilometer Range Mode set to MANUAL.');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Manual
            </button>
            <ActionButton variant="save" size="sm" onClick={handleSaveAllRadiusSettings}>
              Save KM Limits
            </ActionButton>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          {ZONE_SERVICE_IDS.map((sid) => {
            const val = zoneState.serviceRadiusKm[sid] ?? DEFAULT_GLOBAL_RADIUS_KM;
            const svcTitle =
              sid === 'taxi'
                ? 'TAXI SERVICE'
                : sid === 'delivery'
                  ? 'DELIVERY BOY'
                  : services.find((s) => s.id === sid)?.title || SERVICE_LABELS[sid];
            const isTaxi = sid === 'taxi';
            const kmMode = getServiceControlModes(panel, sid as EightServiceKey).kmRangeMode;
            return (
              <div
                key={sid}
                className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="font-extrabold text-slate-900 truncate">{svcTitle}</div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                      kmMode === 'auto'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {kmMode}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={val}
                    onChange={(e) => updateServiceRadiusKm(sid, Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 font-black text-blue-700"
                  />
                  <span className="font-bold text-slate-600">KM</span>
                </div>
                {isTaxi && (
                  <div className="flex items-center gap-1">
                    {[25, 50, 100].map((presetKm) => (
                      <button
                        key={presetKm}
                        type="button"
                        onClick={() => updateServiceRadiusKm('taxi', presetKm)}
                        className={`flex-1 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer transition-colors ${
                          val === presetKm
                            ? 'bg-blue-600 text-white border-blue-700'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {presetKm}
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setServiceControlMode(sid as EightServiceKey, 'kmRangeMode', 'auto');
                      onNotify(`${svcTitle} KM Range Mode: AUTO`);
                    }}
                    className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                      kmMode === 'auto'
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceControlMode(sid as EightServiceKey, 'kmRangeMode', 'manual');
                      onNotify(`${svcTitle} KM Range Mode: MANUAL`);
                    }}
                    className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                      kmMode === 'manual'
                        ? 'bg-amber-500 border-amber-600 text-slate-950'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50'
                    }`}
                  >
                    Manual
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. ZONES MANAGEMENT TABLE (SUPPORTS 10-100+ ZONES) */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-slate-950">
              All Configured Service Zones ({filteredZones.length})
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-extrabold">
              Total {ZONE_SERVICE_IDS.length} Services
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={zoneSearch}
              onChange={(e) => setZoneSearch(e.target.value)}
              placeholder="Search Zone or City..."
              className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-900"
            />
            <ActionButton
              variant="search"
              size="xs"
              onClick={() => onNotify(`Found ${filteredZones.length} matching zones.`)}
              flashSuccess={false}
            >
              Search
            </ActionButton>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b-2 border-slate-200 text-slate-700 bg-slate-50">
                <th className="py-2.5 px-3 font-extrabold">Zone Name</th>
                <th className="py-2.5 px-3 font-extrabold">City</th>
                <th className="py-2.5 px-3 font-extrabold">KM Radius</th>
                <th className="py-2.5 px-3 font-extrabold">Services ({ZONE_SERVICE_IDS.length})</th>
                <th className="py-2.5 px-3 font-extrabold text-center">Total Rider</th>
                <th className="py-2.5 px-3 font-extrabold text-center">Total Order</th>
                <th className="py-2.5 px-3 font-extrabold">Status (ON/OFF)</th>
                <th className="py-2.5 px-3 font-extrabold text-right">Edit / Delete</th>
              </tr>
            </thead>
            <tbody>
              {filteredZones.map((z) => {
                const zoneRiders = ridersList.filter((r) => r.zoneId === z.id);
                const zoneOrders = zoneState.dispatches.filter((d) => d.zoneId === z.id).length;
                return (
                  <tr key={z.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-extrabold text-slate-950">
                      <span
                        className="inline-block w-3 h-3 rounded-full mr-2 align-middle"
                        style={{ backgroundColor: z.color }}
                      />
                      {z.name}
                      <span className="ml-1.5 text-[10px] font-bold uppercase text-slate-500">
                        ({z.shape})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">{z.city}</td>
                    <td className="py-2.5 px-3 font-black text-blue-700 tabular-nums">
                      {z.radiusKm} KM
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1 max-w-[340px]">
                        {ZONE_SERVICE_IDS.map((sid) => {
                          const svcOn = z.enabledServices?.[sid] ?? true;
                          return (
                            <button
                              key={`${z.id}-${sid}`}
                              type="button"
                              disabled={!canManageArea}
                              onClick={() => {
                                saveServiceZone({
                                  ...z,
                                  enabledServices: {
                                    ...z.enabledServices,
                                    [sid]: !svcOn,
                                    ...(sid !== 'taxi' ? { taxi: z.enabledServices?.taxi ?? true } : {}),
                                  },
                                });
                                onNotify(
                                  `${SERVICE_LABELS[sid]} in ${z.name}: ${!svcOn ? 'ON' : 'OFF'}`
                                );
                              }}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border cursor-pointer disabled:opacity-50 ${
                                svcOn
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                  : 'bg-rose-50 border-rose-300 text-rose-700'
                              }`}
                            >
                              {SERVICE_LABELS[sid]}: {svcOn ? 'ON' : 'OFF'}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                      {zoneRiders.length}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                      {zoneOrders}
                    </td>
                    <td className="py-2.5 px-3">
                      <ActionButton
                        variant={z.enabled ? 'approve' : 'reject'}
                        size="xs"
                        onClick={() => {
                          toggleServiceZoneEnabled(z.id);
                          onNotify(
                            z.enabled
                              ? `${z.name} turned OFF — "Service Not Available In Your Area"`
                              : `${z.name} turned ON ✅`
                          );
                        }}
                      >
                        {z.enabled ? 'Zone ON' : 'Zone OFF'}
                      </ActionButton>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <ActionButton
                          variant="edit"
                          size="xs"
                          onClick={() => handleStartEditZone(z)}
                          flashSuccess={false}
                        >
                          Edit
                        </ActionButton>
                        <ActionButton
                          variant="delete"
                          size="xs"
                          onClick={() => setConfirmDeleteZone(z)}
                          flashSuccess={false}
                        >
                          Delete
                        </ActionButton>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. MANUAL RIDER / DRIVER ZONE MOVE + 30s NEAREST RIDER DISPATCH MONITOR */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Manual Move Rider to Different Zone */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
          <h3 className="text-sm font-extrabold text-slate-950">
            Manual Rider / Driver Zone Assignment
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={selectedRiderId}
              onChange={(e) => setSelectedRiderId(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold text-slate-900"
            >
              {cityFilteredRiders.length === 0 ? (
                <option value="">No units in {zoneCity}</option>
              ) : (
                cityFilteredRiders.map((r) => (
                  <option key={r.riderId} value={r.riderId}>
                    {r.name} ({r.serviceId.toUpperCase()} · {r.status.toUpperCase()})
                  </option>
                ))
              )}
            </select>
            <select
              value={targetZoneId}
              onChange={(e) => setTargetZoneId(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 font-bold text-slate-900"
            >
              {cityFilteredZones.length === 0 ? (
                <option value="">No zones in {zoneCity}</option>
              ) : (
                cityFilteredZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    Move to: {z.name} ({z.city})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              variant="save"
              size="sm"
              disabled={cityFilteredRiders.length === 0 || cityFilteredZones.length === 0}
              onClick={() => {
                reassignRiderZone(selectedRiderId, targetZoneId);
                const r = zoneState.riderTelemetry[selectedRiderId];
                const z = zoneState.zones.find((x) => x.id === targetZoneId);
                onNotify(`Moved ${r?.name || 'Rider'} to ${z?.name || 'New Zone'} ✅`);
              }}
            >
              Move Rider to Zone
            </ActionButton>
            <ActionButton
              variant="approve"
              size="sm"
              disabled={cityFilteredRiders.length === 0}
              onClick={() => {
                const current = zoneState.riderTelemetry[selectedRiderId];
                if (!current) return false;
                updateRiderTelemetry({
                  riderId: current.riderId,
                  status: current.status === 'online' ? 'offline' : 'online',
                });
                onNotify(
                  `${current.name} marked ${current.status === 'online' ? 'OFFLINE' : 'ONLINE'}.`
                );
                return true;
              }}
            >
              Toggle Rider Online/Offline
            </ActionButton>
          </div>

          <div className="space-y-1.5 max-h-44 overflow-y-auto pt-1">
            {cityFilteredRiders.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-3 py-3 text-center text-slate-500">
                No rider/driver units in {zoneCity}.
              </div>
            ) : (
              cityFilteredRiders.map((r) => {
                const assignedZone = zoneState.zones.find((z) => z.id === r.zoneId);
                const distFromCenter = assignedZone
                  ? haversineDistanceKm(assignedZone.center, { lat: r.lat, lng: r.lng })
                  : 0;
                return (
                  <div
                    key={r.riderId}
                    className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-extrabold text-slate-950">{r.name}</div>
                      <div className="text-[11px] text-slate-600">
                        Zone: <strong>{assignedZone?.name || r.zoneId}</strong> · {distFromCenter} KM from center
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold uppercase ${
                        r.status === 'online'
                          ? 'bg-emerald-100 text-emerald-800'
                          : r.status === 'busy'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 30-Second Nearest Rider Dispatch Cascade Monitor */}
        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-950">
              Live Nearest Rider Auto-Dispatch (30s Timer)
            </h3>
            <ActionButton
              variant="add"
              size="xs"
              onClick={handleSimulateZoneDispatch}
            >
              Test Zone Dispatch
            </ActionButton>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={simServiceId}
              onChange={(e) => setSimServiceId(e.target.value as ZoneServiceId)}
              className="bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 font-bold text-slate-900"
            >
              {ZONE_SERVICE_IDS.map((sid) => (
                <option key={sid} value={sid}>
                  {SERVICE_LABELS[sid]} ({zoneState.serviceRadiusKm[sid]} KM)
                </option>
              ))}
            </select>
            <input
              type="text"
              value={simCustomerLat}
              onChange={(e) => setSimCustomerLat(e.target.value)}
              placeholder="Customer Lat"
              className="bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 font-mono text-slate-900"
            />
            <input
              type="text"
              value={simCustomerLng}
              onChange={(e) => setSimCustomerLng(e.target.value)}
              placeholder="Customer Lng"
              className="bg-slate-50 border border-slate-300 rounded-xl px-2 py-1.5 font-mono text-slate-900"
            />
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto">
            {zoneState.dispatches.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-slate-500">
                Click "Test Zone Dispatch" or place a customer order to watch nearest-KM 30s rider matching.
              </div>
            ) : (
              zoneState.dispatches.map((d) => {
                const currentCandidate = d.candidates[d.currentIndex];
                const secsLeft =
                  d.status === 'searching'
                    ? Math.max(0, Math.ceil((d.expiresAtMs - nowMs) / 1000))
                    : 0;
                return (
                  <div
                    key={d.id}
                    className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-950">
                        #{d.orderId} · {SERVICE_LABELS[d.serviceId]} · {d.zoneName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                          d.status === 'accepted'
                            ? 'bg-emerald-100 text-emerald-800'
                            : d.status === 'searching'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {d.status === 'searching' ? `⏱️ ${secsLeft}s Left` : d.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700">
                      Radius Limit: <strong>{d.radiusLimitKm} KM</strong> · Candidates:{' '}
                      {d.candidates.length}
                      {currentCandidate && d.status === 'searching' && (
                        <>
                          {' '}
                          · Offering #{d.currentIndex + 1}: <strong>{currentCandidate.name}</strong> (
                          {currentCandidate.distanceKm} KM)
                        </>
                      )}
                      {d.acceptedByRiderName && (
                        <>
                          {' '}
                          · Accepted by <strong>{d.acceptedByRiderName}</strong>
                        </>
                      )}
                    </div>
                    {d.status === 'searching' && currentCandidate && (
                      <div className="flex items-center gap-2 pt-1">
                        <ActionButton
                          variant="approve"
                          size="xs"
                          onClick={() => {
                            acceptDispatchRequest(d.id, currentCandidate.riderId);
                            onNotify(`${currentCandidate.name} accepted #${d.orderId} ✅`);
                          }}
                        >
                          Simulate Accept
                        </ActionButton>
                        <ActionButton
                          variant="reject"
                          size="xs"
                          onClick={() => {
                            rejectDispatchRequest(d.id);
                            onNotify(`Escalated #${d.orderId} to next nearest rider.`);
                          }}
                          flashSuccess={false}
                        >
                          Skip / Next Nearest
                        </ActionButton>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteZone)}
        title="Delete Service Zone?"
        message={`Are you sure you want to delete "${confirmDeleteZone?.name}" (${confirmDeleteZone?.city})?`}
        confirmVariant="delete"
        confirmLabel="Yes, Delete Zone"
        onCancel={() => setConfirmDeleteZone(null)}
        onConfirm={() => {
          if (confirmDeleteZone) {
            deleteServiceZone(confirmDeleteZone.id);
            onNotify(`Deleted zone "${confirmDeleteZone.name}" ✅`);
            setConfirmDeleteZone(null);
          }
        }}
      />
    </div>
  );
}
