import React, { useEffect, useMemo, useState } from 'react';
import {
  AutoManualMode,
  getServiceControlModes,
  setAllServicesControlMode,
  setServiceControlMode,
  type EightServiceKey,
  type SuperAdminPanelState,
} from '../../utils/adminPanelStore';
import {
  clampServiceRadiusKm,
  DEFAULT_GLOBAL_RADIUS_KM,
  DEFAULT_SERVICE_RADIUS_KM,
  hydrateServiceRadiusFromServer,
  updateAllServiceRadiusKm,
  updateGlobalServiceRadiusKm,
  updateServiceRadiusKm,
  useZoneControl,
  ZONE_SERVICE_IDS,
  ZONE_SERVICE_META,
  type ZoneServiceId,
} from '../../utils/zoneControlStore';

interface AdminSectionKmRangeProps {
  panel: SuperAdminPanelState;
  onNotify: (msg: string) => void;
  onJumpToSection?: (tab: string) => void;
}

const QUICK_KM_PRESETS = [5, 10, 20, 50, 100, 250];

export const AdminSectionKmRange: React.FC<AdminSectionKmRangeProps> = ({
  panel,
  onNotify,
  onJumpToSection,
}) => {
  const zoneState = useZoneControl();
  const [drafts, setDrafts] = useState<Partial<Record<ZoneServiceId, string>>>({});
  const [bulkKmInput, setBulkKmInput] = useState<string>(() =>
    String(zoneState.maxServiceRadiusKm ?? DEFAULT_GLOBAL_RADIUS_KM)
  );

  useEffect(() => {
    void hydrateServiceRadiusFromServer();
  }, []);

  const partnerCountsByService = useMemo(() => {
    const counts: Record<ZoneServiceId, { total: number; online: number }> = {
      eats: { total: 0, online: 0 },
      mart: { total: 0, online: 0 },
      spa: { total: 0, online: 0 },
      marketplace: { total: 0, online: 0 },
      taxi: { total: 0, online: 0 },
      delivery: { total: 0, online: 0 },
      homeservices: { total: 0, online: 0 },
      drive: { total: 0, online: 0 },
    };
    for (const p of panel.providers) {
      const orig = String(p.originalServiceId || '').toLowerCase();
      const sid = String(p.serviceId || '').toLowerCase();
      let bucket: ZoneServiceId = 'eats';
      if (orig === 'taxi' || sid === 'taxi') bucket = 'taxi';
      else if (orig === 'delivery' || sid === 'delivery') bucket = 'delivery';
      else if (ZONE_SERVICE_IDS.includes(sid as ZoneServiceId)) bucket = sid as ZoneServiceId;
      counts[bucket].total += 1;
      if (p.online && p.status === 'approved') counts[bucket].online += 1;
    }
    return counts;
  }, [panel.providers]);

  const handleSaveSingle = (svcId: ZoneServiceId, label: string, overrideKm?: number) => {
    const current =
      zoneState.serviceRadiusKm[svcId] ?? DEFAULT_SERVICE_RADIUS_KM[svcId] ?? DEFAULT_GLOBAL_RADIUS_KM;
    const raw = overrideKm !== undefined ? overrideKm : drafts[svcId] ?? current;
    const nextKm = clampServiceRadiusKm(raw, current);
    updateServiceRadiusKm(svcId, nextKm);
    setDrafts((prev) => ({ ...prev, [svcId]: String(nextKm) }));
    onNotify(
      `${label} KM range updated to ${nextKm} KM — Customer ordering & Partner receiving enforced within ${nextKm} KM.`
    );
  };

  const handleSaveAll = () => {
    const payload: Partial<Record<ZoneServiceId, number>> = {};
    const nextDrafts: Partial<Record<ZoneServiceId, string>> = {};
    for (const meta of ZONE_SERVICE_META) {
      const current =
        zoneState.serviceRadiusKm[meta.id] ??
        DEFAULT_SERVICE_RADIUS_KM[meta.id] ??
        DEFAULT_GLOBAL_RADIUS_KM;
      const safeKm = clampServiceRadiusKm(drafts[meta.id] ?? current, current);
      payload[meta.id] = safeKm;
      nextDrafts[meta.id] = String(safeKm);
    }
    const maxKm = Math.max(...Object.values(payload).map((v) => Number(v) || 0), DEFAULT_GLOBAL_RADIUS_KM);
    updateAllServiceRadiusKm(payload, { maxServiceRadiusKm: maxKm });
    setDrafts(nextDrafts);
    onNotify('All 8 Services Kilometer Ranges saved and synced live to Firestore!');
  };

  const handleApplyBulkAll = () => {
    const safeBulk = clampServiceRadiusKm(bulkKmInput, DEFAULT_GLOBAL_RADIUS_KM);
    const nextDrafts: Partial<Record<ZoneServiceId, string>> = {};
    for (const meta of ZONE_SERVICE_META) {
      nextDrafts[meta.id] = String(safeBulk);
    }
    updateGlobalServiceRadiusKm(safeBulk);
    setDrafts(nextDrafts);
    setBulkKmInput(String(safeBulk));
    onNotify(`Global Service Range updated to ${safeBulk} KM across all 8 services in Firestore!`);
  };

  const handleModeToggle = (svcId: ZoneServiceId, label: string, mode: AutoManualMode) => {
    setServiceControlMode(svcId as EightServiceKey, 'kmRangeMode', mode);
    onNotify(`${label} distance matching set to ${mode.toUpperCase()}.`);
  };

  const dirtyCount = ZONE_SERVICE_META.filter((m) => {
    const current =
      zoneState.serviceRadiusKm[m.id] ?? DEFAULT_SERVICE_RADIUS_KM[m.id] ?? DEFAULT_GLOBAL_RADIUS_KM;
    const draftVal = drafts[m.id];
    return draftVal !== undefined && String(current) !== String(clampServiceRadiusKm(draftVal, current));
  }).length;

  return (
    <div className="space-y-5">
      {/* Header & Global Controls */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0a122a] via-[#131d3d] to-[#1e293b] text-white p-5 shadow-md space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#ff6b00] text-white flex items-center justify-center shrink-0 shadow">
              <span className="material-symbols-outlined text-[24px]">radar</span>
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                Kilometer (KM) Range Control — All 8 Services
              </h2>
              <p className="text-xs text-slate-300 max-w-2xl">
                Har service ke liye Admin yahan se exact Kilometer range set kar sakta hai (1 KM se 5000 KM tak).
                Customer sirf isi KM range ke andar order kar sakega, aur Job Partner ko bhi sirf isi KM limit ke andar orders receive honge.
              </p>
            </div>
          </div>

          {onJumpToSection && (
            <button
              type="button"
              onClick={() => onJumpToSection('city-settings')}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">map</span>
              <span>Zone Map</span>
            </button>
          )}
        </div>

        {/* Global Bulk Set Bar */}
        <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-amber-300">Apply Same KM to All 8 Services:</span>
            <div className="inline-flex items-center gap-1.5 bg-white rounded-lg px-2 py-1 text-slate-900">
              <input
                type="number"
                min={1}
                max={5000}
                value={bulkKmInput}
                onChange={(e) => setBulkKmInput(e.target.value)}
                aria-label="Bulk KM for all 8 services"
                className="w-20 text-xs font-extrabold text-slate-950 bg-transparent focus:outline-none tabular-nums"
              />
              <span className="text-[11px] font-extrabold text-slate-500">KM</span>
            </div>
            <button
              type="button"
              onClick={handleApplyBulkAll}
              className="px-3 py-1.5 rounded-lg bg-[#ff6b00] hover:bg-[#e55f00] text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              Set All 8 Services
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('kmRangeMode', 'auto');
                onNotify('All 8 Services KM Range Mode set to AUTO.');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Auto
            </button>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('kmRangeMode', 'manual');
                onNotify('All 8 Services KM Range Mode set to MANUAL.');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer"
            >
              All 8 Manual
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              {dirtyCount > 0 ? `Save All (${dirtyCount} Edited)` : 'Save & Sync All 8'}
            </button>
          </div>
        </div>
      </section>

      {/* 8 Individual Service KM Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ZONE_SERVICE_META.map((svc, idx) => {
          const currentKm =
            zoneState.serviceRadiusKm[svc.id] ??
            DEFAULT_SERVICE_RADIUS_KM[svc.id] ??
            DEFAULT_GLOBAL_RADIUS_KM;
          const draftStr = drafts[svc.id] ?? String(currentKm);
          const draftNum = clampServiceRadiusKm(draftStr, currentKm);
          const isEdited = drafts[svc.id] !== undefined && draftNum !== currentKm;
          const modes = getServiceControlModes(panel, svc.id as EightServiceKey);
          const pStat = partnerCountsByService[svc.id];

          return (
            <div
              key={svc.id}
              className={`rounded-2xl bg-white border-2 p-4 flex flex-col justify-between gap-3.5 shadow-sm transition-all ${
                isEdited ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 hover:border-blue-300'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[20px]">{svc.icon}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Service #{idx + 1}
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-950 truncate">{svc.label}</h3>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-black tabular-nums shrink-0">
                    {currentKm} KM
                  </span>
                </div>

                <p className="text-[11px] text-slate-600 line-clamp-2">{svc.subtitle}</p>

                <div className="flex items-center justify-between text-[10.5px] font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-600">
                    Online Approved: <strong className="text-emerald-700">{pStat.online}</strong> / {pStat.total}
                  </span>
                  <span
                    className={`font-extrabold uppercase ${
                      modes.kmRangeMode === 'auto' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {modes.kmRangeMode}
                  </span>
                </div>
              </div>

              {/* KM Input + Stepper */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  Set Max Kilometer Range (1–5000 KM)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(1, draftNum - (draftNum > 50 ? 10 : 5));
                      setDrafts((prev) => ({ ...prev, [svc.id]: String(next) }));
                    }}
                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-sm flex items-center justify-center cursor-pointer shrink-0"
                    aria-label={`Decrease KM for ${svc.label}`}
                  >
                    -
                  </button>
                  <div className="flex-1 relative">
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={draftStr}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [svc.id]: e.target.value }))
                      }
                      aria-label={`${svc.label} KM range`}
                      className="w-full h-8 rounded-lg border border-slate-300 bg-white pl-2.5 pr-8 text-xs font-extrabold text-slate-950 tabular-nums focus:outline-none focus:border-blue-500"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-slate-400 pointer-events-none">
                      KM
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(5000, draftNum + (draftNum >= 50 ? 10 : 5));
                      setDrafts((prev) => ({ ...prev, [svc.id]: String(next) }));
                    }}
                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-sm flex items-center justify-center cursor-pointer shrink-0"
                    aria-label={`Increase KM for ${svc.label}`}
                  >
                    +
                  </button>
                </div>

                {/* Quick KM Preset Chips */}
                <div className="flex flex-wrap gap-1">
                  {QUICK_KM_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleSaveSingle(svc.id, svc.label, preset)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                        currentKm === preset
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-blue-50 hover:border-blue-300'
                      }`}
                    >
                      {preset}km
                    </button>
                  ))}
                </div>
              </div>

              {/* Save Button + Auto/Manual */}
              <div className="space-y-2 pt-1 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleModeToggle(svc.id, svc.label, 'auto')}
                    className={`py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                      modes.kmRangeMode === 'auto'
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    Auto Match
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeToggle(svc.id, svc.label, 'manual')}
                    className={`py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
                      modes.kmRangeMode === 'manual'
                        ? 'bg-amber-400 border-amber-500 text-slate-950'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50'
                    }`}
                  >
                    Manual
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveSingle(svc.id, svc.label)}
                  className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-[15px]">save</span>
                  <span>Save {svc.label} ({draftNum} KM)</span>
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
