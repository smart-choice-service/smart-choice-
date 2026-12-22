import React, { useMemo, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import {
  AutoManualMode,
  EIGHT_SERVICES_CATALOG,
  EightServiceKey,
  getServiceControlModes,
  runSixHourAutoApproveSweepNow,
  ServiceControlField,
  setAllServicesControlMode,
  setAutoApproveDocs6HoursEnabled,
  setServiceControlMode,
  SuperAdminPanelState,
  useAutoApproveDocs6Hours,
} from '../../utils/adminPanelStore';
import { updateDeliveryAdminSettings, useDeliveryBoyStore } from '../../utils/deliveryBoyStore';
import {
  CommissionServiceKey,
  CommissionTypeOption,
  getCommissionSettingForService,
  sanitizeVatPct,
  updateCommissionSettingForService,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import {
  resolveTaxiRatesForCountry,
  updateTaxiVatPct,
  useTaxiFleetRates,
} from '../../utils/taxiAdminStore';
import { updateServiceRadiusKm, useZoneControl, ZoneServiceId } from '../../utils/zoneControlStore';

interface AdminEightServicesControlCenterProps {
  panel: SuperAdminPanelState;
  allowedSectionIds?: string[];
  onNotify: (msg: string) => void;
  onJumpToSection?: (
    section: 'commission-settings' | 'map-zones' | 'providers' | 'payments' | 'km-range'
  ) => void;
}

function AutoManualButtons({
  mode,
  onChange,
  compact = false,
}: {
  mode: AutoManualMode;
  onChange: (next: AutoManualMode) => void;
  compact?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        aria-pressed={mode === 'auto'}
        onClick={() => onChange('auto')}
        className={`${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'} rounded-lg font-extrabold border cursor-pointer transition-all flex items-center justify-center gap-1 ${
          mode === 'auto'
            ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
            : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50 hover:border-emerald-400'
        }`}
      >
        <span className="material-symbols-outlined text-[13px]">
          {mode === 'auto' ? 'check_circle' : 'bolt'}
        </span>
        <span>Auto</span>
      </button>
      <button
        type="button"
        aria-pressed={mode === 'manual'}
        onClick={() => onChange('manual')}
        className={`${compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'} rounded-lg font-extrabold border cursor-pointer transition-all flex items-center justify-center gap-1 ${
          mode === 'manual'
            ? 'bg-amber-500 border-amber-600 text-slate-950 shadow-xs'
            : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50 hover:border-amber-400'
        }`}
      >
        <span className="material-symbols-outlined text-[13px]">
          {mode === 'manual' ? 'check_circle' : 'tune'}
        </span>
        <span>Manual</span>
      </button>
    </div>
  );
}

function BulkAutoManualBar({
  label,
  field,
  panel,
  onNotify,
}: {
  label: string;
  field: ServiceControlField;
  panel: SuperAdminPanelState;
  onNotify: (msg: string) => void;
}) {
  const autoCount = EIGHT_SERVICES_CATALOG.filter(
    (s) => getServiceControlModes(panel, s.id)[field] === 'auto'
  ).length;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] font-bold text-slate-600">
        {autoCount}/8 Auto · {8 - autoCount}/8 Manual
      </span>
      <button
        type="button"
        onClick={() => {
          setAllServicesControlMode(field, 'auto');
          onNotify(`${label}: All 8 Services set to AUTO.`);
        }}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
          autoCount === 8
            ? 'bg-emerald-600 border-emerald-700 text-white'
            : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
        }`}
      >
        All 8 Auto
      </button>
      <button
        type="button"
        onClick={() => {
          setAllServicesControlMode(field, 'manual');
          onNotify(`${label}: All 8 Services set to MANUAL.`);
        }}
        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer ${
          autoCount === 0
            ? 'bg-amber-500 border-amber-600 text-slate-950'
            : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
        }`}
      >
        All 8 Manual
      </button>
    </div>
  );
}

function matchesProviderService(providerServiceId: string, originalServiceId: string | undefined, target: EightServiceKey): boolean {
  const orig = (originalServiceId || '').toLowerCase();
  const sid = (providerServiceId || '').toLowerCase();
  if (target === 'taxi') return orig === 'taxi' || sid === 'taxi';
  if (target === 'delivery') return orig === 'delivery' || sid === 'delivery';
  if (orig === 'taxi' || orig === 'delivery') return false;
  return sid === target;
}

export const AdminEightServicesControlCenter: React.FC<AdminEightServicesControlCenterProps> = ({
  panel,
  allowedSectionIds,
  onNotify,
  onJumpToSection,
}) => {
  const { selectedCountry } = useGlobalCurrency();
  const finance = useServiceFinance();
  const zoneState = useZoneControl();
  const deliveryStore = useDeliveryBoyStore();
  const taxiRates = useTaxiFleetRates();
  const autoApprove6hEnabled = useAutoApproveDocs6Hours();
  const [sweepBusy, setSweepBusy] = useState(false);

  const allowedSet = allowedSectionIds ? new Set(allowedSectionIds) : null;
  const visibleServicesCatalog = useMemo(() => {
    if (!allowedSet) return EIGHT_SERVICES_CATALOG;
    return EIGHT_SERVICES_CATALOG.filter((svc) =>
      allowedSet.has(svc.id === 'delivery' ? 'delivery-boys' : svc.id)
    );
  }, [allowedSectionIds]);

  const [commDrafts, setCommDrafts] = useState<
    Partial<Record<EightServiceKey, { value: string; type: CommissionTypeOption }>>
  >({});
  const [vatDrafts, setVatDrafts] = useState<Partial<Record<EightServiceKey, string>>>({});
  const [kmDrafts, setKmDrafts] = useState<Partial<Record<EightServiceKey, string>>>({});

  const providerStatsByService = useMemo(() => {
    const map: Record<EightServiceKey, { total: number; pending: number; approved: number }> = {
      eats: { total: 0, pending: 0, approved: 0 },
      mart: { total: 0, pending: 0, approved: 0 },
      spa: { total: 0, pending: 0, approved: 0 },
      marketplace: { total: 0, pending: 0, approved: 0 },
      taxi: { total: 0, pending: 0, approved: 0 },
      delivery: { total: 0, pending: 0, approved: 0 },
      homeservices: { total: 0, pending: 0, approved: 0 },
      drive: { total: 0, pending: 0, approved: 0 },
    };
    for (const p of panel.providers) {
      for (const svc of EIGHT_SERVICES_CATALOG) {
        if (matchesProviderService(p.serviceId, p.originalServiceId, svc.id)) {
          map[svc.id].total += 1;
          if (p.status === 'approved') map[svc.id].approved += 1;
          if (p.status === 'pending' || p.status === 'more_docs_requested') {
            map[svc.id].pending += 1;
          }
          break;
        }
      }
    }
    return map;
  }, [panel.providers]);

  const handleModeChange = (
    svcId: EightServiceKey,
    svcLabel: string,
    field: ServiceControlField,
    sectionName: string,
    mode: AutoManualMode
  ) => {
    setServiceControlMode(svcId, field, mode);
    onNotify(`${svcLabel} ${sectionName} switched to ${mode.toUpperCase()}.`);
  };

  return (
    <div className="space-y-5">
      {/* SECTION 1: COMMISSION CONTROL (ALL 8 SERVICES SEPARATELY + AUTO / MANUAL) */}
      <section className="rounded-2xl bg-white border-2 border-orange-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-orange-600">percent</span>
              <span>1. Commission Control — All 8 Services (Auto / Manual)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Adjust commission rate separately for every service and choose Auto or Manual mode.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!allowedSet && (
              <BulkAutoManualBar
                label="Commission"
                field="commissionMode"
                panel={panel}
                onNotify={onNotify}
              />
            )}
            {onJumpToSection && (!allowedSet || allowedSet.has('commission-settings')) && (
              <button
                type="button"
                onClick={() => onJumpToSection('commission-settings')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer hover:bg-black"
              >
                Full Commission Page
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleServicesCatalog.map((svc, idx) => {
            const modes = getServiceControlModes(panel, svc.id);
            const setting = getCommissionSettingForService(svc.id as CommissionServiceKey, finance);
            const draft = commDrafts[svc.id] ?? {
              value: String(setting.commissionValue),
              type: setting.commissionType,
            };
            const numericVal = Math.max(0, Number(draft.value) || 0);
            const currentVatPct =
              svc.id === 'taxi'
                ? sanitizeVatPct(
                    resolveTaxiRatesForCountry(
                      taxiRates,
                      selectedCountry.code,
                      selectedCountry.currency
                    ).vatPct,
                    0
                  )
                : svc.id === 'delivery'
                  ? sanitizeVatPct(finance.commissionConfigs?.delivery?.vatPct, 0)
                  : sanitizeVatPct(finance.rules[svc.id]?.vatPct, 5);
            const draftVatStr = vatDrafts[svc.id] ?? String(currentVatPct);
            const numericVat = sanitizeVatPct(draftVatStr, currentVatPct);

            return (
              <div
                key={`comm-8-${svc.id}`}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[16px]">{svc.icon}</span>
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-950 truncate">
                        {idx + 1}. {svc.label}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600">
                        Fee:{' '}
                        <strong className="text-orange-700">
                          {setting.commissionType === 'percentage'
                            ? `${setting.commissionValue}%`
                            : `${selectedCountry.currency} ${setting.commissionValue}`}
                        </strong>
                        {' · '}
                        VAT: <strong className="text-amber-800">{currentVatPct}%</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`${svc.label} Commission Type`}
                      value={draft.type}
                      onChange={(e) =>
                        setCommDrafts((prev) => ({
                          ...prev,
                          [svc.id]: { ...draft, type: e.target.value as CommissionTypeOption },
                        }))
                      }
                      className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-900"
                    >
                      <option value="percentage">%</option>
                      <option value="fixed">Fixed</option>
                    </select>
                    <input
                      aria-label={`${svc.label} Commission Value`}
                      type="number"
                      min={0}
                      max={draft.type === 'percentage' ? 95 : 100000}
                      step={0.5}
                      value={draft.value}
                      onChange={(e) =>
                        setCommDrafts((prev) => ({
                          ...prev,
                          [svc.id]: { ...draft, value: e.target.value },
                        }))
                      }
                      className="w-full min-w-0 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-extrabold text-slate-950 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateCommissionSettingForService(svc.id as CommissionServiceKey, {
                          commissionType: draft.type,
                          commissionValue: numericVal,
                          vatPct: numericVat,
                          active: true,
                        });
                        if (svc.id === 'taxi') {
                          updateTaxiVatPct(numericVat, selectedCountry.code);
                        }
                        if (svc.id === 'drive') {
                          void fetch('/api/admin/settings', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              ...(draft.type === 'percentage' ? { commissionPct: numericVal } : {}),
                              masterConfig: { vatPct: numericVat },
                            }),
                          }).catch(() => {});
                        }
                        if (svc.id === 'delivery') {
                          updateDeliveryAdminSettings({
                            commissionType: draft.type,
                            commissionValue: numericVal,
                          });
                        }
                        onNotify(
                          `${svc.label} saved: ${
                            draft.type === 'percentage'
                              ? `${numericVal}%`
                              : `${selectedCountry.currency} ${numericVal}`
                          } · VAT ${numericVat}%`
                        );
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-black text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold text-amber-900 bg-amber-100 border border-amber-200 px-2 py-1 rounded-lg shrink-0">
                      VAT %
                    </span>
                    <input
                      aria-label={`${svc.label} VAT Percentage`}
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={draftVatStr}
                      onChange={(e) =>
                        setVatDrafts((prev) => ({
                          ...prev,
                          [svc.id]: e.target.value,
                        }))
                      }
                      className="w-full min-w-0 bg-white border border-amber-300 rounded-lg px-2 py-1 text-xs font-extrabold text-slate-950 tabular-nums"
                    />
                  </div>
                </div>

                <AutoManualButtons
                  compact
                  mode={modes.commissionMode}
                  onChange={(next) =>
                    handleModeChange(svc.id, svc.label, 'commissionMode', 'Commission', next)
                  }
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: APPROVAL DOCUMENTS CONTROL (ALL 8 SERVICES SEPARATELY + AUTO / MANUAL) */}
      <section className="rounded-2xl bg-white border-2 border-emerald-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-emerald-600">
                verified_user
              </span>
              <span>2. Approval Documents Control — All 8 Services (Auto / Manual)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Control document verification separately for each of the 8 services (Auto instant KYC vs Manual admin approval).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BulkAutoManualBar
              label="Approval Documents"
              field="approvalDocsMode"
              panel={panel}
              onNotify={onNotify}
            />
            {onJumpToSection && (
              <button
                type="button"
                onClick={() => onJumpToSection('providers')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer hover:bg-black"
              >
                Inspect Documents
              </button>
            )}
          </div>
        </div>

        {/* 6-Hour Automatic Document Approval Toggle & Immediate Sweep Controls */}
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="text-xs font-extrabold text-slate-950 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-emerald-700">schedule</span>
              <span>
                Auto-Approve Pending Customer &amp; Partner Docs After 6 Hours:{' '}
                <strong className={autoApprove6hEnabled ? 'text-emerald-700' : 'text-amber-800'}>
                  {autoApprove6hEnabled ? 'ON' : 'OFF'}
                </strong>
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              Pending registrations &amp; uploaded KYC documents automatically verify after 6 hours when enabled.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !autoApprove6hEnabled;
                setAutoApproveDocs6HoursEnabled(next);
                onNotify(
                  next
                    ? '6-Hour Auto-Approve Docs turned ON ✅'
                    : '6-Hour Auto-Approve Docs turned OFF'
                );
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer ${
                autoApprove6hEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-900'
              }`}
            >
              6h Auto-Approve: {autoApprove6hEnabled ? 'ON ✓' : 'OFF'}
            </button>
            <button
              type="button"
              disabled={sweepBusy}
              onClick={async () => {
                setSweepBusy(true);
                try {
                  const res = await runSixHourAutoApproveSweepNow({ forceIncludeRecent: true });
                  onNotify(
                    res.totalApproved > 0
                      ? `Auto-Approved ${res.approvedPartners} Partner(s) & ${res.approvedCustomers} Customer(s) ✅`
                      : 'All pending 6h+ documents are already approved ✓'
                  );
                } finally {
                  setSweepBusy(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
            >
              {sweepBusy ? 'Running...' : 'Auto-Approve Pending Docs Now'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleServicesCatalog.map((svc, idx) => {
            const modes = getServiceControlModes(panel, svc.id);
            const stat = providerStatsByService[svc.id];
            return (
              <div
                key={`docs-8-${svc.id}`}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[16px]">{svc.icon}</span>
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-950 truncate">
                        {idx + 1}. {svc.label}
                      </div>
                      <div className="text-[10px] font-semibold text-slate-600">
                        Partners: {stat.total} · Pending:{' '}
                        <strong className={stat.pending > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                          {stat.pending}
                        </strong>
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 ${
                      modes.approvalDocsMode === 'auto'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {modes.approvalDocsMode}
                  </span>
                </div>

                <AutoManualButtons
                  compact
                  mode={modes.approvalDocsMode}
                  onChange={(next) =>
                    handleModeChange(
                      svc.id,
                      svc.label,
                      'approvalDocsMode',
                      'Approval Documents',
                      next
                    )
                  }
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: KILOMETER RANGE ADJUSTMENT (ALL 8 SERVICES SEPARATELY + AUTO / MANUAL) */}
      <section className="rounded-2xl bg-white border-2 border-blue-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-blue-600">
                radar
              </span>
              <span>3. Kilometer Range Adjustment — All 8 Services (Auto / Manual)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Set the operating KM radius for each service independently and toggle Auto vs Manual distance control.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!allowedSet && (
              <BulkAutoManualBar
                label="Kilometer Range"
                field="kmRangeMode"
                panel={panel}
                onNotify={onNotify}
              />
            )}
            {onJumpToSection && (!allowedSet || allowedSet.has('km-range')) && (
              <button
                type="button"
                onClick={() => onJumpToSection('km-range')}
                className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer hover:bg-blue-700"
              >
                Open Dedicated KM Section
              </button>
            )}
            {onJumpToSection && (!allowedSet || allowedSet.has('city-settings')) && (
              <button
                type="button"
                onClick={() => onJumpToSection('map-zones')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer hover:bg-black"
              >
                Live Map &amp; Zones
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleServicesCatalog.map((svc, idx) => {
            const modes = getServiceControlModes(panel, svc.id);
            const currentKm = zoneState.serviceRadiusKm[svc.id as ZoneServiceId] ?? 100;
            const draftKm = kmDrafts[svc.id] ?? String(currentKm);
            const nextKm = Math.max(1, Math.min(5000, Math.round(Number(draftKm) || currentKm)));

            return (
              <div
                key={`km-8-${svc.id}`}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[16px]">{svc.icon}</span>
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 truncate">
                      {idx + 1}. {svc.label}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-600">
                      Active Limit: <strong className="text-blue-700">{currentKm} KM</strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={draftKm}
                    onChange={(e) =>
                      setKmDrafts((prev) => ({ ...prev, [svc.id]: e.target.value }))
                    }
                    className="w-full min-w-0 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-extrabold text-slate-950 tabular-nums"
                  />
                  <span className="text-[11px] font-bold text-slate-600 shrink-0">KM</span>
                  <button
                    type="button"
                    onClick={() => {
                      updateServiceRadiusKm(svc.id as ZoneServiceId, nextKm);
                      setKmDrafts((prev) => ({ ...prev, [svc.id]: String(nextKm) }));
                      onNotify(`${svc.label} Kilometer Range updated to ${nextKm} KM.`);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                </div>

                <AutoManualButtons
                  compact
                  mode={modes.kmRangeMode}
                  onChange={(next) =>
                    handleModeChange(svc.id, svc.label, 'kmRangeMode', 'Kilometer Range', next)
                  }
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 4: PAYMENT & PAYOUT CONTROL (ALL 8 SERVICES SEPARATELY + AUTO / MANUAL) */}
      <section className="rounded-2xl bg-white border-2 border-purple-300 shadow-sm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-purple-600">
                payments
              </span>
              <span>4. Payment &amp; Payout Control — All 8 Services (Auto / Manual)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Manage settlement mode per service separately (Auto Instant Settlement vs Manual Admin Release).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BulkAutoManualBar
              label="Payment & Payout"
              field="paymentMode"
              panel={panel}
              onNotify={onNotify}
            />
            {onJumpToSection && (!allowedSet || allowedSet.has('payments')) && (
              <button
                type="button"
                onClick={() => onJumpToSection('payments')}
                className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer hover:bg-black"
              >
                Open Payment Settings
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleServicesCatalog.map((svc, idx) => {
            const modes = getServiceControlModes(panel, svc.id);
            let scheduleSummary = 'Weekly Bank / Wallet Payout';
            let vatLabel = '5% VAT';
            if (svc.id === 'taxi') {
              const tRates = resolveTaxiRatesForCountry(
                taxiRates,
                selectedCountry.code,
                selectedCountry.currency
              );
              vatLabel = `${sanitizeVatPct(tRates.vatPct, 0)}% VAT`;
              scheduleSummary = 'Ride Wallet · Card / Cash';
            } else if (svc.id === 'delivery') {
              vatLabel = `${sanitizeVatPct(finance.commissionConfigs?.delivery?.vatPct, 0)}% VAT`;
              scheduleSummary = `Cash Limit ${selectedCountry.currency} ${deliveryStore.settings.cashLimit}`;
            } else {
              const r = finance.rules[svc.id];
              vatLabel = `${sanitizeVatPct(r?.vatPct, 5)}% VAT`;
              scheduleSummary = r?.payoutScheduleLabel || scheduleSummary;
            }

            return (
              <div
                key={`pay-8-${svc.id}`}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-[16px]">{svc.icon}</span>
                      </span>
                      <div className="text-xs font-extrabold text-slate-950 truncate">
                        {idx + 1}. {svc.label}
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black shrink-0">
                      {vatLabel}
                    </span>
                  </div>
                  <div className="text-[10px] font-semibold text-slate-600 truncate">
                    {scheduleSummary}
                  </div>
                </div>

                <AutoManualButtons
                  compact
                  mode={modes.paymentMode}
                  onChange={(next) =>
                    handleModeChange(svc.id, svc.label, 'paymentMode', 'Payment', next)
                  }
                />
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
