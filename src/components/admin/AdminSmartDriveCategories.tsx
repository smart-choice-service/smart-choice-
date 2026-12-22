import { useEffect, useMemo, useRef, useState } from 'react';
import { escapeMapHtml, LeafletMarkerSpec } from '../LeafletMapCanvas';
import { GoogleMapCanvas } from '../GoogleMapCanvas';
import { ALL_COUNTRIES, CountryItem } from '../../data/countriesData';
import {
  getAreasForCity,
  getCitiesForCountry,
  getDefaultCoordsForCountry,
} from '../../data/countryCityAreasData';
import {
  CityAreaRecord,
  DriveCategoryPhotoSlot,
  getEffectiveAdminCountryFilter,
  matchesAdminCountryFilter,
  setAdminCountryFilterMode,
  SmartDriveCategoryConfig,
  SuperAdminPanelState,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import {
  AdminPhotoUploadBox,
  FullScreenPhotoZoomModal,
  triggerHaptic,
} from '../ui/AdminPhotoUploadBox';

interface AdminSmartDriveCategoriesProps {
  panel: SuperAdminPanelState;
  canEditPrices: boolean;
  canEditCommission: boolean;
  canManagePhotos: boolean;
  onNotify: (msg: string) => void;
}

const DEFAULT_RECOVERY_OPTIONS = ['Car Recovery', 'Bike Recovery', 'Accident Recovery'];

function DrivePhotoUploadCard({
  slot,
  canManagePhotos,
  onChangeUrl,
  onZoom,
  onUploaded,
}: {
  slot: DriveCategoryPhotoSlot;
  canManagePhotos: boolean;
  onChangeUrl: (nextUrl: string) => void;
  onZoom: (title: string, url: string) => void;
  onUploaded?: () => void;
}) {
  return (
    <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-2.5">
      <AdminPhotoUploadBox
        label={slot.label}
        variant="compact"
        value={slot.url}
        disabled={!canManagePhotos}
        emptyText="📷 Tap To Upload Photo"
        fallbackIcon="directions_car"
        onChange={onChangeUrl}
        onUploaded={onUploaded}
        onZoom={(url) => onZoom(slot.label, url)}
      />
    </div>
  );
}

function AdminAreaMapModal({
  isOpen,
  initialCity,
  initialArea,
  initialLat,
  initialLng,
  adminAreas,
  onClose,
  onApply,
}: {
  isOpen: boolean;
  initialCity: string;
  initialArea: string;
  initialLat: number;
  initialLng: number;
  adminAreas: CityAreaRecord[];
  onClose: () => void;
  onApply: (next: { city: string; area: string; lat: number; lng: number }) => void;
}) {
  const defaultCountry = ALL_COUNTRIES.find((c) => c.code === 'AE') ?? ALL_COUNTRIES[0];
  const [selectedCountry, setSelectedCountry] = useState<CountryItem>(defaultCountry);
  const [city, setCity] = useState(initialCity || 'Dubai');
  const [area, setArea] = useState(initialArea || 'Downtown Dubai');
  const [lat, setLat] = useState(initialLat || 25.2048);
  const [lng, setLng] = useState(initialLng || 55.2708);

  useEffect(() => {
    if (!isOpen) return;
    setCity(initialCity || '');
    setArea(initialArea || '');
    setLat(initialLat || 25.2048);
    setLng(initialLng || 55.2708);
  }, [isOpen, initialCity, initialArea, initialLat, initialLng]);

  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');

  const pinMarkers = useMemo<LeafletMarkerSpec[]>(() => {
    const rawTitle = `${city || 'City'} · ${area || 'Pinned'}`;
    const safeTitle = escapeMapHtml(rawTitle);
    return [
      {
        id: 'admin-area-pin',
        lat,
        lng,
        title: rawTitle,
        draggable: true,
        iconSize: [140, 32],
        iconAnchor: [70, 30],
        onDragEnd: (coords) => {
          setLat(coords.lat);
          setLng(coords.lng);
        },
        badge: {
          text: rawTitle,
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
  }, [lat, lng, city, area]);

  if (!isOpen) return null;

  const citiesForCountry = getCitiesForCountry(selectedCountry.code, selectedCountry.name);
  const areasForCity = city ? getAreasForCity(selectedCountry.code, city, selectedCountry.name) : [];

  const handleCountryChange = (code: string) => {
    const found = ALL_COUNTRIES.find((c) => c.code === code) ?? defaultCountry;
    setSelectedCountry(found);
    setCity('');
    setArea('');
    const coords = getDefaultCoordsForCountry(found.code, found.name);
    setLat(coords.lat);
    setLng(coords.lng);
  };

  const handleCitySelect = (nextCity: string) => {
    setCity(nextCity);
    setArea('');
    const matched = citiesForCountry.find((c) => c.name === nextCity);
    if (matched) {
      setLat(matched.lat);
      setLng(matched.lng);
    }
  };

  const handleAreaSelect = (nextArea: string) => {
    setArea(nextArea);
    const matched = areasForCity.find((a) => a.name === nextArea);
    if (matched) {
      setLat(matched.lat);
      setLng(matched.lng);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h4 className="text-base font-bold text-slate-950">
              Select City &amp; Area from Map
            </h4>
            <p className="text-xs text-slate-600">
              Choose Country, City, Area, or click an existing service zone or map pin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-900 flex items-center justify-center cursor-pointer border border-slate-200"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Configured Admin Zones quick picks */}
        {adminAreas.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-orange-700 uppercase tracking-wide">
              Saved Service Zones
            </div>
            <div className="flex flex-wrap gap-1.5">
              {adminAreas.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => {
                    setCity(zone.city);
                    setArea(zone.areaName);
                    setLat(zone.lat);
                    setLng(zone.lng);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs text-blue-900 font-semibold cursor-pointer"
                >
                  {zone.city} — {zone.areaName}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Cascading Country -> City -> Area + Manual Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-800 block">Country</span>
            <select
              value={selectedCountry.code}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
            >
              {ALL_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-800 block">City</span>
            <select
              value={citiesForCountry.some((c) => c.name === city) ? city : ''}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
            >
              <option value="">Select City</option>
              {citiesForCountry.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-800 block">Area</span>
            <select
              value={areasForCity.some((a) => a.name === area) ? area : ''}
              disabled={!city}
              onChange={(e) => handleAreaSelect(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 disabled:opacity-50"
            >
              <option value="">Select Area</option>
              {areasForCity.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-800 block">City Name (Editable)</span>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Dubai, Lahore, Karachi"
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-800 block">Area Name (Editable)</span>
            <input
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="e.g. Downtown Dubai, DHA, Gulberg"
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
          </label>
        </div>

        {/* Interactive Google Map Pin */}
        <div className="rounded-xl overflow-hidden border border-slate-300 h-52 relative isolate z-0 bg-sky-50">
          <GoogleMapCanvas
            region={selectedCountry.code}
            center={{ lat, lng }}
            zoom={12}
            mapType={mapType}
            markers={pinMarkers}
            panToPoint={{ lat, lng }}
            targetZoom={13}
            onMapClick={(coords) => {
              setLat(coords.lat);
              setLng(coords.lng);
            }}
          />
          <button
            type="button"
            onClick={() => setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))}
            className="absolute top-2 left-2 z-[400] bg-white/95 hover:bg-white text-slate-900 text-[10px] font-bold px-2 py-1 rounded-lg shadow border border-slate-300 flex items-center gap-1 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[13px] text-orange-600">
              {mapType === 'roadmap' ? 'satellite_alt' : 'map'}
            </span>
            <span>{mapType === 'roadmap' ? 'Satellite' : 'Streets'}</span>
          </button>
          <div className="absolute bottom-2 left-2 z-[400] px-2.5 py-1 rounded-md bg-white/95 border border-slate-300 text-[11px] font-mono font-bold text-emerald-700 pointer-events-none shadow-xs">
            Pin: {lat.toFixed(4)}, {lng.toFixed(4)}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-xs font-bold text-slate-900 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onApply({
                city: city.trim() || 'All Cities',
                area: area.trim() || 'All Areas',
                lat,
                lng,
              });
              onClose();
            }}
            className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer shadow-xs"
          >
            Confirm Map Area
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminSmartDriveCategories({
  panel,
  canEditPrices,
  canEditCommission,
  canManagePhotos,
  onNotify,
}: AdminSmartDriveCategoriesProps) {
  const [draftCategories, setDraftCategories] = useState<SmartDriveCategoryConfig[]>(
    panel.driveCategories
  );
  const [dirtyMap, setDirtyMap] = useState<Record<string, boolean>>({});
  const dirtyMapRef = useRef<Record<string, boolean>>({});
  const lastPanelDriveSigRef = useRef<string>(JSON.stringify(panel.driveCategories));
  const [editingMetaId, setEditingMetaId] = useState<string | null>(null);
  const [addVehicleOpenId, setAddVehicleOpenId] = useState<string | null>(null);
  const [newVehicleInput, setNewVehicleInput] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // New Vehicle Category Form State
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatModelsText, setNewCatModelsText] = useState('');
  const [newCatLoadCapacity, setNewCatLoadCapacity] = useState('');
  const [newCatRecoveryTypes, setNewCatRecoveryTypes] = useState('');
  const [newCatFrontPhoto, setNewCatFrontPhoto] = useState('');
  const [newCatBackPhoto, setNewCatBackPhoto] = useState('');
  const [newCatLoadPhoto, setNewCatLoadPhoto] = useState('');
  const [newCatPhotoError, setNewCatPhotoError] = useState<string | null>(null);
  const [newCatBaseFare, setNewCatBaseFare] = useState('50');
  const [newCatPerKm, setNewCatPerKm] = useState('5');
  const [newCatPerMin, setNewCatPerMin] = useState('1');
  const [newCatMinFare, setNewCatMinFare] = useState('65');
  const [newCatNightCharge, setNewCatNightCharge] = useState('15');
  const [newCatCommission, setNewCatCommission] = useState('18');
  const [catCommDrafts, setCatCommDrafts] = useState<Record<string, string>>({});
  const [manualDriveCountry, setManualDriveCountry] = useState<string>(
    panel.selectedMasterCountry || 'ALL'
  );
  const effectiveDriveCountry = getEffectiveAdminCountryFilter(panel, manualDriveCountry);
  const defaultDriveSingleCountry = effectiveDriveCountry === 'ALL' ? 'AE' : effectiveDriveCountry;

  const [newCatCity, setNewCatCity] = useState(
    () => getCitiesForCountry(defaultDriveSingleCountry)[0]?.name || 'Dubai'
  );
  const [newCatArea, setNewCatArea] = useState(
    () => getCitiesForCountry(defaultDriveSingleCountry)[0]?.areas?.[0]?.name || 'Downtown Dubai'
  );
  const [newCatLat, setNewCatLat] = useState(() => getDefaultCoordsForCountry(defaultDriveSingleCountry).lat);
  const [newCatLng, setNewCatLng] = useState(() => getDefaultCoordsForCountry(defaultDriveSingleCountry).lng);
  const [newCatCountry, setNewCatCountry] = useState<string>(defaultDriveSingleCountry);
  const [newCatActive, setNewCatActive] = useState(true);

  useEffect(() => {
    const nextCountry = effectiveDriveCountry === 'ALL' ? 'AE' : effectiveDriveCountry;
    setNewCatCountry(nextCountry);
    const city = getCitiesForCountry(nextCountry)[0];
    if (city) {
      setNewCatCity(city.name);
      setNewCatArea(city.areas?.[0]?.name || 'Central');
      setNewCatLat(city.lat);
      setNewCatLng(city.lng);
    }
  }, [effectiveDriveCountry]);

  // Zoom Lightbox & Map Modal state
  const [zoomPhoto, setZoomPhoto] = useState<{ title: string; url: string } | null>(null);
  const [mapModalTarget, setMapModalTarget] = useState<
    | { kind: 'new' }
    | { kind: 'category'; catId: string }
    | null
  >(null);

  // Keep draft synced when store updates externally without wiping dirty unsaved categories
  useEffect(() => {
    const nextSig = JSON.stringify(panel.driveCategories);
    if (nextSig === lastPanelDriveSigRef.current) return;
    lastPanelDriveSigRef.current = nextSig;
    setDraftCategories((prev) => {
      const prevById = new Map(prev.map((c) => [c.id, c]));
      const dirty = dirtyMapRef.current;
      return panel.driveCategories.map((incoming) =>
        dirty[incoming.id] && prevById.has(incoming.id) ? prevById.get(incoming.id)! : incoming
      );
    });
  }, [panel.driveCategories]);

  const updateDraftCategory = (
    catId: string,
    updater: (cat: SmartDriveCategoryConfig) => SmartDriveCategoryConfig
  ) => {
    dirtyMapRef.current[catId] = true;
    setDraftCategories((prev) => prev.map((c) => (c.id === catId ? updater(c) : c)));
    setDirtyMap((prev) => ({ ...prev, [catId]: true }));
  };

  const handleSaveSingleCategory = (catId: string) => {
    const target = draftCategories.find((c) => c.id === catId);
    if (!target) return;
    if (!target.name.trim()) {
      onNotify('Category Name cannot be empty.');
      return;
    }
    const rawDraft = catCommDrafts[catId];
    if (rawDraft !== undefined) {
      if (rawDraft.trim() === '') {
        onNotify('Please Enter Commission % or 0');
        return;
      }
      const parsed = Number(rawDraft);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
        onNotify('0 to 100 Only');
        return;
      }
    }
    dirtyMapRef.current[catId] = false;
    setDirtyMap((prev) => ({ ...prev, [catId]: false }));
    const savedState = updateSuperAdminState((prev) => ({
      ...prev,
      driveCategoriesVersion: 2,
      driveCategories: prev.driveCategories.map((c) => (c.id === catId ? target : c)),
    }));
    lastPanelDriveSigRef.current = JSON.stringify(savedState.driveCategories);
    setCatCommDrafts((prev) => {
      const next = { ...prev };
      delete next[catId];
      return next;
    });
    setEditingMetaId((curr) => (curr === catId ? null : curr));
    onNotify(
      target.commissionPct === 0
        ? `${target.name} saved · Commission 0% (No Commission)`
        : `${target.name} category saved!`,
    );
  };

  const handleToggleCategoryActive = (catId: string) => {
    const target = draftCategories.find((c) => c.id === catId);
    if (!target) return;
    const nextActive = !target.active;
    const updated = { ...target, active: nextActive };
    dirtyMapRef.current[catId] = false;
    setDirtyMap((prev) => ({ ...prev, [catId]: false }));
    setDraftCategories((prev) => prev.map((c) => (c.id === catId ? updated : c)));
    const savedState = updateSuperAdminState((prev) => ({
      ...prev,
      driveCategoriesVersion: 2,
      driveCategories: prev.driveCategories.map((c) => (c.id === catId ? updated : c)),
    }));
    lastPanelDriveSigRef.current = JSON.stringify(savedState.driveCategories);
    onNotify(`${target.name} status set to ${nextActive ? 'Active (ON)' : 'Inactive (OFF)'}.`);
  };

  const handleDeleteCategory = (catId: string) => {
    const target = draftCategories.find((c) => c.id === catId);
    setDraftCategories((prev) => prev.filter((c) => c.id !== catId));
    updateSuperAdminState((prev) => ({
      ...prev,
      driveCategoriesVersion: 2,
      driveCategories: prev.driveCategories.filter((c) => c.id !== catId),
    }));
    setConfirmDeleteId(null);
    onNotify(`Deleted vehicle category "${target?.name ?? catId}".`);
  };

  const handleAddVehicleToCategory = (catId: string) => {
    const raw = (newVehicleInput[catId] ?? '').trim();
    if (!raw) {
      onNotify('Enter vehicle model name(s) first.');
      return;
    }
    const itemsToAdd = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (itemsToAdd.length === 0) return;

    const target = draftCategories.find((c) => c.id === catId);
    if (!target) return;
    const mergedModels = Array.from(new Set([...target.vehicleModels, ...itemsToAdd]));
    const updated = { ...target, vehicleModels: mergedModels };

    setDraftCategories((prev) => prev.map((c) => (c.id === catId ? updated : c)));
    updateSuperAdminState((prev) => ({
      ...prev,
      driveCategoriesVersion: 2,
      driveCategories: prev.driveCategories.map((c) => (c.id === catId ? updated : c)),
    }));
    setNewVehicleInput((prev) => ({ ...prev, [catId]: '' }));
    setAddVehicleOpenId(null);
    onNotify(`Added ${itemsToAdd.join(', ')} to ${target.name}.`);
  };

  const handleRemoveVehicleModel = (catId: string, modelName: string) => {
    updateDraftCategory(catId, (c) => ({
      ...c,
      vehicleModels: c.vehicleModels.filter((m) => m !== modelName),
    }));
  };

  const handleCreateNewCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCatName.trim();
    if (!cleanName) {
      triggerHaptic([40, 30, 40]);
      onNotify('Please enter New Vehicle Category Name (e.g. Mini Truck, Van, Crane).');
      return;
    }
    if (!newCatFrontPhoto.trim()) {
      setNewCatPhotoError('Please Upload Photo First');
      triggerHaptic([40, 30, 40]);
      onNotify('Please Upload Photo First');
      return;
    }
    setNewCatPhotoError(null);
    const models = newCatModelsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const recoveryList = newCatRecoveryTypes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const photoSlots: DriveCategoryPhotoSlot[] = [
      { key: 'front', label: 'Front Photo', url: newCatFrontPhoto.trim() },
      { key: 'back', label: 'Back Photo', url: (newCatBackPhoto || newCatFrontPhoto).trim() },
    ];
    if (newCatLoadPhoto.trim()) {
      photoSlots.push({
        key: 'loadArea',
        label: 'Load Area Photo',
        url: newCatLoadPhoto.trim(),
      });
    }

    if (newCatCommission.trim() === '') {
      onNotify('Please Enter Commission % or 0');
      return;
    }
    const parsedNewComm = Number(newCatCommission);
    if (!Number.isFinite(parsedNewComm) || parsedNewComm < 0 || parsedNewComm > 100) {
      onNotify('0 to 100 Only');
      return;
    }

    const newCat: SmartDriveCategoryConfig = {
      id: `cat-${Date.now()}`,
      countryCode: newCatCountry,
      name: cleanName,
      vehicleModels: models.length > 0 ? models : [`${cleanName} Standard`],
      ...(newCatLoadCapacity.trim() ? { loadCapacity: newCatLoadCapacity.trim() } : {}),
      ...(recoveryList.length > 0 ? { recoveryTypes: recoveryList } : {}),
      photoSlots,
      baseFare: Number(newCatBaseFare) || 0,
      perKm: Number(newCatPerKm) || 0,
      perMin: Number(newCatPerMin) || 0,
      minFare: Number(newCatMinFare) || 0,
      nightCharge: Number(newCatNightCharge) || 0,
      commissionPct: Math.round(parsedNewComm * 100) / 100,
      surgeEnabled: false,
      city: newCatCity.trim() || 'Dubai',
      area: newCatArea.trim() || 'Downtown Dubai',
      mapLat: newCatLat,
      mapLng: newCatLng,
      active: newCatActive,
    };

    const nextList = [...draftCategories, newCat];
    setDraftCategories(nextList);
    updateSuperAdminState((prev) => ({
      ...prev,
      driveCategoriesVersion: 2,
      driveCategories: nextList,
    }));

    triggerHaptic(35);
    setNewCatName('');
    setNewCatModelsText('');
    setNewCatLoadCapacity('');
    setNewCatRecoveryTypes('');
    setNewCatFrontPhoto('');
    setNewCatBackPhoto('');
    setNewCatLoadPhoto('');
    setNewCatPhotoError(null);
    setIsAddCategoryOpen(false);
    onNotify(`New Vehicle Category "${cleanName}" added to Smart Drive list!`);
  };

  const visibleCategories = draftCategories.filter((cat) =>
    matchesAdminCountryFilter(cat, effectiveDriveCountry)
  );
  const activeCount = visibleCategories.filter((c) => c.active).length;

  return (
    <div className="space-y-4">
      {/* Top Big Header + "+ ADD NEW VEHICLE CATEGORY" Button */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base font-bold text-slate-950 break-words whitespace-normal">
                Smart Drive — Vehicle Categories ({visibleCategories.length}) · {effectiveDriveCountry}
              </h4>
              <div className="inline-flex rounded-lg bg-slate-100 border border-slate-300 p-0.5 text-[10px] font-extrabold">
                <button
                  type="button"
                  onClick={() => setAdminCountryFilterMode('automatic')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    panel.adminCountryFilterMode !== 'manual' ? 'bg-emerald-600 text-white' : 'text-slate-700'
                  }`}
                >
                  Auto
                </button>
                <button
                  type="button"
                  onClick={() => setAdminCountryFilterMode('manual')}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    panel.adminCountryFilterMode === 'manual' ? 'bg-blue-600 text-white' : 'text-slate-700'
                  }`}
                >
                  Manual
                </button>
              </div>
              {panel.adminCountryFilterMode === 'manual' && (
                <select
                  value={effectiveDriveCountry}
                  onChange={(e) => setManualDriveCountry(e.target.value)}
                  className="bg-blue-50 border border-blue-300 rounded-lg px-2 py-0.5 text-[11px] font-bold text-blue-900"
                >
                  <option value="ALL">ALL</option>
                  {panel.masterCountries.map((mc) => (
                    <option key={mc.code} value={mc.code}>
                      {mc.flag} {mc.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p className="text-xs text-slate-600 break-words whitespace-normal">
              Active Categories: <span className="text-emerald-700 font-bold">{activeCount}</span> /{' '}
              {visibleCategories.length} · Configure Models, Photos, Load Capacity, Fare, Commission %, Map Area &amp; Status
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsAddCategoryOpen((prev) => !prev)}
            className="w-full sm:w-auto px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold shadow-sm flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]">
              {isAddCategoryOpen ? 'close' : 'add_circle'}
            </span>
            <span>+ ADD NEW VEHICLE CATEGORY</span>
          </button>
        </div>

        {/* + ADD NEW VEHICLE CATEGORY FORM */}
        {isAddCategoryOpen && (
          <form
            onSubmit={handleCreateNewCategory}
            className="rounded-xl bg-[#F5F7FA] border-2 border-purple-400 p-4 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h5 className="text-sm font-bold text-slate-950">
                Create New Vehicle Category (Mini Truck, Van, Crane, etc.)
              </h5>
              <button
                type="button"
                onClick={() => setIsAddCategoryOpen(false)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-950 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">
                  New Vehicle Category Name *
                </span>
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g. Mini Truck, Van, Crane"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">
                  Vehicle Model(s) (comma separated)
                </span>
                <input
                  type="text"
                  value={newCatModelsText}
                  onChange={(e) => setNewCatModelsText(e.target.value)}
                  placeholder="e.g. Toyota Hiace, Suzuki Carry"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">Load Capacity</span>
                <input
                  type="text"
                  value={newCatLoadCapacity}
                  onChange={(e) => setNewCatLoadCapacity(e.target.value)}
                  placeholder="e.g. 500 Kg, 5 Ton"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
                />
              </label>
            </div>

            {/* Real Photo Upload Boxes for New Vehicle Category (NO URL text fields) */}
            <div className="rounded-xl bg-white p-3.5 border border-slate-200 space-y-3">
              <div className="text-xs font-extrabold text-slate-950">
                Vehicle Photos * (Tap Box → Gallery Se Lo / Camera Se Lo)
              </div>
              <div className="flex flex-wrap items-start gap-4">
                <AdminPhotoUploadBox
                  label="Vehicle Front Photo *"
                  value={newCatFrontPhoto}
                  errorMsg={newCatPhotoError}
                  fallbackIcon="directions_car"
                  onChange={(url) => {
                    setNewCatFrontPhoto(url);
                    if (url) setNewCatPhotoError(null);
                  }}
                  onUploaded={() => onNotify('Photo Uploaded ✅')}
                  onZoom={(url) =>
                    setZoomPhoto({
                      title: `${newCatName.trim() || 'New Vehicle'} — Front Photo`,
                      url,
                    })
                  }
                />
                <AdminPhotoUploadBox
                  label="Vehicle Back Photo"
                  value={newCatBackPhoto}
                  fallbackIcon="directions_car"
                  onChange={setNewCatBackPhoto}
                  onUploaded={() => onNotify('Photo Uploaded ✅')}
                  onZoom={(url) =>
                    setZoomPhoto({
                      title: `${newCatName.trim() || 'New Vehicle'} — Back Photo`,
                      url,
                    })
                  }
                />
                <AdminPhotoUploadBox
                  label="Inside / Load Area Photo (Optional)"
                  value={newCatLoadPhoto}
                  fallbackIcon="local_shipping"
                  onChange={setNewCatLoadPhoto}
                  onUploaded={() => onNotify('Photo Uploaded ✅')}
                  onZoom={(url) =>
                    setZoomPhoto({
                      title: `${newCatName.trim() || 'New Vehicle'} — Load Area Photo`,
                      url,
                    })
                  }
                />
              </div>
              {newCatPhotoError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-[#EF4444] text-[#DC2626] text-xs font-extrabold">
                  ⚠️ {newCatPhotoError}
                </div>
              )}
            </div>

            {/* Pricing & Commission */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">Base Fare</span>
                <input
                  type="number"
                  value={newCatBaseFare}
                  onChange={(e) => setNewCatBaseFare(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">Per KM</span>
                <input
                  type="number"
                  step="0.1"
                  value={newCatPerKm}
                  onChange={(e) => setNewCatPerKm(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">Per Min</span>
                <input
                  type="number"
                  step="0.1"
                  value={newCatPerMin}
                  onChange={(e) => setNewCatPerMin(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">Min Fare</span>
                <input
                  type="number"
                  value={newCatMinFare}
                  onChange={(e) => setNewCatMinFare(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">Night Charge</span>
                <input
                  type="number"
                  value={newCatNightCharge}
                  onChange={(e) => setNewCatNightCharge(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900 tabular-nums"
                />
              </label>
              <div className="space-y-1">
                <span className="text-[11px] text-orange-700 font-bold block">Commission % (0% Allowed)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*\.?[0-9]*"
                  value={newCatCommission}
                  onFocus={(e) => e.currentTarget.select()}
                  onClick={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '' || /^\d*\.?\d*$/.test(raw)) setNewCatCommission(raw);
                  }}
                  className="w-full bg-amber-50 border-2 border-amber-400 rounded px-2.5 py-1.5 text-orange-700 font-bold tabular-nums focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 focus:bg-emerald-50/40 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewCatCommission('0');
                      onNotify('Commission Set To 0%');
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#22C55E] hover:bg-[#16A34A] text-white text-[10px] font-extrabold cursor-pointer"
                  >
                    0%
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewCatCommission('')}
                    className="px-1.5 py-0.5 rounded bg-slate-500 hover:bg-slate-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNewCatCommission('25');
                      onNotify('Commission Set To 25%');
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[10px] font-extrabold cursor-pointer"
                  >
                    25%
                  </button>
                </div>
                {newCatCommission.trim() === '0' && (
                  <div className="text-[10px] font-extrabold text-[#16A34A]">
                    Commission 0% - No Commission On This Item
                  </div>
                )}
              </div>
            </div>

            {/* City, Area + Map + Status */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end">
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">City (Kahan chalegi)</span>
                <input
                  type="text"
                  value={newCatCity}
                  onChange={(e) => setNewCatCity(e.target.value)}
                  placeholder="City"
                  className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-900 placeholder-slate-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold text-slate-900 block">Area</span>
                <input
                  type="text"
                  value={newCatArea}
                  onChange={(e) => setNewCatArea(e.target.value)}
                  placeholder="Area"
                  className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-slate-900 placeholder-slate-400"
                />
              </label>
              <button
                type="button"
                onClick={() => setMapModalTarget({ kind: 'new' })}
                className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">map</span>
                <span>Select from Map</span>
              </button>
              <button
                type="button"
                onClick={() => setNewCatActive((v) => !v)}
                className={`px-3 py-2 rounded-lg font-bold border cursor-pointer ${
                  newCatActive
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                    : 'bg-red-50 border-red-400 text-red-700'
                }`}
              >
                Status: {newCatActive ? 'Active (ON)' : 'Inactive (OFF)'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setIsAddCategoryOpen(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-xs font-extrabold shadow-sm cursor-pointer transition-all"
              >
                + Add Category
              </button>
            </div>
          </form>
        )}
      </section>

      {/* VEHICLE CATEGORIES CARDS LIST */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleCategories.map((cat, idx) => {
          const isEditingMeta = editingMetaId === cat.id;
          const isAddVehicleOpen = addVehicleOpenId === cat.id;
          const isDirty = Boolean(dirtyMap[cat.id]);

          return (
            <section
              key={cat.id}
              className="rounded-2xl bg-white border-2 border-purple-300 p-4 space-y-4 flex flex-col justify-between shadow-sm"
            >
              <div className="space-y-3.5">
                {/* Category Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-purple-100 border border-purple-300 text-purple-800 text-[11px] font-extrabold">
                        #{idx + 1}
                      </span>
                      <h5 className="text-base font-extrabold text-slate-950 break-words whitespace-normal">
                        {cat.name}
                      </h5>
                      {cat.loadCapacity && (
                        <span className="px-2.5 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold">
                          Load Capacity: {cat.loadCapacity}
                        </span>
                      )}
                      {isDirty && (
                        <span className="px-2 py-0.5 rounded bg-orange-100 border border-orange-300 text-orange-800 text-[10px] font-bold">
                          Unsaved Changes
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Active / Inactive ON/OFF + Edit + Delete */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleCategoryActive(cat.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-extrabold border cursor-pointer ${
                        cat.active
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                          : 'bg-red-50 border-red-400 text-red-700'
                      }`}
                    >
                      {cat.active ? 'ON · Active' : 'OFF · Inactive'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditingMetaId(isEditingMeta ? null : cat.id)}
                      className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer"
                    >
                      {isEditingMeta ? 'Done Edit' : 'Edit'}
                    </button>

                    {confirmDeleteId === cat.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(cat.id)}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-bold text-white cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Category Meta Editor (Name, Load Capacity) */}
                {isEditingMeta && (
                  <div className="rounded-xl bg-[#F5F7FA] border border-blue-300 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-900 block">Category Name</span>
                      <input
                        type="text"
                        value={cat.name}
                        onChange={(e) =>
                          updateDraftCategory(cat.id, (c) => ({ ...c, name: e.target.value }))
                        }
                        className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900 font-bold"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-900 block">
                        Load Capacity (e.g. 1 Ton, 1.5 Ton, 2 Ton, 3 Ton)
                      </span>
                      <input
                        type="text"
                        value={cat.loadCapacity ?? ''}
                        onChange={(e) =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            loadCapacity: e.target.value || undefined,
                          }))
                        }
                        placeholder="Optional Load Capacity"
                        className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-slate-900 placeholder-slate-400"
                      />
                    </label>
                  </div>
                )}

                {/* Vehicle Models List (Full text, zero cut-off) */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                    {cat.id === 'bike' ? 'Bike Models' : 'Vehicle Models'} ({cat.vehicleModels.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cat.vehicleModels.map((model) => (
                      <span
                        key={model}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F7FA] border border-slate-200 text-xs font-semibold text-slate-900 break-words whitespace-normal"
                      >
                        <span>{model}</span>
                        {isEditingMeta && (
                          <button
                            type="button"
                            onClick={() => handleRemoveVehicleModel(cat.id, model)}
                            aria-label={`Remove ${model}`}
                            className="text-red-600 hover:text-red-800 font-bold cursor-pointer"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Recovery Types (for Recovery or if present) */}
                {(cat.id === 'recovery' || (cat.recoveryTypes && cat.recoveryTypes.length > 0)) && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                      Recovery Types
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {DEFAULT_RECOVERY_OPTIONS.map((rType) => {
                        const selected = (cat.recoveryTypes ?? []).includes(rType);
                        return (
                          <button
                            key={rType}
                            type="button"
                            onClick={() =>
                              updateDraftCategory(cat.id, (c) => {
                                const cur = c.recoveryTypes ?? [];
                                const next = cur.includes(rType)
                                  ? cur.filter((x) => x !== rType)
                                  : [...cur, rType];
                                return { ...c, recoveryTypes: next };
                              })
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                              selected
                                ? 'bg-blue-50 border-blue-400 text-blue-800'
                                : 'bg-[#F5F7FA] border-slate-200 text-slate-700'
                            }`}
                          >
                            {selected ? '✓ ' : '+ '}
                            {rType}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Vehicle Photos (Front, Back, Inside / Load Area / Flatbed) */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                    {cat.id === 'bike' ? 'Bike Photos (Front, Back)' : 'Vehicle Photos'}
                  </div>
                  <div
                    className={`grid gap-2.5 ${
                      cat.photoSlots.length <= 2
                        ? 'grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-3'
                    }`}
                  >
                    {cat.photoSlots.map((slot) => (
                      <DrivePhotoUploadCard
                        key={slot.key}
                        slot={slot}
                        canManagePhotos={canManagePhotos}
                        onUploaded={() => onNotify('Photo Uploaded ✅')}
                        onZoom={(title, url) => setZoomPhoto({ title: `${cat.name} — ${title}`, url })}
                        onChangeUrl={(nextUrl) =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            photoSlots: c.photoSlots.map((s) =>
                              s.key === slot.key ? { ...s, url: nextUrl } : s
                            ),
                          }))
                        }
                      />
                    ))}
                  </div>
                </div>

                {/* Fare & Commission Grid (All numbers fully visible) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                      Fare &amp; Commission %
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cat.surgeEnabled}
                        disabled={!canEditPrices}
                        onChange={() =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            surgeEnabled: !c.surgeEnabled,
                          }))
                        }
                        className="accent-orange-500"
                      />
                      <span>Surge Pricing</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-900 block">Base Fare</span>
                      <input
                        type="number"
                        disabled={!canEditPrices}
                        value={cat.baseFare}
                        onChange={(e) =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            baseFare: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-semibold tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-900 block">Per KM</span>
                      <input
                        type="number"
                        step="0.1"
                        disabled={!canEditPrices}
                        value={cat.perKm}
                        onChange={(e) =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            perKm: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-semibold tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-900 block">Per Min</span>
                      <input
                        type="number"
                        step="0.1"
                        disabled={!canEditPrices}
                        value={cat.perMin}
                        onChange={(e) =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            perMin: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-semibold tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-900 block">Min Fare</span>
                      <input
                        type="number"
                        disabled={!canEditPrices}
                        value={cat.minFare}
                        onChange={(e) =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            minFare: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-semibold tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-900 block">Night Charge</span>
                      <input
                        type="number"
                        disabled={!canEditPrices}
                        value={cat.nightCharge}
                        onChange={(e) =>
                          updateDraftCategory(cat.id, (c) => ({
                            ...c,
                            nightCharge: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-semibold tabular-nums"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="text-[11px] text-orange-700 font-bold block">
                        Commission %
                      </span>
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          pattern="[0-9]*\.?[0-9]*"
                          value={
                            catCommDrafts[cat.id] !== undefined
                              ? catCommDrafts[cat.id]
                              : String(cat.commissionPct)
                          }
                          onFocus={(e) => e.currentTarget.select()}
                          onClick={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw !== '' && !/^\d*\.?\d*$/.test(raw)) return;
                            setCatCommDrafts((prev) => ({ ...prev, [cat.id]: raw }));
                            if (raw.trim() === '') return;
                            const num = Number(raw);
                            if (Number.isFinite(num) && num >= 0 && num <= 100) {
                              updateDraftCategory(cat.id, (c) => ({
                                ...c,
                                commissionPct: Math.round(num * 100) / 100,
                              }));
                            }
                          }}
                          className="w-full bg-amber-50 border-2 border-amber-400 rounded-lg px-2.5 py-1.5 text-orange-700 font-extrabold tabular-nums focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 focus:bg-emerald-50/40 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCatCommDrafts((prev) => ({ ...prev, [cat.id]: '0' }));
                            updateDraftCategory(cat.id, (c) => ({ ...c, commissionPct: 0 }));
                            onNotify('Commission Set To 0%');
                          }}
                          className="px-1.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-[10px] font-extrabold cursor-pointer shrink-0"
                        >
                          0%
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCatCommDrafts((prev) => ({ ...prev, [cat.id]: '' }));
                          }}
                          className="px-1.5 py-1.5 rounded-lg bg-slate-500 hover:bg-slate-600 text-white text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCatCommDrafts((prev) => ({ ...prev, [cat.id]: '25' }));
                            updateDraftCategory(cat.id, (c) => ({ ...c, commissionPct: 25 }));
                            onNotify('Commission Set To 25%');
                          }}
                          className="px-1.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[10px] font-extrabold cursor-pointer shrink-0"
                        >
                          25%
                        </button>
                      </div>
                      {catCommDrafts[cat.id] !== undefined && catCommDrafts[cat.id].trim() === '' ? (
                        <div className="text-[10px] font-bold text-[#EF4444]">
                          Please Enter Commission % or 0
                        </div>
                      ) : cat.commissionPct === 0 ? (
                        <div className="text-[10px] font-extrabold text-[#16A34A]">
                          Commission 0% - No Commission
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                {/* Area — City + Area Select from Map */}
                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-900 break-words whitespace-normal">
                      <span className="text-slate-600 font-semibold">Operating Area:</span>{' '}
                      <span className="font-bold text-slate-950">{cat.city}</span> ·{' '}
                      <span className="font-semibold text-orange-700">{cat.area}</span>
                      {typeof cat.mapLat === 'number' && typeof cat.mapLng === 'number' && (
                        <span className="block text-[10px] font-mono text-emerald-700 font-semibold mt-0.5">
                          Map Pin: {cat.mapLat.toFixed(4)}, {cat.mapLng.toFixed(4)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setMapModalTarget({ kind: 'category', catId: cat.id })}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[15px]">map</span>
                      <span>Select from Map</span>
                    </button>
                  </div>
                </div>

                {/* Inline ADD MORE VEHICLES Form */}
                {isAddVehicleOpen && (
                  <div className="rounded-xl bg-blue-50 border border-blue-300 p-3 space-y-2">
                    <div className="text-xs font-bold text-slate-950">
                      Add More Vehicles to {cat.name}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newVehicleInput[cat.id] ?? ''}
                        onChange={(e) =>
                          setNewVehicleInput((prev) => ({ ...prev, [cat.id]: e.target.value }))
                        }
                        placeholder="Enter model name(s), e.g. Honda Pridor, Yamaha FZ"
                        className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddVehicleToCategory(cat.id)}
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                        >
                          Add Vehicle
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddVehicleOpenId(null)}
                          className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Action Bar: ADD MORE VEHICLES + SAVE */}
              <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setAddVehicleOpenId(isAddVehicleOpen ? null : cat.id)
                  }
                  className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">
                    add_circle
                  </span>
                  <span>ADD MORE VEHICLES</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveSingleCategory(cat.id)}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]">save</span>
                  <span>SAVE</span>
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Full-Screen Image Zoom Modal */}
      <FullScreenPhotoZoomModal
        photoUrl={zoomPhoto?.url ?? null}
        title={zoomPhoto?.title}
        onClose={() => setZoomPhoto(null)}
      />

      {/* City + Area Select from Map Modal */}
      <AdminAreaMapModal
        isOpen={Boolean(mapModalTarget)}
        initialCity={
          mapModalTarget?.kind === 'category'
            ? draftCategories.find((c) => c.id === mapModalTarget.catId)?.city ?? 'Dubai'
            : newCatCity
        }
        initialArea={
          mapModalTarget?.kind === 'category'
            ? draftCategories.find((c) => c.id === mapModalTarget.catId)?.area ?? 'Downtown Dubai'
            : newCatArea
        }
        initialLat={
          mapModalTarget?.kind === 'category'
            ? draftCategories.find((c) => c.id === mapModalTarget.catId)?.mapLat ?? 25.2048
            : newCatLat
        }
        initialLng={
          mapModalTarget?.kind === 'category'
            ? draftCategories.find((c) => c.id === mapModalTarget.catId)?.mapLng ?? 55.2708
            : newCatLng
        }
        adminAreas={panel.areas}
        onClose={() => setMapModalTarget(null)}
        onApply={({ city, area, lat, lng }) => {
          if (mapModalTarget?.kind === 'new') {
            setNewCatCity(city);
            setNewCatArea(area);
            setNewCatLat(lat);
            setNewCatLng(lng);
            onNotify(`Area selected: ${city} · ${area}`);
          } else if (mapModalTarget?.kind === 'category') {
            const catId = mapModalTarget.catId;
            updateDraftCategory(catId, (c) => ({
              ...c,
              city,
              area,
              mapLat: lat,
              mapLng: lng,
            }));
            onNotify(`Updated map area to ${city} · ${area} (Click SAVE on category card to confirm).`);
          }
        }}
      />
    </div>
  );
}
