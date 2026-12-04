import { useEffect, useRef, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import {
  AutoManualMode,
  EightServiceKey,
  getServiceControlModes,
  setAllServicesControlMode,
  setServiceControlMode,
  updateAdminReferralAmounts,
  useAdminReferralAmounts,
  useSuperAdminPanel,
} from '../../utils/adminPanelStore';
import { updateDeliveryAdminSettings } from '../../utils/deliveryBoyStore';
import {
  ALL_COMMISSION_SERVICE_KEYS,
  calculateCommissionSplitFromSetting,
  type CommissionServiceKey,
  type CommissionTypeOption,
  getAllCommissionSettings,
  type ServiceCommissionSetting,
  updateCommissionSettingForService,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';

interface AdminCommissionSettingsSectionProps {
  isAdmin: boolean;
  onNotify: (msg: string) => void;
}

interface DraftCommissionRow {
  commissionType: CommissionTypeOption;
  commissionValue: string;
  minCommission: string;
  active: boolean;
}

const SERVICE_META: Record<
  CommissionServiceKey,
  { number: number; icon: string; badgeClass: string; subtitle: string }
> = {
  eats: {
    number: 1,
    icon: 'restaurant',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
    subtitle: 'Food Delivery Orders & Restaurant Payouts',
  },
  mart: {
    number: 2,
    icon: 'shopping_cart',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    subtitle: 'Grocery & Supermart Orders',
  },
  spa: {
    number: 3,
    icon: 'spa',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    subtitle: 'SPA Center & Home Bookings',
  },
  marketplace: {
    number: 4,
    icon: 'storefront',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    subtitle: 'Marketplace Sellers & Product Orders',
  },
  taxi: {
    number: 5,
    icon: 'local_taxi',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    subtitle: 'Taxi Service & Captain Rides',
  },
  delivery: {
    number: 6,
    icon: 'two_wheeler',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    subtitle: 'Delivery Boy Riders & Parcel Fleet',
  },
  homeservices: {
    number: 7,
    icon: 'home_repair_service',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    subtitle: 'Home Maintenance, Plumber, AC & Cleaning',
  },
  drive: {
    number: 8,
    icon: 'directions_car',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-300',
    subtitle: 'Smart Drive Chauffeur & Car Rentals',
  },
};

export function AdminCommissionSettingsSection({
  isAdmin,
  onNotify,
}: AdminCommissionSettingsSectionProps) {
  const finance = useServiceFinance();
  const { panel } = useSuperAdminPanel();
  const { formatPrice, selectedCurrency } = useGlobalCurrency();

  const buildDraftMap = (
    settings: ServiceCommissionSetting[]
  ): Record<CommissionServiceKey, DraftCommissionRow> => {
    const map = {} as Record<CommissionServiceKey, DraftCommissionRow>;
    for (const s of settings) {
      map[s.serviceKey] = {
        commissionType: s.commissionType,
        commissionValue: String(s.commissionValue),
        minCommission: String(s.minCommission),
        active: s.active,
      };
    }
    return map;
  };

  const buildRowSig = (s: ServiceCommissionSetting): string =>
    `${s.commissionType}|${s.commissionValue}|${s.minCommission}|${s.active}`;

  const [drafts, setDrafts] = useState<Record<CommissionServiceKey, DraftCommissionRow>>(() =>
    buildDraftMap(getAllCommissionSettings(finance))
  );
  const dirtyRowsRef = useRef<Partial<Record<CommissionServiceKey, boolean>>>({});
  const lastSyncedRowsRef = useRef<Partial<Record<CommissionServiceKey, string>>>(
    Object.fromEntries(
      getAllCommissionSettings(finance).map((s) => [s.serviceKey, buildRowSig(s)])
    ) as Partial<Record<CommissionServiceKey, string>>
  );
  const [savedToastKey, setSavedToastKey] = useState<CommissionServiceKey | null>(null);
  const referralAmounts = useAdminReferralAmounts();
  const [custRefDraft, setCustRefDraft] = useState(() => String(referralAmounts.customerAmount));
  const [partRefDraft, setPartRefDraft] = useState(() => String(referralAmounts.partnerAmount));
  const [welcomeRefDraft, setWelcomeRefDraft] = useState(() =>
    String(referralAmounts.customerWelcomeAmount)
  );
  const referralDirtyRef = useRef<boolean>(false);
  const [refSavedFlash, setRefSavedFlash] = useState(false);

  // Lazy-load / Pagination for Commission Settings cards (no auto-refresh)
  const COMMISSION_PAGE_SIZE = 4;
  const [commissionPage, setCommissionPage] = useState(1);
  const toastTimerRef = useRef<number | null>(null);
  const refFlashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (refFlashTimerRef.current !== null) {
        window.clearTimeout(refFlashTimerRef.current);
        refFlashTimerRef.current = null;
      }
    };
  }, []);

  const handleManualRefreshCommissionSettings = () => {
    const latestSettings = getAllCommissionSettings(finance);
    dirtyRowsRef.current = {};
    lastSyncedRowsRef.current = Object.fromEntries(
      latestSettings.map((s) => [s.serviceKey, buildRowSig(s)])
    ) as Partial<Record<CommissionServiceKey, string>>;
    setDrafts(buildDraftMap(latestSettings));
    referralDirtyRef.current = false;
    setCustRefDraft(String(referralAmounts.customerAmount));
    setPartRefDraft(String(referralAmounts.partnerAmount));
    setWelcomeRefDraft(String(referralAmounts.customerWelcomeAmount));
    onNotify('Commission Settings refreshed.');
  };

  if (!isAdmin) {
    return (
      <section className="rounded-2xl bg-white border border-rose-200 p-8 text-center space-y-2 shadow-sm">
        <span className="material-symbols-outlined text-4xl text-rose-500">lock</span>
        <h3 className="text-base font-extrabold text-slate-950">Admin Access Only</h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Commission Settings can only be viewed and updated by authorized Admin accounts.
        </p>
      </section>
    );
  }

  const updateDraftField = (
    key: CommissionServiceKey,
    patch: Partial<DraftCommissionRow>
  ) => {
    dirtyRowsRef.current[key] = true;
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
      },
    }));
  };

  const handleSaveRow = (key: CommissionServiceKey, serviceName: string) => {
    const row = drafts[key];
    if (!row) return;
    const val = Math.max(0, Number(row.commissionValue) || 0);
    const minVal = Math.max(0, Number(row.minCommission) || 0);

    if (row.commissionType === 'percentage' && val > 95) {
      onNotify('Percentage commission cannot exceed 95%.');
      return;
    }

    updateCommissionSettingForService(key, {
      commissionType: row.commissionType,
      commissionValue: val,
      minCommission: minVal,
      active: row.active,
    });

    if (key === 'delivery') {
      updateDeliveryAdminSettings({
        commissionType: row.commissionType,
        commissionValue: row.active ? val : 0,
      });
    }

    dirtyRowsRef.current[key] = false;
    lastSyncedRowsRef.current[key] = `${row.commissionType}|${val}|${minVal}|${row.active}`;
    setDrafts((prev) => ({
      ...prev,
      [key]: {
        commissionType: row.commissionType,
        commissionValue: String(val),
        minCommission: String(minVal),
        active: row.active,
      },
    }));

    setSavedToastKey(key);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setSavedToastKey((prev) => (prev === key ? null : prev));
      toastTimerRef.current = null;
    }, 2000);

    onNotify(
      `Saved ${serviceName} Commission: ${
        row.active
          ? row.commissionType === 'percentage'
            ? `${val}%`
            : `${val} ${selectedCurrency || 'AED'}`
          : 'Inactive (0%)'
      }`
    );
  };

  const settingsList = getAllCommissionSettings(finance);
  const autoCommissionCount = ALL_COMMISSION_SERVICE_KEYS.filter(
    (k) => getServiceControlModes(panel, k as EightServiceKey).commissionMode === 'auto'
  ).length;
  const totalCommissionPages = Math.max(
    1,
    Math.ceil(ALL_COMMISSION_SERVICE_KEYS.length / COMMISSION_PAGE_SIZE)
  );
  const safeCommissionPage = Math.min(commissionPage, totalCommissionPages);
  const pagedServiceKeys = ALL_COMMISSION_SERVICE_KEYS.slice(
    (safeCommissionPage - 1) * COMMISSION_PAGE_SIZE,
    safeCommissionPage * COMMISSION_PAGE_SIZE
  );

  return (
    <section className="space-y-4">
      {/* Header Banner */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-[22px] text-orange-600">percent</span>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
              Commission Settings — All 8 Services (Admin Only)
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-black uppercase">
              Backend Auto-Deduct
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Configure Percentage (%) or Fixed Amount ({selectedCurrency || 'AED'}) commission and Auto / Manual mode separately for each of the 8 services.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 border border-slate-200 p-1">
            <span className="px-2 text-[11px] font-bold text-slate-700">
              Mode ({autoCommissionCount}/8 Auto):
            </span>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('commissionMode', 'auto');
                onNotify('All 8 Services Commission Mode set to AUTO.');
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                autoCommissionCount === 8
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-50'
              }`}
            >
              All Auto
            </button>
            <button
              type="button"
              onClick={() => {
                setAllServicesControlMode('commissionMode', 'manual');
                onNotify('All 8 Services Commission Mode set to MANUAL.');
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                autoCommissionCount === 0
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-white text-amber-900 border border-amber-300 hover:bg-amber-50'
              }`}
            >
              All Manual
            </button>
          </div>
          <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2 text-[11px] font-bold space-y-0.5">
            <div>Hidden Payment Flow:</div>
            <div className="text-amber-300">
              Customer Pays 100% → Company Wallet → Deduct Commission → Partner Receives Net
            </div>
          </div>
          <button
            type="button"
            onClick={handleManualRefreshCommissionSettings}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px] text-orange-600">refresh</span>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Pagination Bar for Commission Settings */}
      <div className="rounded-2xl bg-white border border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-bold text-slate-700">
          Showing Services {(safeCommissionPage - 1) * COMMISSION_PAGE_SIZE + 1}–
          {Math.min(
            safeCommissionPage * COMMISSION_PAGE_SIZE,
            ALL_COMMISSION_SERVICE_KEYS.length
          )}{' '}
          of {ALL_COMMISSION_SERVICE_KEYS.length} (Page {safeCommissionPage} of {totalCommissionPages})
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeCommissionPage <= 1}
            onClick={() => setCommissionPage((p) => Math.max(1, p - 1))}
            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
          >
            Prev
          </button>
          {Array.from({ length: totalCommissionPages }, (_, i) => i + 1).map((pg) => (
            <button
              key={`comm-pg-${pg}`}
              type="button"
              onClick={() => setCommissionPage(pg)}
              className={`px-2.5 py-1 rounded-lg border font-extrabold cursor-pointer ${
                pg === safeCommissionPage
                  ? 'bg-orange-500 text-white border-orange-600'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              Services {pg === 1 ? '1–4' : '5–8'}
            </button>
          ))}
          <button
            type="button"
            disabled={safeCommissionPage >= totalCommissionPages}
            onClick={() => setCommissionPage((p) => Math.min(totalCommissionPages, p + 1))}
            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 font-bold text-slate-800 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>

      {/* Paginated Services Commission Settings Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {pagedServiceKeys.map((key) => {
          const setting = settingsList.find((s) => s.serviceKey === key);
          if (!setting) return null;
          const draft = drafts[key] || {
            commissionType: setting.commissionType,
            commissionValue: String(setting.commissionValue),
            minCommission: String(setting.minCommission),
            active: setting.active,
          };
          const meta = SERVICE_META[key];
          const commMode: AutoManualMode = getServiceControlModes(
            panel,
            key as EightServiceKey
          ).commissionMode;

          // Live preview on a 100 sample order
          const previewSplit = calculateCommissionSplitFromSetting(100, {
            commissionType: draft.commissionType,
            commissionValue: Math.max(0, Number(draft.commissionValue) || 0),
            minCommission: Math.max(0, Number(draft.minCommission) || 0),
            active: draft.active,
          });

          const isSavedFlash = savedToastKey === key;

          return (
            <article
              key={key}
              className={`rounded-2xl bg-white border-2 shadow-sm p-4 space-y-3.5 transition-colors ${
                draft.active ? 'border-slate-200' : 'border-rose-200 bg-rose-50/20'
              }`}
            >
              {/* Service Title + Auto/Manual + Active/Inactive Toggle */}
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <span className="material-symbols-outlined text-[20px]">{meta.icon}</span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase ${meta.badgeClass}`}
                      >
                        #{meta.number}
                      </span>
                      <h4 className="text-sm font-extrabold text-slate-950 truncate">
                        {setting.serviceName}
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">{meta.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setServiceControlMode(key as EightServiceKey, 'commissionMode', 'auto');
                        onNotify(`${setting.serviceName} Commission Mode: AUTO`);
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${
                        commMode === 'auto'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setServiceControlMode(key as EightServiceKey, 'commissionMode', 'manual');
                        onNotify(`${setting.serviceName} Commission Mode: MANUAL`);
                      }}
                      className={`px-2 py-1 rounded-md text-[11px] font-extrabold cursor-pointer ${
                        commMode === 'manual'
                          ? 'bg-amber-500 text-slate-950 shadow-xs'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      Manual
                    </button>
                  </div>

                  {/* Active / Inactive Toggle */}
                  <button
                    type="button"
                    onClick={() => updateDraftField(key, { active: !draft.active })}
                    className={`px-3 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer shrink-0 transition-colors ${
                      draft.active
                        ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-slate-200 hover:bg-slate-300 border-slate-300 text-slate-700'
                    }`}
                  >
                    {draft.active ? 'Active' : 'Inactive'}
                  </button>
                </div>
              </div>

              {/* Commission Controls Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                {/* Commission Type */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 block">
                    Commission Type
                  </label>
                  <div className="grid grid-cols-2 rounded-xl bg-slate-100 border border-slate-300 p-0.5">
                    <button
                      type="button"
                      onClick={() => updateDraftField(key, { commissionType: 'percentage' })}
                      className={`py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                        draft.commissionType === 'percentage'
                          ? 'bg-orange-500 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      % Pct
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDraftField(key, { commissionType: 'fixed' })}
                      className={`py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                        draft.commissionType === 'fixed'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Fixed {selectedCurrency || 'AED'}
                    </button>
                  </div>
                </div>

                {/* Commission Value */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 block">
                    Commission Value ({draft.commissionType === 'percentage' ? '%' : selectedCurrency || 'AED'})
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      max={draft.commissionType === 'percentage' ? 95 : undefined}
                      step="0.5"
                      value={draft.commissionValue}
                      onChange={(e) =>
                        updateDraftField(key, { commissionValue: e.target.value })
                      }
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 pr-10 text-xs font-extrabold text-slate-950 focus:border-orange-500 focus:outline-none tabular-nums"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-500">
                      {draft.commissionType === 'percentage' ? '%' : selectedCurrency || 'AED'}
                    </span>
                  </div>
                </div>

                {/* Minimum Commission */}
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-700 block">
                    Minimum Commission ({selectedCurrency || 'AED'})
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={draft.minCommission}
                      onChange={(e) =>
                        updateDraftField(key, { minCommission: e.target.value })
                      }
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 pr-10 text-xs font-extrabold text-slate-950 focus:border-orange-500 focus:outline-none tabular-nums"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-500">
                      {selectedCurrency || 'AED'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Live Hidden Commission Sample Calculation + Save Button */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] space-y-0.5">
                  <div className="font-bold text-slate-600">
                    Sample 100 {selectedCurrency || 'AED'} Order Breakdown ({commMode.toUpperCase()}):
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-extrabold tabular-nums">
                    <span className="text-slate-900">
                      Customer Pays: {formatPrice(previewSplit.totalAmount)}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-orange-700">
                      Admin Commission: {formatPrice(previewSplit.eatsCommissionAmount)}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-emerald-700">
                      Partner Wallet: {formatPrice(previewSplit.partnerEarningAmount)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSaveRow(key, setting.serviceName)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 shadow-xs ${
                    isSavedFlash
                      ? 'bg-emerald-600 text-white'
                      : 'bg-orange-500 hover:bg-orange-600 text-white'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">
                    {isSavedFlash ? 'check_circle' : 'save'}
                  </span>
                  <span>{isSavedFlash ? 'Updated!' : 'Save / Update'}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Customer & Partner Referral Bonus Amount Settings */}
      <article className="rounded-2xl bg-white border border-indigo-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-indigo-600">
                qr_code_2
              </span>
              <span>Referral Amount Settings (Customer &amp; Partner)</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Set separate custom referral bonus amounts for Customers and Partners across all Referral QR &amp; Scanner screens.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const saved = updateAdminReferralAmounts({
                customerAmount: Math.max(0, Number(custRefDraft) || 0),
                partnerAmount: Math.max(0, Number(partRefDraft) || 0),
                customerWelcomeAmount: Math.max(0, Number(welcomeRefDraft) || 0),
              });
              referralDirtyRef.current = false;
              setCustRefDraft(String(saved.customerAmount));
              setPartRefDraft(String(saved.partnerAmount));
              setWelcomeRefDraft(String(saved.customerWelcomeAmount));
              setRefSavedFlash(true);
              if (refFlashTimerRef.current !== null) {
                window.clearTimeout(refFlashTimerRef.current);
              }
              refFlashTimerRef.current = window.setTimeout(() => {
                setRefSavedFlash(false);
                refFlashTimerRef.current = null;
              }, 1800);
              onNotify(
                `Updated Referral Amounts — Customer: ${formatPrice(saved.customerAmount)} · Partner: ${formatPrice(saved.partnerAmount)} ✅`
              );
            }}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-colors inline-flex items-center gap-1.5 shadow-xs ${
              refSavedFlash
                ? 'bg-emerald-600 text-white'
                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">
              {refSavedFlash ? 'check_circle' : 'save'}
            </span>
            <span>{refSavedFlash ? 'Referral Saved!' : 'Save Referral Amounts'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              Customer Referral Amount ({selectedCurrency || 'AED'})
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={custRefDraft}
              onChange={(e) => {
                referralDirtyRef.current = true;
                setCustRefDraft(e.target.value);
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-950 focus:border-indigo-500 focus:outline-none tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              Partner Referral Amount ({selectedCurrency || 'AED'})
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={partRefDraft}
              onChange={(e) => {
                referralDirtyRef.current = true;
                setPartRefDraft(e.target.value);
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-950 focus:border-indigo-500 focus:outline-none tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
              Invited Customer Bonus ({selectedCurrency || 'AED'})
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={welcomeRefDraft}
              onChange={(e) => {
                referralDirtyRef.current = true;
                setWelcomeRefDraft(e.target.value);
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-extrabold text-slate-950 focus:border-indigo-500 focus:outline-none tabular-nums"
            />
          </div>
        </div>
      </article>
    </section>
  );
}
