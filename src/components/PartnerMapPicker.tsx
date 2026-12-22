import { useMemo, useState } from 'react';
import { CountryItem } from '../data/countriesData';
import {
  getAreasForCity,
  getCitiesForCountry,
  getDefaultCoordsForCountry,
} from '../data/countryCityAreasData';
import { getCitiesForDistrict } from '../data/countryDistrictCityData';
import { escapeMapHtml, LeafletMarkerSpec } from './LeafletMapCanvas';
import { GoogleMapCanvas } from './GoogleMapCanvas';
import { useAppTranslations } from '../utils/appTranslations';

export interface MapPinCoords {
  lat: number;
  lng: number;
}

export interface WorkingAreaItem {
  name: string;
  lat: number;
  lng: number;
}

interface PartnerMapPickerProps {
  country: CountryItem | null;
  district?: string;
  city: string;
  area: string;
  pin: MapPinCoords;
  liveLocation: (MapPinCoords & { capturedAt: string }) | null;
  onCityChange: (city: string) => void;
  onAreaChange: (area: string) => void;
  onPinChange: (coords: MapPinCoords) => void;
  onLiveLocationCapture: (loc: MapPinCoords & { capturedAt: string }) => void;
  multiAreaMode?: boolean;
  workingAreas?: WorkingAreaItem[];
  onWorkingAreasChange?: (areas: WorkingAreaItem[]) => void;
  areaLabel?: string;
}

export function PartnerMapPicker({
  country,
  district,
  city,
  area,
  pin,
  liveLocation,
  onCityChange,
  onAreaChange,
  onPinChange,
  onLiveLocationCapture,
  multiAreaMode = false,
  workingAreas = [],
  onWorkingAreasChange,
  areaLabel = 'Area — Select from Map & Pin Location',
}: PartnerMapPickerProps) {
  const { t: at } = useAppTranslations();
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsCapturing, setGpsCapturing] = useState(false);
  const [customAreaInput, setCustomAreaInput] = useState('');

  const pickerMarkers = useMemo<LeafletMarkerSpec[]>(() => {
    const rawLabel = area || city || 'Pinned Spot';
    const label = escapeMapHtml(rawLabel);
    const list: LeafletMarkerSpec[] = [
      {
        id: 'partner-pin',
        lat: pin.lat,
        lng: pin.lng,
        title: area || city || 'Pinned Location',
        draggable: true,
        zIndexOffset: 200,
        iconSize: [120, 32],
        iconAnchor: [60, 30],
        onDragEnd: (coords) => onPinChange(coords),
        badge: {
          text: rawLabel,
          bg: '#FACC15',
          color: '#000000',
          border: '#000000',
          icon: '📍',
          variant: 'pin',
        },
        html: `<div style="display:flex;flex-direction:column;align-items:center;">
          <div style="background:#FACC15;color:#000000;font-size:10px;font-weight:800;padding:2px 8px;border-radius:8px;border:1.5px solid #000000;box-shadow:0 3px 8px rgba(0,0,0,0.28);white-space:nowrap;">📍 ${label}</div>
          <div style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #000000;margin-top:-1px;"></div>
        </div>`,
      },
    ];
    if (liveLocation) {
      list.push({
        id: 'partner-live-gps',
        lat: liveLocation.lat,
        lng: liveLocation.lng,
        title: 'Captured Live GPS',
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
  }, [pin.lat, pin.lng, area, city, liveLocation, onPinChange]);

  const availableCities = country
    ? district !== undefined
      ? getCitiesForDistrict(country.code, district, country.name).map((name) => ({
          name,
          lat: pin.lat,
          lng: pin.lng,
          areas: [],
        }))
      : getCitiesForCountry(country.code, country.name)
    : [];
  const availableAreas =
    country && city ? getAreasForCity(country.code, city, country.name) : [];

  const handleCitySelectChange = (nextCityName: string) => {
    onCityChange(nextCityName);
    onAreaChange('');
    if (!nextCityName) {
      if (country) {
        onPinChange(getDefaultCoordsForCountry(country.code, country.name));
      }
      return;
    }
    const matched = availableCities.find((c) => c.name === nextCityName);
    if (matched) {
      onPinChange({ lat: matched.lat, lng: matched.lng });
    }
  };

  const toggleWorkingArea = (item: WorkingAreaItem) => {
    if (!onWorkingAreasChange) return;
    const exists = workingAreas.some((a) => a.name.toLowerCase() === item.name.toLowerCase());
    if (exists) {
      onWorkingAreasChange(
        workingAreas.filter((a) => a.name.toLowerCase() !== item.name.toLowerCase())
      );
    } else {
      onWorkingAreasChange([...workingAreas, item]);
    }
  };

  const handleAreaSelectChange = (nextAreaName: string) => {
    onAreaChange(nextAreaName);
    if (!nextAreaName) return;
    const matched = availableAreas.find((a) => a.name === nextAreaName);
    if (matched) {
      onPinChange({ lat: matched.lat, lng: matched.lng });
      if (multiAreaMode && onWorkingAreasChange) {
        const label = `${matched.name} (${city})`;
        if (!workingAreas.some((w) => w.name.toLowerCase() === label.toLowerCase())) {
          onWorkingAreasChange([...workingAreas, { name: label, lat: matched.lat, lng: matched.lng }]);
        }
      }
    }
  };

  const handleCaptureGps = () => {
    if (gpsCapturing) return;
    setGpsCapturing(true);
    setGpsStatus('Capturing live GPS...');
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = {
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
            capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          onPinChange({ lat: loc.lat, lng: loc.lng });
          onLiveLocationCapture(loc);
          setGpsStatus(`${at.gpsCapturedSuccess} (${loc.lat}, ${loc.lng})`);
          setGpsCapturing(false);
        },
        () => {
          const fallbackLoc = {
            lat: pin.lat,
            lng: pin.lng,
            capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          onLiveLocationCapture(fallbackLoc);
          setGpsStatus(`${at.gpsPinSyncedSuccess} (${fallbackLoc.lat}, ${fallbackLoc.lng})`);
          setGpsCapturing(false);
        },
        { enableHighAccuracy: true, timeout: 4500 }
      );
    } else {
      const fallbackLoc = {
        lat: pin.lat,
        lng: pin.lng,
        capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      onLiveLocationCapture(fallbackLoc);
      setGpsStatus(`${at.gpsLiveLocationSynced} (${fallbackLoc.lat}, ${fallbackLoc.lng})`);
      setGpsCapturing(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl bg-[#FFFFFF] border border-[#E0E0E0] p-3">
      {/* Cascading City & Area Dropdowns strictly scoped to selected Country */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-[#333333]">
            City / Tehsil <span className="text-amber-600">*</span>
          </label>
          <select
            value={city}
            disabled={!country || (district !== undefined && !district)}
            onChange={(e) => handleCitySelectChange(e.target.value)}
            className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-3 py-2 text-xs text-[#000000] focus:outline-none focus:border-[#000000] disabled:opacity-55 disabled:cursor-not-allowed"
          >
            <option value="">
              {!country
                ? 'Select Country First'
                : district !== undefined && !district
                  ? 'Select District First'
                  : 'Select City / Tehsil'}
            </option>
            {availableCities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold text-[#333333]">
            Area Name <span className="text-rose-600">*</span>
          </label>
          {country && city && availableAreas.length === 0 ? (
            <input
              type="text"
              value={area}
              onChange={(e) => onAreaChange(e.target.value)}
              placeholder="Enter Area Name *"
              className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-3 py-2 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-[#000000]"
            />
          ) : (
            <select
              value={area}
              disabled={!country || !city}
              onChange={(e) => handleAreaSelectChange(e.target.value)}
              className="w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-3 py-2 text-xs text-[#000000] focus:outline-none focus:border-[#000000] disabled:opacity-55 disabled:cursor-not-allowed"
            >
              <option value="">
                {!country ? 'Select Country First' : !city ? 'Select City First' : 'Select Area *'}
              </option>
              {availableAreas.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Live GPS Button + Areas belonging strictly to the chosen City */}
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[#333333]">{areaLabel}</span>
          <button
            type="button"
            disabled={gpsCapturing}
            aria-busy={gpsCapturing}
            onClick={handleCaptureGps}
            className="sc-pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer shadow-sm disabled:opacity-65"
          >
            {gpsCapturing ? (
              <>
                <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                <span>Loading... Please Wait...</span>
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[14px]">my_location</span>
                <span>Capture Live Location (GPS)</span>
              </>
            )}
          </button>
        </div>

        {country && city && availableAreas.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {availableAreas.map((preset) => {
              const label = `${preset.name} (${city})`;
              const isSelected = multiAreaMode
                ? workingAreas.some((w) => w.name === label)
                : area === preset.name;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => {
                    onAreaChange(preset.name);
                    onPinChange({ lat: preset.lat, lng: preset.lng });
                    if (multiAreaMode) {
                      toggleWorkingArea({ name: label, lat: preset.lat, lng: preset.lng });
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#FACC15] text-[#000000] border-[#EAB308] font-bold'
                      : 'bg-[#F5F5F5] border-[#E0E0E0] text-[#333333] hover:border-[#000000]'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Multiple Areas Custom Add for Home Service Technicians */}
      {multiAreaMode && onWorkingAreasChange && (
        <div className="space-y-2 rounded-lg bg-[#FFFFFF] border border-[#E0E0E0] p-2.5">
          <div className="text-[11px] font-bold text-[#000000]">
            Selected Working Areas on Map ({workingAreas.length} selected — Multiple Allowed)
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={customAreaInput}
              onChange={(e) => setCustomAreaInput(e.target.value)}
              placeholder="Add custom working area at current map pin..."
              className="flex-1 min-w-0 bg-[#F5F5F5] border border-[#E0E0E0] rounded-lg px-2.5 py-1.5 text-xs text-[#000000] placeholder-[#777777]"
            />
            <button
              type="button"
              onClick={() => {
                const trimmed =
                  customAreaInput.trim() ||
                  (area && city ? `${area} (${city})` : city ? `${city} Zone` : '');
                if (!trimmed) return;
                if (!workingAreas.some((w) => w.name.toLowerCase() === trimmed.toLowerCase())) {
                  onWorkingAreasChange([
                    ...workingAreas,
                    { name: trimmed, lat: pin.lat, lng: pin.lng },
                  ]);
                }
                setCustomAreaInput('');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-[#000000] text-xs font-bold cursor-pointer shrink-0"
            >
              + Pin Area
            </button>
          </div>
          {workingAreas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {workingAreas.map((wa) => (
                <span
                  key={wa.name}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 text-[11px] font-semibold"
                >
                  <span className="break-words whitespace-normal">{wa.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onWorkingAreasChange(workingAreas.filter((x) => x.name !== wa.name))
                    }
                    className="text-rose-600 hover:text-rose-800 font-bold cursor-pointer ml-1"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Interactive Google Map Pin */}
      <div className="rounded-xl overflow-hidden border border-[#E0E0E0] bg-[#FFFFFF]">
        <div className="w-full h-48 relative isolate z-0">
          <GoogleMapCanvas
            region={country?.code}
            center={pin}
            zoom={13}
            mapType={mapType}
            markers={pickerMarkers}
            panToPoint={pin}
            targetZoom={14}
            onMapClick={(coords) => onPinChange(coords)}
          />
          <button
            type="button"
            onClick={() => setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
            className="absolute top-2 left-2 z-[400] bg-white/95 hover:bg-white text-slate-900 text-[10px] font-bold px-2 py-1 rounded-lg shadow border border-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[13px] text-orange">
              {mapType === 'roadmap' ? 'satellite_alt' : 'map'}
            </span>
            <span>{mapType === 'roadmap' ? 'Satellite' : 'Streets'}</span>
          </button>
          <span className="absolute bottom-2 left-2 z-[400] text-[10px] text-[#333333] bg-[#FFFFFF]/95 px-2 py-0.5 rounded border border-[#E0E0E0] pointer-events-none shadow-xs">
            Tap anywhere on map to drop pin
          </span>
        </div>

        <div className="px-3 py-2 bg-[#F5F5F5] border-t border-[#E0E0E0] text-[11px] text-[#333333] space-y-0.5">
          <div className="break-all whitespace-normal">
            Map Pin Coordinates:{' '}
            <span className="font-mono font-bold text-[#000000]">
              {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
            </span>
          </div>
          {liveLocation && (
            <div className="break-all whitespace-normal text-emerald-700 font-semibold">
              Live Location Active: {liveLocation.lat.toFixed(5)}, {liveLocation.lng.toFixed(5)} (at{' '}
              {liveLocation.capturedAt})
            </div>
          )}
          {gpsStatus && !liveLocation && (
            <div className="text-blue-700 font-medium break-words whitespace-normal">
              {gpsStatus}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
