import React, { useMemo, useRef, useState } from 'react';
import { formatDynamicCurrency, useGlobalCurrency } from '../../context/CurrencyContext';
import { ALL_COUNTRIES, findCountryByCode } from '../../data/countriesData';
import {
  type AdminProviderRecord,
  buildProviderRecordFromPartnerAccount,
  clearServiceCountryOverrides,
  isServiceEnabledForCountry,
  setAdminMasterCountryAndCurrency,
  setServiceCountryVisibility,
  updateSuperAdminState,
  useSuperAdminPanel,
} from '../../utils/adminPanelStore';
import { getPartnerAccounts, updatePartnerAccountFromAdmin } from '../../utils/authStorage';
import { patchPartnerApprovalOnServer } from '../../utils/realtimeOrderSync';
import { createSevenDayWindow } from '../../utils/newBusinessPromo';
import { saveManagedService, useAdminPlatformData } from '../../utils/adminServicesStore';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  adminGrantTaxiReferralBonus,
  adminUpdateTaxiReferralSettings,
  adminUpdateTaxiReferralWithdrawal,
  getCountryDefaultCurrencyCode,
  getTaxiFleetRatesConfig,
  resetTaxiFleetRatesConfig,
  resolveTaxiRatesForCountry,
  saveTaxiCountryRates,
  TaxiFleetRatesConfig,
  TaxiReferralWithdrawStatus,
  TaxiRideStatus,
  updateTaxiRideStatusAdmin,
  useAllTaxiReferralAdminData,
  useTaxiFleetRates,
  useTaxiRidesStore,
} from '../../utils/taxiAdminStore';
import { ResilientImage } from '../ResilientImage';
import { ActionButton } from '../ui/ActionButton';
import { AdminPhotoUploadBox } from '../ui/AdminPhotoUploadBox';
import { AdminServiceBannersPanel } from './AdminServiceBannersPanel';
import { PartnerProfileWithDocumentsModal } from './PartnerDocumentsSection';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';

export type TaxiAdminSubTab = 'rides' | 'partners' | 'rates' | 'banner' | 'referrals' | 'withdrawals';

interface AdminSectionTaxiProps {
  onNotify: (msg: string) => void;
  onOpenTaxiApp?: () => void;
  onBackToServicesHub?: () => void;
  initialSubTab?: TaxiAdminSubTab;
}

const TAXI_FOUR_COUNTRIES: Array<{
  code: 'AE' | 'PK' | 'IR' | 'US';
  name: string;
  flag: string;
  currency: string;
}> = [
  { code: 'AE', name: 'UAE', flag: '🇦🇪', currency: 'AED' },
  { code: 'PK', name: 'Pakistan', flag: '🇵🇰', currency: 'PKR' },
  { code: 'IR', name: 'Iran', flag: '🇮🇷', currency: 'IRR' },
  { code: 'US', name: 'USA', flag: '🇺🇸', currency: 'USD' },
];

export const AdminSectionTaxi: React.FC<AdminSectionTaxiProps> = ({
  onNotify,
  onOpenTaxiApp,
  onBackToServicesHub,
  initialSubTab,
}) => {
  const { formatPrice, selectedCountry } = useGlobalCurrency();
  const { panel } = useSuperAdminPanel();
  const { taxiService } = useAdminPlatformData();
  const currentCountryVisible = isServiceEnabledForCountry(
    taxiService,
    selectedCountry.code,
    panel
  );
  const rides = useTaxiRidesStore();
  const liveFleetRates = useTaxiFleetRates();
  const referralStore = useAllTaxiReferralAdminData();
  const { dateRange } = useAdminDateFilter();

  const dateFilteredRides = useMemo(
    () => (dateRange.active ? rides.filter((r) => matchesAdminDateFilter(r, dateRange)) : rides),
    [rides, dateRange]
  );
  const dateFilteredWithdrawals = useMemo(
    () =>
      dateRange.active
        ? referralStore.withdrawals.filter((w) => matchesAdminDateFilter(w, dateRange))
        : referralStore.withdrawals,
    [referralStore.withdrawals, dateRange]
  );

  const [subTab, setSubTab] = useState<TaxiAdminSubTab>(initialSubTab || 'rides');
  const [selectedTaxiPartnerId, setSelectedTaxiPartnerId] = useState<string | null>(null);
  const [taxiRejectTargetId, setTaxiRejectTargetId] = useState<string | null>(null);
  const [taxiRejectReason, setTaxiRejectReason] = useState('');
  const [rideSearch, setRideSearch] = useState('');
  const [rideStatusFilter, setRideStatusFilter] = useState<'all' | 'active' | 'completed' | 'cancelled'>('all');
  const [withdrawFilter, setWithdrawFilter] = useState<'all' | TaxiReferralWithdrawStatus>('all');
  const [countrySearch, setCountrySearch] = useState('');
  const [countryVisibilityFilter, setCountryVisibilityFilter] = useState<'all' | 'visible' | 'hidden'>('all');

  React.useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  const taxiPartners = useMemo(() => {
    const existingIds = new Set(panel.providers.map((p) => p.id));
    const extras: AdminProviderRecord[] = getPartnerAccounts()
      .filter((pt) => !existingIds.has(pt.id))
      .map((pt) => buildProviderRecordFromPartnerAccount(pt));
    return [...panel.providers, ...extras]
      .filter(
        (p) => p.originalServiceId === 'taxi' || Boolean(p.registrationProfile?.taxiDetails)
      )
      .sort((a, b) => {
        const rank = (s: AdminProviderRecord['status']) =>
          s === 'pending' ? 0 : s === 'more_docs_requested' ? 1 : s === 'rejected' ? 2 : 3;
        return rank(a.status) - rank(b.status);
      });
  }, [panel.providers]);

  const pendingTaxiPartnersCount = taxiPartners.filter(
    (p) => p.status === 'pending' || p.status === 'more_docs_requested'
  ).length;

  const updateTaxiPartnerStatus = (
    prov: AdminProviderRecord,
    nextStatus: AdminProviderRecord['status'],
    reason?: string
  ) => {
    const promoWindow = createSevenDayWindow();
    const shouldStampPromo =
      nextStatus === 'approved' &&
      (prov.status !== 'approved' || !prov.approvedAt || !prov.featuredUntil);
    const patch: Partial<AdminProviderRecord> = {
      status: nextStatus,
      rejectReason: nextStatus === 'rejected' ? reason || 'Rejected by Admin' : undefined,
      online: nextStatus === 'approved' ? prov.online : false,
      ...(shouldStampPromo
        ? {
            createdAt: prov.createdAt || promoWindow.createdAt,
            approvedAt: promoWindow.approvedAt,
            featuredUntil: promoWindow.featuredUntil,
          }
        : {}),
    };
    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === prov.id);
      const nextList = exists
        ? prev.providers.map((p) => (p.id === prov.id ? { ...p, ...patch } : p))
        : [...prev.providers, { ...prov, ...patch }];
      return { ...prev, providers: nextList };
    });
    updatePartnerAccountFromAdmin(prov.id, {
      approvalStatus: nextStatus,
      rejectReason: nextStatus === 'rejected' ? reason || 'Rejected by Admin' : '',
      ...(shouldStampPromo
        ? { approvedAt: promoWindow.approvedAt, featuredUntil: promoWindow.featuredUntil }
        : {}),
    });
    void patchPartnerApprovalOnServer({
      partnerId: prov.id,
      approvalStatus: nextStatus,
      rejectReason: nextStatus === 'rejected' ? reason || 'Rejected by Admin' : undefined,
    });
  };

  const buildTaxiRateSig = (cfg: TaxiFleetRatesConfig, countryCode: string): string => {
    const resolved = resolveTaxiRatesForCountry(cfg, countryCode);
    return JSON.stringify({
      countryCode,
      currencyCode: resolved.currencyCode,
      vatPct: resolved.vatPct,
      classes: resolved.classes,
      rideOptions: cfg.rideOptions,
      paymentMethods: cfg.paymentMethods,
    });
  };

  const [rateCountryCode, setRateCountryCode] = useState<string>(() => {
    const master = (panel.selectedMasterCountry || 'ALL').trim().toUpperCase();
    return master || 'ALL';
  });
  const rateDirtyRef = useRef<boolean>(false);
  const lastMasterCountryRef = useRef<string>(
    (panel.selectedMasterCountry || 'ALL').trim().toUpperCase() || 'ALL'
  );

  // Sync target pricing country whenever Master Admin country changes
  React.useEffect(() => {
    const master = (panel.selectedMasterCountry || 'ALL').trim().toUpperCase() || 'ALL';
    if (master !== lastMasterCountryRef.current) {
      lastMasterCountryRef.current = master;
      rateDirtyRef.current = false;
      setRateCountryCode(master);
    }
  }, [panel.selectedMasterCountry]);

  // Local editable draft for Country, Currency, Base Fare, KM rates & VAT
  const [rateDraft, setRateDraft] = useState<TaxiFleetRatesConfig>(() => {
    const cfg = getTaxiFleetRatesConfig();
    const initialCode = (panel.selectedMasterCountry || 'ALL').trim().toUpperCase() || 'ALL';
    const resolved = resolveTaxiRatesForCountry(cfg, initialCode);
    return {
      ...cfg,
      vatPct: resolved.vatPct,
      classes: resolved.classes,
    };
  });
  const [rateCurrencyDraft, setRateCurrencyDraft] = useState<string>(() => {
    const cfg = getTaxiFleetRatesConfig();
    const initialCode = (panel.selectedMasterCountry || 'ALL').trim().toUpperCase() || 'ALL';
    return resolveTaxiRatesForCountry(cfg, initialCode).currencyCode;
  });
  const lastSyncedRateCountryRef = useRef<string>(rateCountryCode);
  const lastSyncedRateSigRef = useRef<string>(
    buildTaxiRateSig(liveFleetRates, rateCountryCode)
  );

  const updateRateDraft = (updater: React.SetStateAction<TaxiFleetRatesConfig>) => {
    rateDirtyRef.current = true;
    setRateDraft(updater);
  };

  React.useEffect(() => {
    const nextSig = buildTaxiRateSig(liveFleetRates, rateCountryCode);
    const countryChanged = lastSyncedRateCountryRef.current !== rateCountryCode;
    if (!countryChanged && (rateDirtyRef.current || nextSig === lastSyncedRateSigRef.current)) {
      return;
    }
    lastSyncedRateCountryRef.current = rateCountryCode;
    lastSyncedRateSigRef.current = nextSig;
    rateDirtyRef.current = false;
    const resolved = resolveTaxiRatesForCountry(liveFleetRates, rateCountryCode);
    setRateDraft({
      ...liveFleetRates,
      vatPct: resolved.vatPct,
      classes: resolved.classes.map((c) => ({ ...c })),
    });
    setRateCurrencyDraft(resolved.currencyCode);
  }, [liveFleetRates, rateCountryCode]);

  // Local editable draft for Referral Settings
  const [rewardPerInviteDraft, setRewardPerInviteDraft] = useState<number>(
    referralStore.rewardPerInviteAed
  );
  const [inviteeBonusDraft, setInviteeBonusDraft] = useState<number>(
    referralStore.inviteeWelcomeBonusAed
  );
  const [minWithdrawDraft, setMinWithdrawDraft] = useState<number>(
    referralStore.minWithdrawAed
  );
  const referralDirtyRef = useRef<boolean>(false);
  React.useEffect(() => {
    if (referralDirtyRef.current) return;
    setRewardPerInviteDraft(referralStore.rewardPerInviteAed);
    setInviteeBonusDraft(referralStore.inviteeWelcomeBonusAed);
    setMinWithdrawDraft(referralStore.minWithdrawAed);
  }, [
    referralStore.rewardPerInviteAed,
    referralStore.inviteeWelcomeBonusAed,
    referralStore.minWithdrawAed,
  ]);
  const [grantAmounts, setGrantAmounts] = useState<Record<string, string>>({});

  const formatTaxiBuckets = (
    items: Array<{ currency: string; amount: number }>,
    fallbackAmt = 0
  ) => {
    const map = new Map<string, number>();
    items.forEach(({ currency, amount }) => {
      if (!amount) return;
      map.set(currency, (map.get(currency) || 0) + amount);
    });
    if (map.size === 0) return formatPrice(fallbackAmt);
    return Array.from(map.entries())
      .map(([cur, amt]) => formatAmountForCountry(amt, cur))
      .join(' · ');
  };

  const metrics = useMemo(() => {
    const activeRides = dateFilteredRides.filter(
      (r) => r.status !== 'completed' && r.status !== 'cancelled'
    ).length;
    const completedRides = dateFilteredRides.filter((r) => r.status === 'completed').length;
    const totalKm = dateFilteredRides.reduce((sum, r) => sum + (Number(r.distanceKm) || 0), 0);
    const revenueItems = dateFilteredRides
      .filter((r) => r.status !== 'cancelled')
      .map((r) => ({
        currency: resolveCountryMeta({
          countryCode: r.countryCode,
          phone: r.riderPhone || r.captainPhone,
          address: `${r.pickup} ${r.dropoff}`,
        }).currency,
        amount: Number(r.totalAed) || 0,
      }));
    const pendingWithdrawals = dateFilteredWithdrawals.filter(
      (w) => w.status === 'Pending' || w.status === 'Approved'
    );
    const pendingWithdrawItems = pendingWithdrawals.map((w) => ({
      currency: resolveCountryMeta({ phone: w.userPhone }).currency,
      amount: Number(w.amountAed) || 0,
    }));
    const referralPoolItems = referralStore.profiles.map((p) => ({
      currency: resolveCountryMeta({ phone: p.userPhone }).currency,
      amount: Number(p.availableBonusAed) || 0,
    }));
    return {
      totalRides: dateFilteredRides.length,
      activeRides,
      completedRides,
      totalKm: Math.round(totalKm * 10) / 10,
      totalFareRevenueSummary: formatTaxiBuckets(revenueItems),
      pendingWithdrawCount: pendingWithdrawals.length,
      pendingWithdrawSummary: formatTaxiBuckets(pendingWithdrawItems),
      totalReferralPoolSummary: formatTaxiBuckets(referralPoolItems),
    };
  }, [dateFilteredRides, dateFilteredWithdrawals, referralStore.profiles]);

  const filteredRides = useMemo(() => {
    const q = rideSearch.trim().toLowerCase();
    return dateFilteredRides.filter((r) => {
      if (rideStatusFilter === 'active' && (r.status === 'completed' || r.status === 'cancelled')) {
        return false;
      }
      if (rideStatusFilter === 'completed' && r.status !== 'completed') return false;
      if (rideStatusFilter === 'cancelled' && r.status !== 'cancelled') return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        (r.riderName || '').toLowerCase().includes(q) ||
        (r.riderPhone || '').toLowerCase().includes(q) ||
        r.pickup.toLowerCase().includes(q) ||
        r.dropoff.toLowerCase().includes(q) ||
        r.captainName.toLowerCase().includes(q) ||
        r.taxiClassName.toLowerCase().includes(q)
      );
    });
  }, [dateFilteredRides, rideSearch, rideStatusFilter]);

  const filteredWithdrawals = useMemo(() => {
    return dateFilteredWithdrawals.filter((w) =>
      withdrawFilter === 'all' ? true : w.status === withdrawFilter
    );
  }, [dateFilteredWithdrawals, withdrawFilter]);

  const activeRateCountryMeta = useMemo(() => {
    const upper = (rateCountryCode || 'ALL').trim().toUpperCase();
    if (upper === 'ALL') {
      return {
        code: 'ALL',
        name: 'ALL COUNTRIES (Global Default)',
        flag: '🌐',
        currency: rateCurrencyDraft || 'AED',
      };
    }
    const found = findCountryByCode(upper);
    return {
      code: upper,
      name: found?.name || upper,
      flag: found?.flag || '🏳️',
      currency: rateCurrencyDraft || found?.currency || getCountryDefaultCurrencyCode(upper),
    };
  }, [rateCountryCode, rateCurrencyDraft]);

  const handleSelectRateCountry = (nextCodeRaw: string) => {
    const nextCode = (nextCodeRaw || 'ALL').trim().toUpperCase() || 'ALL';
    rateDirtyRef.current = false;
    lastMasterCountryRef.current = nextCode;
    lastSyncedRateCountryRef.current = nextCode;
    lastSyncedRateSigRef.current = buildTaxiRateSig(liveFleetRates, nextCode);
    setRateCountryCode(nextCode);
    setAdminMasterCountryAndCurrency(nextCode);
    const resolved = resolveTaxiRatesForCountry(liveFleetRates, nextCode);
    setRateCurrencyDraft(resolved.currencyCode);
    setRateDraft({
      ...liveFleetRates,
      vatPct: resolved.vatPct,
      classes: resolved.classes.map((c) => ({ ...c })),
    });
  };

  const handleSaveRates = () => {
    const saved = saveTaxiCountryRates({
      countryCode: rateCountryCode,
      currencyCode: rateCurrencyDraft || getCountryDefaultCurrencyCode(rateCountryCode),
      vatPct: rateDraft.vatPct,
      classes: rateDraft.classes,
      rideOptions: rateDraft.rideOptions,
      paymentMethods: rateDraft.paymentMethods,
    });
    rateDirtyRef.current = false;
    lastSyncedRateCountryRef.current = rateCountryCode;
    lastSyncedRateSigRef.current = buildTaxiRateSig(saved, rateCountryCode);
    const resolved = resolveTaxiRatesForCountry(saved, rateCountryCode);
    setRateDraft({
      ...saved,
      vatPct: resolved.vatPct,
      classes: resolved.classes.map((c) => ({ ...c })),
    });
    setRateCurrencyDraft(resolved.currencyCode);
    onNotify(
      `Saved LIVE Taxi rates for ${activeRateCountryMeta.flag} ${activeRateCountryMeta.name} (${resolved.currencyCode})!`
    );
  };

  const handleResetRates = () => {
    const def = resetTaxiFleetRatesConfig();
    rateDirtyRef.current = false;
    lastSyncedRateCountryRef.current = rateCountryCode;
    lastSyncedRateSigRef.current = buildTaxiRateSig(def, rateCountryCode);
    const resolved = resolveTaxiRatesForCountry(def, rateCountryCode);
    setRateDraft({
      ...def,
      vatPct: resolved.vatPct,
      classes: resolved.classes.map((c) => ({ ...c })),
    });
    setRateCurrencyDraft(resolved.currencyCode);
    onNotify('Taxi Fleet, KM rates, Ride Options & Payment Methods reset to defaults.');
  };

  const handleSaveReferralSettings = () => {
    referralDirtyRef.current = false;
    adminUpdateTaxiReferralSettings({
      rewardPerInviteAed: rewardPerInviteDraft,
      inviteeWelcomeBonusAed: inviteeBonusDraft,
      minWithdrawAed: minWithdrawDraft,
    });
    onNotify('Taxi Referral reward settings updated.');
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToServicesHub && (
            <button
              type="button"
              onClick={onBackToServicesHub}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1 shrink-0"
              title="Back to All Services Icons"
            >
              <span className="material-symbols-outlined text-[15px]">arrow_back</span>
              <span>All Services</span>
            </button>
          )}
          <div className="w-11 h-11 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0 shadow-xs">
            <span className="material-symbols-outlined text-[24px]">local_taxi</span>
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">
              TAXI SERVICE — Rides, KM Rates, Referral Codes &amp; Withdrawals
            </h2>
            <p className="text-xs text-slate-600">
              All Taxi Service rides, per-KM pricing, referral rewards, and withdrawal requests sync live here.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              const next = !currentCountryVisible;
              setServiceCountryVisibility('taxi', selectedCountry.code, next);
              onNotify(
                `TAXI SERVICE card ${next ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} in ${selectedCountry.code === 'ALL' ? 'ALL Countries' : `${selectedCountry.name} (${selectedCountry.code})`}.`
              );
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
              currentCountryVisible
                ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-rose-600 hover:border-rose-700'
                : 'bg-rose-600 border-rose-700 text-white hover:bg-emerald-600 hover:border-emerald-700'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              {currentCountryVisible ? 'visibility' : 'visibility_off'}
            </span>
            <span>
              {selectedCountry.flag}{' '}
              {selectedCountry.code === 'ALL' ? 'All Countries' : selectedCountry.code}:{' '}
              {currentCountryVisible ? 'ON (Click to Hide)' : 'OFF (Click to Show)'}
            </span>
          </button>
          {onOpenTaxiApp && (
            <ActionButton
              variant="edit"
              size="sm"
              onClick={onOpenTaxiApp}
              className="shrink-0"
            >
              Open Taxi App
            </ActionButton>
          )}
        </div>
      </div>

      {/* Home Card Show / Hide Control — All 195 Countries + 4 Quick Countries */}
      {(() => {
        const mergedCountries = (() => {
          const byCode = new Map<
            string,
            { code: string; name: string; flag: string; currency: string; aliases?: string }
          >();
          for (const c of ALL_COUNTRIES) {
            byCode.set(c.code.toUpperCase(), {
              code: c.code.toUpperCase(),
              name: c.name,
              flag: c.flag,
              currency: c.currency,
              aliases: c.aliases,
            });
          }
          for (const mc of panel.masterCountries || []) {
            const upper = mc.code.trim().toUpperCase();
            if (!upper || upper === 'ALL') continue;
            if (!byCode.has(upper)) {
              const iso = findCountryByCode(upper);
              byCode.set(upper, {
                code: upper,
                name: mc.name || iso?.name || upper,
                flag: mc.flag || iso?.flag || '🏳️',
                currency: mc.currency || iso?.currency || 'USD',
                aliases: iso?.aliases,
              });
            }
          }
          return Array.from(byCode.values()).sort((a, b) => a.name.localeCompare(b.name));
        })();

        const visibleCountryCount = mergedCountries.filter((c) =>
          isServiceEnabledForCountry(taxiService, c.code, panel)
        ).length;
        const hiddenCountryCount = mergedCountries.length - visibleCountryCount;

        const qCountry = countrySearch.trim().toLowerCase();
        const filteredCountries = mergedCountries.filter((c) => {
          const isVisible = isServiceEnabledForCountry(taxiService, c.code, panel);
          if (countryVisibilityFilter === 'visible' && !isVisible) return false;
          if (countryVisibilityFilter === 'hidden' && isVisible) return false;
          if (!qCountry) return true;
          return (
            c.name.toLowerCase().includes(qCountry) ||
            c.code.toLowerCase().includes(qCountry) ||
            c.currency.toLowerCase().includes(qCountry) ||
            (c.aliases && c.aliases.toLowerCase().includes(qCountry))
          );
        });

        const handleToggleTaxiCountry = (code: string, label: string, currentVisible: boolean) => {
          const nextVisible = !currentVisible;
          setServiceCountryVisibility('taxi', code, nextVisible);
          onNotify(
            `TAXI SERVICE card ${nextVisible ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} for ${label} (${code}).`
          );
        };

        const handleSetAllCountriesTaxi = (nextGlobal: boolean) => {
          saveManagedService('taxi', { enabled: nextGlobal });
          clearServiceCountryOverrides('taxi');
          onNotify(
            `TAXI SERVICE card ${nextGlobal ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} for ALL ${mergedCountries.length} Countries.`
          );
        };

        return (
          <div className="rounded-2xl bg-white border-2 border-amber-300 shadow-sm p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-amber-600">
                    public
                  </span>
                  <span>
                    Taxi Service Card Visibility — All {mergedCountries.length} Countries (Show / Hide)
                  </span>
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Har country ke name ke sath Taxi Service card Show ya Hide karein. Showing:{' '}
                  <strong className="text-emerald-700">{visibleCountryCount}</strong> · Hidden:{' '}
                  <strong className="text-rose-700">{hiddenCountryCount}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSetAllCountriesTaxi(true)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold border-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
                    taxiService.enabled && hiddenCountryCount === 0
                      ? 'bg-emerald-600 border-emerald-700 text-white'
                      : 'bg-emerald-50 border-emerald-400 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">visibility</span>
                  <span>Show All {mergedCountries.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetAllCountriesTaxi(false)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold border-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
                    !taxiService.enabled && visibleCountryCount === 0
                      ? 'bg-rose-600 border-rose-700 text-white'
                      : 'bg-rose-50 border-rose-400 text-rose-800 hover:bg-rose-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">visibility_off</span>
                  <span>Hide All {mergedCountries.length}</span>
                </button>
              </div>
            </div>

            {/* Quick 4 Featured Countries */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {TAXI_FOUR_COUNTRIES.map((country) => {
                const isVisible = isServiceEnabledForCountry(taxiService, country.code, panel);
                return (
                  <div
                    key={country.code}
                    className={`rounded-xl border-2 p-2.5 flex items-center justify-between gap-2 transition-colors ${
                      isVisible
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : 'bg-rose-50/70 border-rose-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-lg leading-none shrink-0">{country.flag}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-950 truncate">
                          {country.name}
                        </div>
                        <div className="text-[10px] font-bold text-slate-600">
                          {country.code} · {country.currency}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleTaxiCountry(country.code, country.name, isVisible)}
                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors shrink-0 ${
                        isVisible
                          ? 'bg-emerald-600 text-white hover:bg-rose-600'
                          : 'bg-rose-600 text-white hover:bg-emerald-600'
                      }`}
                    >
                      {isVisible ? 'SHOW' : 'HIDE'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Search & Filter Controls for All 195 Countries */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-200">
              <div className="relative flex-1">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-500">
                  search
                </span>
                <input
                  type="search"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder={`Search all ${mergedCountries.length} countries by name, code (PK, AE, US), or currency...`}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs font-semibold text-slate-900 placeholder-slate-500 focus:outline-none focus:border-amber-500 focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {(
                  [
                    { id: 'all', label: `All (${mergedCountries.length})` },
                    { id: 'visible', label: `Showing (${visibleCountryCount})` },
                    { id: 'hidden', label: `Hidden (${hiddenCountryCount})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCountryVisibilityFilter(f.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      countryVisibilityFilter === f.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Complete 195 Countries Grid with Country Name + Flag + Show/Hide Toggle */}
            <div className="max-h-[420px] overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {filteredCountries.length === 0 ? (
                <div className="col-span-full py-8 text-center text-xs font-bold text-slate-500">
                  No country matched &ldquo;{countrySearch}&rdquo;.
                </div>
              ) : (
                filteredCountries.map((country) => {
                  const isVisible = isServiceEnabledForCountry(taxiService, country.code, panel);
                  const hasCustomOverride =
                    typeof panel.countryServiceOverrides?.[country.code]?.taxi === 'boolean';

                  return (
                    <div
                      key={country.code}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                        isVisible
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-rose-50/60 border-rose-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <CountryFlagBadge
                          code={country.code}
                          flag={country.flag}
                          name={country.name}
                          size={28}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-slate-950 truncate">
                            {country.name}
                          </div>
                          <div className="text-[10px] font-semibold text-slate-600 flex items-center gap-1.5">
                            <span>
                              {country.code} · {country.currency}
                            </span>
                            {hasCustomOverride && (
                              <span className="px-1 rounded bg-blue-100 text-blue-800 font-bold">
                                Custom
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleTaxiCountry(country.code, country.name, isVisible)}
                        className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors shrink-0 flex items-center gap-1 ${
                          isVisible
                            ? 'bg-emerald-600 text-white hover:bg-rose-600'
                            : 'bg-rose-600 text-white hover:bg-emerald-600'
                        }`}
                        title={
                          isVisible
                            ? `Taxi Service is SHOWN in ${country.name} — Click to Hide`
                            : `Taxi Service is HIDDEN in ${country.name} — Click to Show`
                        }
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {isVisible ? 'visibility' : 'visibility_off'}
                        </span>
                        <span>{isVisible ? 'Show' : 'Hide'}</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })()}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Rides</div>
          <div className="text-xl font-black text-slate-950 tabular-nums mt-0.5">
            {metrics.totalRides}
          </div>
          <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
            {metrics.activeRides} Active
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Completed</div>
          <div className="text-xl font-black text-emerald-700 tabular-nums mt-0.5">
            {metrics.completedRides}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Finished trips</div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Distance</div>
          <div className="text-xl font-black text-slate-950 tabular-nums mt-0.5">
            {metrics.totalKm} km
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Metered KM</div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Taxi Revenue</div>
          <div className="text-lg font-black text-slate-950 tabular-nums mt-0.5">
            {metrics.totalFareRevenueSummary}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">Excl. cancelled</div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200 p-3 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Referral Codes</div>
          <div className="text-xl font-black text-indigo-700 tabular-nums mt-0.5">
            {referralStore.profiles.length}
          </div>
          <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
            Pool: {metrics.totalReferralPoolSummary}
          </div>
        </div>

        <div className="rounded-xl bg-white border border-amber-300 bg-amber-50/40 p-3 shadow-2xs">
          <div className="text-[11px] font-bold text-amber-800 uppercase">Ref. Withdraws</div>
          <div className="text-xl font-black text-amber-900 tabular-nums mt-0.5">
            {metrics.pendingWithdrawCount} Pending
          </div>
          <div className="text-[11px] font-semibold text-amber-700 mt-0.5 tabular-nums">
            {metrics.pendingWithdrawSummary}
          </div>
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex flex-wrap items-center gap-2 bg-white rounded-xl border border-slate-200 p-2 shadow-2xs">
        {(
          [
            { id: 'rides', label: `Taxi Bookings (${dateFilteredRides.length})`, icon: 'directions_car' },
            {
              id: 'partners',
              label: `Taxi Partners (${taxiPartners.length})${pendingTaxiPartnersCount > 0 ? ` · ${pendingTaxiPartnersCount} Pending` : ''}`,
              icon: 'badge',
            },
            { id: 'rates', label: 'Fleet, Rates, Options & Pay', icon: 'tune' },
            { id: 'banner', label: 'Taxi Top Banner (Photo/Video)', icon: 'ad_units' },
            { id: 'referrals', label: `Referral Codes (${referralStore.profiles.length})`, icon: 'redeem' },
            {
              id: 'withdrawals',
              label: `Referral Withdrawals (${dateFilteredWithdrawals.length})`,
              icon: 'payments',
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              if (tab.id === 'rates') setRateDraft(liveFleetRates);
              setSubTab(tab.id);
            }}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === tab.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB: TAXI PARTNERS & APPROVALS */}
      {subTab === 'partners' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">
                Taxi Captains / Partners &amp; Approvals ({taxiPartners.length})
              </h3>
              <p className="text-xs text-slate-600">
                Approve, reject with reason, or block/unblock Taxi captains registered under Taxi Service.
              </p>
            </div>
            {pendingTaxiPartnersCount > 0 && (
              <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold">
                {pendingTaxiPartnersCount} Pending Approval
              </span>
            )}
          </div>
          {taxiPartners.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-600">
              No Taxi captains registered yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {taxiPartners.map((prov) => {
                const isBlocked = prov.status === 'blocked' || prov.status === 'suspended';
                const pMeta = resolveCountryMeta({
                  countryCode: prov.countryCode,
                  city: prov.city,
                  contactNumber: prov.contactNumber,
                });
                const formattedPartnerPhone = formatPhoneWithCountryCode(
                  prov.contactNumber,
                  pMeta.code
                );
                return (
                  <article
                    key={prov.id}
                    onClick={() => setSelectedTaxiPartnerId(prov.id)}
                    className={`rounded-xl border p-3.5 space-y-2 text-xs cursor-pointer hover:shadow-md hover:border-orange-400 transition-all ${
                      prov.status === 'pending'
                        ? 'border-amber-400 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                    title="Click to open Taxi Partner Profile & Uploaded Documents - Photos"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold text-slate-950 truncate">{prov.name}</span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800 shrink-0">
                            <CountryFlagBadge code={pMeta.code} flag={pMeta.flag} name={pMeta.name} size={13} />
                            <span>{pMeta.code} ({pMeta.dialCode}) · {pMeta.currency}</span>
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-700 font-semibold mt-0.5">
                          <span className="font-mono">{formattedPartnerPhone}</span> · {prov.email}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {pMeta.name} · {prov.city}{prov.plateNumber ? ` · Plate: ${prov.plateNumber}` : ''}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-black uppercase ${
                          prov.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : prov.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : isBlocked
                                ? 'bg-red-100 text-red-800 border-red-300'
                                : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}
                      >
                        {prov.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-orange-600">
                          badge
                        </span>
                        <span>Uploaded Documents - Photos</span>
                      </span>
                      <span className="text-[10px] font-extrabold text-blue-700">
                        Click Profile to Inspect →
                      </span>
                    </div>

                    {prov.rejectReason && (
                      <div className="text-[11px] font-bold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                        Reject Reason: {prov.rejectReason}
                      </div>
                    )}
                    {taxiRejectTargetId === prov.id && (
                      <div className="flex gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          value={taxiRejectReason}
                          onChange={(e) => setTaxiRejectReason(e.target.value)}
                          placeholder="Enter rejection reason..."
                          className="flex-1 bg-white border border-orange-300 rounded-lg px-2 py-1 text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const clean = taxiRejectReason.trim() || 'Rejected by Admin';
                            updateTaxiPartnerStatus(prov, 'rejected', clean);
                            setTaxiRejectTargetId(null);
                            setTaxiRejectReason('');
                            onNotify(`${prov.name} rejected (${clean}).`);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-orange-600 text-white font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    )}
                    <div
                      className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={prov.status === 'approved'}
                        onClick={() => {
                          updateTaxiPartnerStatus(prov, 'approved');
                          onNotify(`${prov.name} Approved & Active!`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer disabled:opacity-40"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTaxiRejectTargetId((prev) => (prev === prov.id ? null : prov.id));
                          setTaxiRejectReason(prov.rejectReason || '');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-orange-500 text-white font-bold cursor-pointer"
                      >
                        Reject + Reason
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateTaxiPartnerStatus(prov, isBlocked ? 'approved' : 'blocked');
                          onNotify(`${prov.name} ${isBlocked ? 'unblocked' : 'blocked'}.`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                      >
                        {isBlocked ? 'Unblock' : 'Block'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTaxiPartnerId(prov.id)}
                        className="ml-auto px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                      >
                        View Profile &amp; Docs
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {(() => {
            const activeTaxi = selectedTaxiPartnerId
              ? taxiPartners.find((item) => item.id === selectedTaxiPartnerId) || null
              : null;
            if (!activeTaxi) return null;
            const activeBlocked = activeTaxi.status === 'blocked' || activeTaxi.status === 'suspended';
            return (
              <PartnerProfileWithDocumentsModal
                partner={{
                  id: activeTaxi.id,
                  name: activeTaxi.name,
                  serviceId: 'taxi',
                  status: activeTaxi.status,
                  contactNumber: activeTaxi.contactNumber,
                  email: activeTaxi.email,
                  city: activeTaxi.city,
                  area: activeTaxi.area,
                  photoUrl: activeTaxi.photoFilePath || activeTaxi.photoUrl,
                  roleLabel: activeTaxi.roleLabel,
                  vehicleModel: activeTaxi.vehicleModel,
                  plateNumber: activeTaxi.plateNumber,
                  rejectReason: activeTaxi.rejectReason,
                  moreDocsRequestNote: activeTaxi.moreDocsRequestNote,
                  registrationProfile: activeTaxi.registrationProfile,
                  providerDocuments: activeTaxi.documents,
                }}
                onClose={() => setSelectedTaxiPartnerId(null)}
                onNotify={onNotify}
                footerActions={
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={activeTaxi.status === 'approved'}
                        onClick={() => {
                          updateTaxiPartnerStatus(activeTaxi, 'approved');
                          onNotify(`${activeTaxi.name} Approved & Active!`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-40"
                      >
                        Approve Partner
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateTaxiPartnerStatus(activeTaxi, activeBlocked ? 'approved' : 'blocked');
                          onNotify(`${activeTaxi.name} ${activeBlocked ? 'unblocked' : 'blocked'}.`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
                      >
                        {activeBlocked ? 'Unblock' : 'Block'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedTaxiPartnerId(null)}
                      className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Close
                    </button>
                  </>
                }
              />
            );
          })()}
        </div>
      )}

      {/* TAB 1: TAXI RIDES & BOOKINGS */}
      {subTab === 'rides' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'active', 'completed', 'cancelled'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setRideStatusFilter(f)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                    rideStatusFilter === f
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={rideSearch}
              onChange={(e) => setRideSearch(e.target.value)}
              placeholder="Search ride ID, passenger, route, captain..."
              className="w-full sm:w-72 min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
            />
          </div>

          {filteredRides.length === 0 ? (
            <div className="py-10 text-center space-y-1.5 text-slate-500">
              <span className="material-symbols-outlined text-4xl text-slate-300">local_taxi</span>
              <p className="text-sm font-bold text-slate-700">No Taxi Rides Yet</p>
              <p className="text-xs">
                When passengers book a ride inside TAXI SERVICE, every trip, KM distance, rate &amp; PIN appears here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRides.map((ride) => {
                const rMeta = resolveCountryMeta({
                  countryCode: ride.countryCode,
                  phone: ride.riderPhone || ride.captainPhone,
                  address: `${ride.pickup} ${ride.dropoff}`,
                });
                const formattedRiderPhone = ride.riderPhone
                  ? formatPhoneWithCountryCode(ride.riderPhone, rMeta.code)
                  : 'Verified';
                return (
                <div
                  key={ride.id}
                  className="rounded-xl border border-slate-200 p-3.5 sm:p-4 bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-black text-slate-950">#{ride.id}</span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800">
                        <CountryFlagBadge code={rMeta.code} flag={rMeta.flag} name={rMeta.name} size={13} />
                        <span>{rMeta.code} ({rMeta.dialCode}) · {rMeta.currency}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-950 font-bold">
                        {ride.taxiClassName}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono font-bold">
                        PIN {ride.bookingPin}
                      </span>
                      <span className="text-slate-500 font-semibold">{ride.createdAt}</span>
                    </div>
                    <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                      {ride.pickup} → {ride.dropoff}
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>
                        Passenger: <strong>{ride.riderName || 'Customer'}</strong> ({formattedRiderPhone})
                      </span>
                      <span>
                        Captain: <strong>{ride.captainName}</strong> · {ride.plateNumber}
                      </span>
                      <span className="tabular-nums">
                        Distance: <strong>{ride.distanceKm} km</strong> ({ride.durationMins} mins)
                      </span>
                      <span>
                        Method: <strong>{ride.paymentMethod}</strong>
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      Base: {formatAmountForCountry(ride.baseFareAed, rMeta.currency)} + KM Fare: {formatAmountForCountry(ride.distanceFareAed, rMeta.currency)}
                      {ride.airportFeeAed > 0 ? ` + Airport: ${formatAmountForCountry(ride.airportFeeAed, rMeta.currency)}` : ''}
                      {ride.discountAed > 0 ? ` - Promo: ${formatAmountForCountry(ride.discountAed, rMeta.currency)}` : ''}
                      {` + VAT: ${formatAmountForCountry(ride.vatAed, rMeta.currency)}`}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <div className="text-right mr-1">
                      <div className="text-base font-black text-slate-950 tabular-nums">
                        {formatAmountForCountry(ride.totalAed, rMeta.currency)}
                      </div>
                      <div className="text-[10px] font-bold uppercase text-slate-500">
                        Total Fare
                      </div>
                    </div>

                    <select
                      value={ride.status}
                      onChange={(e) => {
                        const nextStatus = e.target.value as TaxiRideStatus;
                        updateTaxiRideStatusAdmin(ride.id, nextStatus);
                        onNotify(`Ride #${ride.id} status updated to ${nextStatus.replace('_', ' ')}`);
                      }}
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-900 cursor-pointer"
                    >
                      <option value="assigned">Assigned</option>
                      <option value="arriving">Arriving</option>
                      <option value="on_trip">On Trip</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FLEET (CITY TAXI + BIKE TAXI), COUNTRY/CURRENCY RATES, RIDE OPTIONS & PAYMENT METHODS */}
      {subTab === 'rates' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-950">
                Taxi Fleet (City Taxi &amp; Bike), Country Pricing &amp; Payment Methods
              </h3>
              <p className="text-xs text-slate-600">
                Set Country, Currency, Base Fare, Per-KM Rate &amp; VAT % per country. Changes sync live to Customer Taxi screen (Customers only see Total Amount — Base Fare &amp; Per-KM stay Admin-only).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetRates}
                className="min-h-[38px] px-3 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
              >
                Reset Defaults
              </button>
              <ActionButton variant="save" size="sm" onClick={handleSaveRates}>
                Save Live for {activeRateCountryMeta.code} ({activeRateCountryMeta.currency})
              </ActionButton>
            </div>
          </div>

          {/* Country & Currency Selector for Taxi Pricing */}
          <div className="rounded-xl border-2 border-blue-300 bg-blue-50/70 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-blue-700">public</span>
                <div>
                  <div className="text-xs sm:text-sm font-extrabold text-slate-950">
                    Country &amp; Currency Pricing ({activeRateCountryMeta.flag} {activeRateCountryMeta.name})
                  </div>
                  <div className="text-[11px] text-slate-700">
                    {liveFleetRates.ratesByCountry?.[rateCountryCode]
                      ? `Custom Admin rates active for ${activeRateCountryMeta.name} in ${rateCurrencyDraft}.`
                      : `Using Global Default rates — edit below & Save to lock custom ${rateCurrencyDraft} rates for ${activeRateCountryMeta.name}.`}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-amber-300 text-xs font-black">
                Currency: {rateCurrencyDraft}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { code: 'ALL', label: '🌐 Global Default' },
                { code: 'AE', label: '🇦🇪 UAE (AED)' },
                { code: 'PK', label: '🇵🇰 Pakistan (PKR)' },
                { code: 'SA', label: '🇸🇦 Saudi Arabia (SAR)' },
                { code: 'IN', label: '🇮🇳 India (INR)' },
                { code: 'US', label: '🇺🇸 USA (USD)' },
              ].map((item) => {
                const isActive = rateCountryCode === item.code;
                const hasCustom = Boolean(liveFleetRates.ratesByCountry?.[item.code]);
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleSelectRateCountry(item.code)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-blue-700 border-blue-800 text-white shadow-xs'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-blue-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    {hasCustom && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isActive ? 'bg-amber-300' : 'bg-emerald-500'
                        }`}
                        title="Custom Admin rate saved"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                  Select Any Country ({ALL_COUNTRIES.length} Countries)
                </label>
                <select
                  value={rateCountryCode}
                  onChange={(e) => handleSelectRateCountry(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                >
                  <option value="ALL">🌐 ALL COUNTRIES (Global Default)</option>
                  {ALL_COUNTRIES.map((c) => {
                    const hasSaved = Boolean(liveFleetRates.ratesByCountry?.[c.code.toUpperCase()]);
                    return (
                      <option key={c.code} value={c.code.toUpperCase()}>
                        {c.flag} {c.name} ({c.currency}){hasSaved ? ' ✓ Saved' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                  Currency Code for {activeRateCountryMeta.code} (PKR / AED / SAR / USD...)
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={rateCurrencyDraft}
                  onChange={(e) => {
                    rateDirtyRef.current = true;
                    setRateCurrencyDraft(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''));
                  }}
                  placeholder="AED"
                  className="w-full min-h-[38px] rounded-lg border border-blue-400 bg-white px-3 text-xs font-black text-slate-950 uppercase tracking-wider"
                />
              </div>
            </div>
          </div>

          {/* 0) Editable Taxi VAT / Tax Percentage (0, 1, 2, 3...) */}
          <div className="rounded-xl border-2 border-amber-300 bg-amber-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-950">
                Taxi VAT / Tax Percentage ({rateDraft.vatPct}%)
              </div>
              <p className="text-[11px] text-slate-700">
                Admin can set 0%, 1%, 2%, 3%, 5% or any custom VAT % applied to Taxi fares in {activeRateCountryMeta.name}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {[0, 1, 2, 3, 5, 10, 15].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => updateRateDraft((prev) => ({ ...prev, vatPct: pct }))}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-black cursor-pointer ${
                    rateDraft.vatPct === pct
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-300 text-slate-800 hover:bg-amber-100'
                  }`}
                >
                  {pct}%
                </button>
              ))}
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={rateDraft.vatPct}
                onChange={(e) => {
                  const raw = e.target.value;
                  const parsed = raw === '' ? 0 : Number(raw);
                  updateRateDraft((prev) => ({
                    ...prev,
                    vatPct: Number.isFinite(parsed)
                      ? Math.max(0, Math.min(100, Math.round(parsed * 100) / 100))
                      : 0,
                  }));
                }}
                className="w-20 min-h-[34px] rounded-lg border-2 border-amber-400 bg-white px-2 text-xs font-black text-slate-950 tabular-nums"
              />
            </div>
          </div>

          {/* 1) Fleet Vehicles: Only 1 City Taxi + 1 Bike Taxi */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {rateDraft.classes.map((cls) => {
              const baseTotalPreview =
                Math.round(cls.baseFareAed * (1 + (rateDraft.vatPct ?? 0) / 100) * 100) / 100;
              const sample10Km =
                Math.round(
                  (cls.baseFareAed + 10 * cls.perKmAed) * (1 + (rateDraft.vatPct ?? 0) / 100) * 100
                ) / 100;
              return (
                <div
                  key={cls.id}
                  className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-12 h-9 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0">
                        <ResilientImage
                          src={cls.imageUrl}
                          alt={cls.name}
                          className="w-full h-full object-cover"
                          fallbackIcon={cls.iconName}
                          fallbackLabel={cls.name}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-950 truncate">{cls.name}</div>
                        <div className="text-[11px] text-slate-600 truncate">{cls.id}</div>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={cls.enabled}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id ? { ...item, enabled: e.target.checked } : item
                            ),
                          }))
                        }
                        className="w-4 h-4 accent-amber-500"
                      />
                      <span>Active</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Vehicle Name
                      </label>
                      <input
                        type="text"
                        value={cls.name}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id ? { ...item, name: e.target.value } : item
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Tagline / Description
                      </label>
                      <input
                        type="text"
                        value={cls.tagline}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id ? { ...item, tagline: e.target.value } : item
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-bold text-slate-600 uppercase">
                      Vehicle Photo URL / Upload
                    </label>
                    <input
                      type="text"
                      value={cls.imageUrl}
                      onChange={(e) =>
                        updateRateDraft((prev) => ({
                          ...prev,
                          classes: prev.classes.map((item) =>
                            item.id === cls.id ? { ...item, imageUrl: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="/assets/..."
                      className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                    />
                    <AdminPhotoUploadBox
                      variant="compact"
                      value={cls.imageUrl}
                      onChange={(nextUrl) =>
                        updateRateDraft((prev) => ({
                          ...prev,
                          classes: prev.classes.map((item) =>
                            item.id === cls.id ? { ...item, imageUrl: nextUrl } : item
                          ),
                        }))
                      }
                      emptyText="Upload Vehicle Photo"
                      fallbackIcon={cls.iconName}
                    />
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Base Fare ({rateCurrencyDraft})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.5"
                        value={cls.baseFareAed}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id
                                ? { ...item, baseFareAed: Math.max(0, Number(e.target.value) || 0) }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-amber-800 uppercase mb-1">
                        Per KM ({rateCurrencyDraft})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={cls.perKmAed}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id
                                ? { ...item, perKmAed: Math.max(0, Number(e.target.value) || 0) }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] rounded-lg border border-amber-400 bg-white px-2 text-xs font-extrabold text-slate-900 tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        ETA (m)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={cls.etaMins}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id
                                ? { ...item, etaMins: Math.max(1, Number(e.target.value) || 1) }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Seats
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={cls.seats}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id
                                ? { ...item, seats: Math.max(1, Number(e.target.value) || 1) }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                        Bags
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={cls.bags}
                        onChange={(e) =>
                          updateRateDraft((prev) => ({
                            ...prev,
                            classes: prev.classes.map((item) =>
                              item.id === cls.id
                                ? { ...item, bags: Math.max(0, Number(e.target.value) || 0) }
                                : item
                            ),
                          }))
                        }
                        className="w-full min-h-[36px] rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="text-[11px] font-semibold text-slate-600 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200">
                    <span>
                      Customer Base Total:{' '}
                      <strong className="text-slate-950 tabular-nums">
                        {formatDynamicCurrency(baseTotalPreview, rateCurrencyDraft)}
                      </strong>
                    </span>
                    <span>
                      10 KM Sample ({rateDraft.vatPct}% VAT):{' '}
                      <strong className="text-slate-950 tabular-nums">
                        {formatDynamicCurrency(sample10Km, rateCurrencyDraft)}
                      </strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2) Ride Options Editor (Ride Now & Schedule only — Airport Pickup Removed) */}
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/60 space-y-3">
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-950">
                Ride Options (Airport Pickup Removed)
              </h4>
              <p className="text-[11px] text-slate-600">
                Show/Hide or rename Ride Options displayed above Pickup &amp; Drop-off search boxes.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {rateDraft.rideOptions.map((opt) => (
                <div
                  key={opt.id}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-center gap-2.5"
                >
                  <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0">
                    {opt.icon}
                  </span>
                  <input
                    type="text"
                    value={opt.label}
                    onChange={(e) =>
                      updateRateDraft((prev) => ({
                        ...prev,
                        rideOptions: prev.rideOptions.map((o) =>
                          o.id === opt.id ? { ...o, label: e.target.value } : o
                        ),
                      }))
                    }
                    className="flex-1 min-h-[34px] rounded-lg border border-slate-300 px-2.5 text-xs font-bold text-slate-900"
                  />
                  <label className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={opt.enabled}
                      onChange={(e) =>
                        updateRateDraft((prev) => ({
                          ...prev,
                          rideOptions: prev.rideOptions.map((o) =>
                            o.id === opt.id ? { ...o, enabled: e.target.checked } : o
                          ),
                        }))
                      }
                      className="w-4 h-4 accent-amber-500"
                    />
                    <span>Show</span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* 3) Payment Methods Editor (Cash, Card, Apple Pay, Wallet & Mobile Payment) */}
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/60 space-y-3">
            <div>
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-950">
                Taxi Payment Methods (Includes Mobile Payment)
              </h4>
              <p className="text-[11px] text-slate-600">
                Toggle which payment methods customers see at Taxi checkout and customize labels.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {rateDraft.paymentMethods.map((pm) => (
                <div
                  key={pm.id}
                  className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={pm.label}
                    onChange={(e) =>
                      updateRateDraft((prev) => ({
                        ...prev,
                        paymentMethods: prev.paymentMethods.map((m) =>
                          m.id === pm.id ? { ...m, label: e.target.value } : m
                        ),
                      }))
                    }
                    className="flex-1 min-h-[34px] rounded-lg border border-slate-300 px-2.5 text-xs font-bold text-slate-900"
                  />
                  <label className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={pm.enabled}
                      onChange={(e) =>
                        updateRateDraft((prev) => ({
                          ...prev,
                          paymentMethods: prev.paymentMethods.map((m) =>
                            m.id === pm.id ? { ...m, enabled: e.target.checked } : m
                          ),
                        }))
                      }
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>ON</span>
                  </label>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: TAXI TOP BANNER EDITOR */}
      {subTab === 'banner' && (
        <AdminServiceBannersPanel focusServiceId="taxi" onNotify={onNotify} />
      )}

      {/* TAB 3: REFERRAL CODES & BONUSES */}
      {subTab === 'referrals' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950">
                  Taxi Referral Program Rules
                </h3>
                <p className="text-xs text-slate-600">
                  Configure bonus earned per invited rider and minimum withdrawal limit.
                </p>
              </div>
              <ActionButton variant="save" size="sm" onClick={handleSaveReferralSettings}>
                Save Referral Rules
              </ActionButton>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Referrer Reward (Per Invite)
                </label>
                <input
                  type="number"
                  min={1}
                  value={rewardPerInviteDraft}
                  onChange={(e) => {
                    referralDirtyRef.current = true;
                    setRewardPerInviteDraft(Number(e.target.value) || 1);
                  }}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Friend Welcome Bonus (On Apply)
                </label>
                <input
                  type="number"
                  min={1}
                  value={inviteeBonusDraft}
                  onChange={(e) => {
                    referralDirtyRef.current = true;
                    setInviteeBonusDraft(Number(e.target.value) || 1);
                  }}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Minimum Withdraw Amount
                </label>
                <input
                  type="number"
                  min={1}
                  value={minWithdrawDraft}
                  onChange={(e) => {
                    referralDirtyRef.current = true;
                    setMinWithdrawDraft(Number(e.target.value) || 1);
                  }}
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-900 tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-950">
              Rider Referral Codes &amp; Bonus Balances ({referralStore.profiles.length})
            </h3>
            <div className="space-y-2.5">
              {referralStore.profiles.map((prof) => {
                const profMeta = resolveCountryMeta({ phone: prof.userPhone });
                const formattedProfPhone = formatPhoneWithCountryCode(prof.userPhone, profMeta.code);
                return (
                <div
                  key={prof.userKey}
                  className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-950">{prof.userName}</span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800">
                        <CountryFlagBadge code={profMeta.code} flag={profMeta.flag} name={profMeta.name} size={13} />
                        <span>{profMeta.code} ({profMeta.dialCode}) · {profMeta.currency}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-100 border border-indigo-300 text-indigo-950 font-mono text-xs font-black">
                        {prof.referralCode}
                      </span>
                      {prof.referredByCode && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          Referred by: {prof.referredByCode}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap gap-x-4 gap-y-0.5 tabular-nums">
                      <span>Phone: <span className="font-mono">{formattedProfPhone}</span></span>
                      <span>Invited Friends: <strong>{prof.invitedCount}</strong></span>
                      <span>Total Earned: <strong>{formatAmountForCountry(prof.totalEarnedAed, profMeta.currency)}</strong></span>
                      <span>Withdrawn: <strong>{formatAmountForCountry(prof.withdrawnAed, profMeta.currency)}</strong></span>
                      <span className="text-emerald-700 font-bold">
                        Available: {formatAmountForCountry(prof.availableBonusAed, profMeta.currency)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={1}
                      placeholder="+ Bonus"
                      value={grantAmounts[prof.userKey] ?? ''}
                      onChange={(e) =>
                        setGrantAmounts((prev) => ({ ...prev, [prof.userKey]: e.target.value }))
                      }
                      className="w-24 min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const amt = Number(grantAmounts[prof.userKey] || 15);
                        const res = adminGrantTaxiReferralBonus({
                          userKey: prof.userKey,
                          amountAed: amt,
                          countAsInvite: true,
                        });
                        if (res.ok) {
                          setGrantAmounts((prev) => ({ ...prev, [prof.userKey]: '' }));
                        }
                        onNotify(res.message);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      Credit Bonus
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: REFERRAL WITHDRAWAL REQUESTS */}
      {subTab === 'withdrawals' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">
                Customer Referral Bonus Withdrawal Requests
              </h3>
              <p className="text-xs text-slate-600">
                Approve, Mark Paid (automatically credits Smart Choice Wallet if chosen), or Reject (refunds bonus).
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'Pending', 'Approved', 'Paid', 'Rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setWithdrawFilter(st)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer ${
                    withdrawFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {st === 'all' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>

          {filteredWithdrawals.length === 0 ? (
            <div className="py-10 text-center space-y-1.5 text-slate-500">
              <span className="material-symbols-outlined text-4xl text-slate-300">
                account_balance_wallet
              </span>
              <p className="text-sm font-bold text-slate-700">No Referral Withdrawal Requests</p>
              <p className="text-xs">
                Requests submitted via the "Referral Withdraw" button in Taxi Profile appear here for Admin action.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredWithdrawals.map((req) => {
                const wMeta = resolveCountryMeta({ phone: req.userPhone });
                const formattedWPhone = formatPhoneWithCountryCode(req.userPhone, wMeta.code);
                return (
                <div
                  key={req.id}
                  className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-black text-slate-950">#{req.id}</span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800">
                        <CountryFlagBadge code={wMeta.code} flag={wMeta.flag} name={wMeta.name} size={13} />
                        <span>{wMeta.code} ({wMeta.dialCode}) · {wMeta.currency}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-mono font-bold">
                        {req.referralCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-extrabold ${
                          req.status === 'Paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'Approved'
                              ? 'bg-blue-100 text-blue-800'
                              : req.status === 'Rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {req.userName} · <span className="font-mono text-xs">{formattedWPhone}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1">
                      <span>Name: <strong className="text-slate-950">{req.userName}</strong></span>
                      <span>Mobile: <strong className="font-mono text-slate-950">{formattedWPhone}</strong></span>
                      <span>Gmail: <strong className="text-slate-950">{req.userEmail || '—'}</strong></span>
                      <span>ID Card No: <strong className="font-mono text-slate-950">{req.userIdNumber || '—'}</strong></span>
                    </div>
                    <div className="text-xs text-slate-600">
                      Method: <strong>{req.method}</strong> · Account: <strong>{req.accountDetail}</strong>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Requested: {new Date(req.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-lg font-black text-slate-950 tabular-nums mr-2">
                      {formatAmountForCountry(req.amountAed, wMeta.currency)}
                    </span>

                    {(req.status === 'Pending' || req.status === 'Approved') && (
                      <>
                        {req.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = adminUpdateTaxiReferralWithdrawal({
                                requestId: req.id,
                                nextStatus: 'Approved',
                              });
                              onNotify(res.message);
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const res = adminUpdateTaxiReferralWithdrawal({
                              requestId: req.id,
                              nextStatus: 'Paid',
                            });
                            onNotify(res.message);
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Mark Paid
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = adminUpdateTaxiReferralWithdrawal({
                              requestId: req.id,
                              nextStatus: 'Rejected',
                            });
                            onNotify(res.message);
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
