import React, { useEffect, useMemo, useState } from 'react';
import { findCountryByCode, getCurrencyMeta } from '../../data/countriesData';
import {
  type AdminProviderRecord,
  type AdminStaffAccount,
  buildProviderRecordFromPartnerAccount,
  getPartnerCommissionConfig,
  resolveRecordCountryCode,
  type SuperAdminPanelState,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import {
  type PartnerAccount,
  updatePartnerAccountFromAdmin,
} from '../../utils/authStorage';
import { createSevenDayWindow } from '../../utils/newBusinessPromo';
import {
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
} from '../../utils/partnerDocumentsFirebase';
import { patchPartnerApprovalOnServer } from '../../utils/realtimeOrderSync';
import { useServiceFinance } from '../../utils/serviceFinanceStore';
import { useTaxiRidesStore } from '../../utils/taxiAdminStore';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';
import { AdminPaginationBar } from './AdminPaginationBar';
import {
  AdminPartnerDetailsPage,
  classifyPartnerServiceKey,
  computePartnerDeliverySummary,
  computePartnerPaymentSummary,
  getPartnerServiceDisplayLabel,
  PARTNER_MANAGEMENT_SERVICE_META,
  type PartnerServiceCategoryKey,
} from './AdminPartnerDetailsPage';

interface AdminSectionPartnerManagementProps {
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  partners: PartnerAccount[];
  onNotify: (msg: string) => void;
}

const SERVICE_FILTER_TABS: Array<{
  key: 'ALL' | PartnerServiceCategoryKey;
  label: string;
  icon: string;
}> = [
  { key: 'ALL', label: 'All 8 Services', icon: 'apps' },
  ...PARTNER_MANAGEMENT_SERVICE_META.map((m) => ({
    key: m.key,
    label: m.label,
    icon: m.icon,
  })),
];

export const AdminSectionPartnerManagement: React.FC<AdminSectionPartnerManagementProps> = ({
  panel,
  activeStaff,
  partners,
  onNotify,
}) => {
  const finance = useServiceFinance();
  const taxiRides = useTaxiRidesStore();

  const [selectedPartnerId, setSelectedPartnerId] = useState<string | null>(null);
  const [serviceFilter, setServiceFilter] = useState<'ALL' | PartnerServiceCategoryKey>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'pending' | 'approved' | 'rejected' | 'blocked' | 'more_docs_requested'
  >('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [partnerPage, setPartnerPage] = useState(1);

  useEffect(() => {
    setPartnerPage(1);
  }, [serviceFilter, statusFilter, countryFilter, cityFilter, searchQuery]);

  // Quick Reject modal state on directory list
  const [quickRejectTarget, setQuickRejectTarget] = useState<AdminProviderRecord | null>(null);
  const [quickRejectReason, setQuickRejectReason] = useState('');

  const partnerAccountById = useMemo(
    () => new Map(partners.map((pt) => [pt.id, pt])),
    [partners]
  );

  // Merge panel.providers + registered sc_partner_accounts_v1 across all 8 services
  const allMergedPartners = useMemo<AdminProviderRecord[]>(() => {
    const existingIds = new Set(panel.providers.map((p) => p.id));
    const extras: AdminProviderRecord[] = partners
      .filter((pt) => !existingIds.has(pt.id))
      .map((pt) => buildProviderRecordFromPartnerAccount(pt));

    const mergedExisting = panel.providers.map((prov) => {
      const accountMatch = partnerAccountById.get(prov.id);
      if (!accountMatch) return prov;
      const mergedRp =
        accountMatch.registrationProfile || prov.registrationProfile
          ? {
              ...(prov.registrationProfile || {}),
              ...(accountMatch.registrationProfile || {}),
              documentStatuses: {
                ...(prov.registrationProfile?.documentStatuses || {}),
                ...(accountMatch.registrationProfile?.documentStatuses || {}),
              },
            }
          : undefined;
      return {
        ...prov,
        ...(typeof accountMatch.autoVerified === 'boolean'
          ? { autoVerified: accountMatch.autoVerified }
          : {}),
        ...(accountMatch.photoUrl && isDummyOrMissingPhotoUrl(prov.photoUrl)
          ? { photoUrl: accountMatch.photoUrl }
          : {}),
        ...(accountMatch.photoFilePath && !prov.photoFilePath
          ? { photoFilePath: accountMatch.photoFilePath }
          : {}),
        ...(mergedRp
          ? { registrationProfile: mergedRp as AdminProviderRecord['registrationProfile'] }
          : {}),
      };
    });

    return [...mergedExisting, ...extras];
  }, [panel.providers, partners, partnerAccountById]);

  const serviceCounts = useMemo(() => {
    const map = new Map<
      'ALL' | PartnerServiceCategoryKey,
      { total: number; pending: number }
    >();
    map.set('ALL', { total: allMergedPartners.length, pending: 0 });
    for (const m of PARTNER_MANAGEMENT_SERVICE_META) {
      map.set(m.key, { total: 0, pending: 0 });
    }
    let totalPending = 0;
    for (const p of allMergedPartners) {
      const key = classifyPartnerServiceKey(p);
      const isPending = p.status === 'pending' || p.status === 'more_docs_requested';
      if (isPending) totalPending += 1;
      const cur = map.get(key) || { total: 0, pending: 0 };
      map.set(key, {
        total: cur.total + 1,
        pending: cur.pending + (isPending ? 1 : 0),
      });
    }
    map.set('ALL', { total: allMergedPartners.length, pending: totalPending });
    return map;
  }, [allMergedPartners]);

  const availableCountries = useMemo(() => {
    const codes = new Set<string>();
    for (const p of allMergedPartners) {
      const acct = partnerAccountById.get(p.id);
      const cc = resolveRecordCountryCode({
        countryCode: p.countryCode || acct?.countryCode || p.registrationProfile?.countryCode,
        city: p.city || acct?.partnerCity || p.registrationProfile?.city,
        area: p.area,
        contactNumber: p.contactNumber || acct?.mobile,
      });
      codes.add(cc);
    }
    return Array.from(codes)
      .map((code) => {
        const meta = findCountryByCode(code);
        return { code, name: meta?.name || code, flag: meta?.flag || '' };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allMergedPartners, partnerAccountById]);

  const availableCities = useMemo(() => {
    const cities = new Set<string>();
    for (const p of allMergedPartners) {
      const acct = partnerAccountById.get(p.id);
      const cc = resolveRecordCountryCode({
        countryCode: p.countryCode || acct?.countryCode || p.registrationProfile?.countryCode,
        city: p.city || acct?.partnerCity || p.registrationProfile?.city,
        area: p.area,
        contactNumber: p.contactNumber || acct?.mobile,
      });
      if (countryFilter !== 'ALL' && cc !== countryFilter) continue;
      const c = (p.city || p.registrationProfile?.city || '').trim();
      if (c) cities.add(c);
    }
    return Array.from(cities).sort((a, b) => a.localeCompare(b));
  }, [allMergedPartners, partnerAccountById, countryFilter]);

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMergedPartners
      .filter((p) => {
        const svcKey = classifyPartnerServiceKey(p);
        if (serviceFilter !== 'ALL' && svcKey !== serviceFilter) return false;
        const acct = partnerAccountById.get(p.id);
        const cc = resolveRecordCountryCode({
          countryCode: p.countryCode || acct?.countryCode || p.registrationProfile?.countryCode,
          city: p.city || acct?.partnerCity || p.registrationProfile?.city,
          area: p.area,
          contactNumber: p.contactNumber || acct?.mobile,
        });
        if (countryFilter !== 'ALL' && cc !== countryFilter) return false;
        const cityVal = (p.city || p.registrationProfile?.city || '').trim();
        if (cityFilter !== 'ALL' && cityVal.toLowerCase() !== cityFilter.toLowerCase()) {
          return false;
        }
        if (statusFilter !== 'ALL') {
          if (statusFilter === 'blocked') {
            if (p.status !== 'blocked' && p.status !== 'suspended') return false;
          } else if (p.status !== statusFilter) {
            return false;
          }
        }
        if (!q) return true;
        const rp = p.registrationProfile;
        const idAcct = resolvePartnerIdAccountInfo({
          partnerId: p.id,
          idAccountNumber: p.idAccountNumber || acct?.idAccountNumber,
          idNumber: rp?.idNumber || acct?.vehicleDetails?.idNumber,
          serviceId: p.originalServiceId || p.serviceId,
          countryCode: cc,
        });
        const blob = [
          p.name,
          p.id,
          idAcct.idAccountNumber,
          p.contactNumber,
          p.email,
          p.city,
          p.area,
          p.roleLabel,
          p.plateNumber,
          p.vehicleModel,
          p.licenseNumber,
          p.skill,
          rp?.idNumber,
          rp?.businessName,
          rp?.eatsDetails?.restaurantName,
          rp?.martDetails?.storeName,
          rp?.spaDetails?.spaName,
          rp?.marketplaceDetails?.shopName,
          getPartnerServiceDisplayLabel(svcKey),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return blob.includes(q);
      })
      .sort((a, b) => {
        const rank = (s: AdminProviderRecord['status']) =>
          s === 'pending'
            ? 0
            : s === 'more_docs_requested'
              ? 1
              : s === 'rejected'
                ? 2
                : s === 'approved'
                  ? 3
                  : 4;
        return rank(a.status) - rank(b.status);
      });
  }, [
    allMergedPartners,
    partnerAccountById,
    serviceFilter,
    countryFilter,
    cityFilter,
    statusFilter,
    searchQuery,
  ]);

  const selectedPartner = useMemo(
    () =>
      selectedPartnerId
        ? allMergedPartners.find((p) => p.id === selectedPartnerId) || null
        : null,
    [allMergedPartners, selectedPartnerId]
  );

  const handleQuickStatusUpdate = (
    prov: AdminProviderRecord,
    nextStatus: AdminProviderRecord['status'],
    reason?: string
  ) => {
    const promoWindow = createSevenDayWindow();
    const shouldStampPromo =
      nextStatus === 'approved' &&
      (prov.status !== 'approved' || !prov.approvedAt || !prov.featuredUntil);
    const promoPatch = shouldStampPromo
      ? {
          createdAt: prov.createdAt || promoWindow.createdAt,
          approvedAt: promoWindow.approvedAt,
          featuredUntil: promoWindow.featuredUntil,
        }
      : {};
    const storedReason =
      nextStatus === 'rejected' || nextStatus === 'blocked'
        ? (reason || '').trim() || (nextStatus === 'rejected' ? 'Rejected by Admin' : 'Blocked by Admin')
        : undefined;

    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === prov.id);
      const patch: Partial<AdminProviderRecord> = {
        status: nextStatus,
        autoVerified: false,
        rejectReason: storedReason,
        online: nextStatus === 'approved' ? prov.online : false,
        ...promoPatch,
      };
      const nextList = exists
        ? prev.providers.map((p) => (p.id === prov.id ? { ...p, ...patch } : p))
        : [...prev.providers, { ...prov, ...patch }];
      return { ...prev, providers: nextList };
    });

    updatePartnerAccountFromAdmin(prov.id, {
      approvalStatus: nextStatus,
      autoVerified: false,
      rejectReason: storedReason || '',
      ...(shouldStampPromo
        ? {
            approvedAt: promoWindow.approvedAt,
            featuredUntil: promoWindow.featuredUntil,
          }
        : {}),
    });

    void patchPartnerApprovalOnServer({
      partnerId: prov.id,
      approvalStatus: nextStatus,
      rejectReason: storedReason,
    });

    onNotify(
      nextStatus === 'approved'
        ? `Partner "${prov.name}" Approved`
        : nextStatus === 'rejected'
          ? `Partner "${prov.name}" Rejected (${storedReason})`
          : `Partner "${prov.name}" Blocked`
    );
  };

  // Dedicated Separate Partner Details Page view
  if (selectedPartner) {
    return (
      <AdminPartnerDetailsPage
        partner={selectedPartner}
        partnerAccount={partnerAccountById.get(selectedPartner.id)}
        panel={panel}
        activeStaff={activeStaff}
        finance={finance}
        taxiRides={taxiRides}
        commissionConfig={getPartnerCommissionConfig(selectedPartner.id, panel)}
        onBack={() => setSelectedPartnerId(null)}
        onNotify={onNotify}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-950">
              Admin Partner Management (All 8 Services)
            </h2>
            <p className="text-xs text-slate-600">
              Select any registered partner from EATS, MART, SPA CENTER, MARKETPLACE, TAXI SERVICE, DELIVERY BOY, HOME SERVICE, or SMART DRIVE to open their dedicated Partner Details page.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
            <span className="text-slate-700">
              Total Partners: <strong className="text-slate-950">{allMergedPartners.length}</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span className="text-amber-800">
              Pending Approval:{' '}
              <strong>{serviceCounts.get('ALL')?.pending ?? 0}</strong>
            </span>
          </div>
        </div>

        {/* Service Type Filter Bar (All 8 Services) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {SERVICE_FILTER_TABS.map((tab) => {
            const counts = serviceCounts.get(tab.key) ?? { total: 0, pending: 0 };
            const active = serviceFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setServiceFilter(tab.key)}
                className={`rounded-xl border p-2.5 text-left cursor-pointer transition-colors flex flex-col justify-between gap-1 ${
                  active
                    ? 'bg-slate-950 text-white border-slate-950'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      active ? 'text-orange-400' : 'text-orange-600'
                    }`}
                  >
                    {tab.icon}
                  </span>
                  {counts.pending > 0 && (
                    <span
                      className={`text-[10px] font-extrabold tabular-nums ${
                        active ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    >
                      {counts.pending} Pending
                    </span>
                  )}
                </div>
                <div>
                  <div className="text-[11px] font-extrabold leading-tight truncate">
                    {tab.label}
                  </div>
                  <div
                    className={`text-[10px] font-semibold tabular-nums ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {counts.total} Partners
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <span className="material-symbols-outlined text-[17px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Name, ID Account, Partner ID, Mobile, ID/CNIC..."
              className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setCityFilter('ALL');
            }}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
          >
            <option value="ALL">All Countries</option>
            {availableCountries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name} ({c.code})
              </option>
            ))}
          </select>

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
          >
            <option value="ALL">All Cities</option>
            {availableCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as
                  | 'ALL'
                  | 'pending'
                  | 'approved'
                  | 'rejected'
                  | 'blocked'
                  | 'more_docs_requested'
              )
            }
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
          >
            <option value="ALL">All Statuses</option>
            <option value="pending">Pending Approval</option>
            <option value="approved">Approved / Active</option>
            <option value="more_docs_requested">More Docs Requested</option>
            <option value="rejected">Rejected</option>
            <option value="blocked">Blocked / Suspended</option>
          </select>
        </div>
      </section>

      {/* Partners Directory List */}
      {filteredPartners.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-1.5">
          <span className="material-symbols-outlined text-3xl text-slate-400">storefront</span>
          <h3 className="text-sm font-extrabold text-slate-900">No Partners Found</h3>
          <p className="text-xs text-slate-600">
            Try clearing your filters or search text to view partners across all 8 services.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPartners
            .slice(
              (Math.min(partnerPage, Math.max(1, Math.ceil(filteredPartners.length / 20))) - 1) * 20,
              Math.min(partnerPage, Math.max(1, Math.ceil(filteredPartners.length / 20))) * 20
            )
            .map((prov) => {
            const svcKey = classifyPartnerServiceKey(prov);
            const svcLabel = getPartnerServiceDisplayLabel(svcKey);
            const rp = prov.registrationProfile;
            const acctMatch = partnerAccountById.get(prov.id);
            const cMeta = resolveCountryMeta({
              countryCode: prov.countryCode || acctMatch?.countryCode || rp?.countryCode,
              currency: acctMatch?.currency,
              city: prov.city || acctMatch?.partnerCity || rp?.city,
              area: prov.area || rp?.area,
              contactNumber: prov.contactNumber || acctMatch?.mobile,
            });
            const cc = cMeta.code;
            const currencyMeta = getCurrencyMeta(cMeta.currency);
            const avatar =
              rp?.selfiePhoto?.firebaseUrl ||
              rp?.selfiePhoto?.url ||
              prov.photoUrl ||
              '';
            const deliv = computePartnerDeliverySummary(
              prov,
              svcKey,
              finance,
              panel,
              taxiRides
            );
            const pay = computePartnerPaymentSummary(prov, finance);
            const commCfg = getPartnerCommissionConfig(prov.id, panel);
            const commPct = Number(commCfg?.commissionPct ?? prov.commissionPct ?? 0);
            const commFixed = Number(
              commCfg?.commissionFixedAmount ?? prov.commissionFixedAmount ?? 0
            );
            const businessOrVehicle =
              rp?.businessName ||
              rp?.eatsDetails?.restaurantName ||
              rp?.martDetails?.storeName ||
              rp?.spaDetails?.spaName ||
              rp?.marketplaceDetails?.shopName ||
              [
                rp?.driveDetails?.vehicleType || prov.vehicleModel,
                prov.plateNumber || rp?.driveDetails?.plateNumber || rp?.taxiDetails?.plateNumber,
              ]
                .filter(Boolean)
                .join(' · ') ||
              prov.skill ||
              prov.roleLabel;

            const statusCls =
              prov.status === 'approved'
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                : prov.status === 'rejected' ||
                    prov.status === 'blocked' ||
                    prov.status === 'suspended'
                  ? 'bg-red-100 text-red-900 border-red-300'
                  : 'bg-amber-100 text-amber-950 border-amber-300';

            return (
              <article
                key={prov.id}
                className="rounded-2xl bg-white border border-slate-200 hover:border-slate-300 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setSelectedPartnerId(prov.id)}
                    className="w-14 h-14 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center cursor-pointer"
                  >
                    <img
                      src={
                        avatar && !isDummyOrMissingPhotoUrl(avatar)
                          ? avatar
                          : getServiceDefaultFallbackPhoto(prov.serviceId, 'profile_photo')
                      }
                      alt={prov.name}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        const fallback = getServiceDefaultFallbackPhoto(prov.serviceId, 'profile_photo');
                        if (!e.currentTarget.src.endsWith(fallback)) {
                          e.currentTarget.src = fallback;
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPartnerId(prov.id)}
                        className="text-sm font-extrabold text-slate-950 hover:text-blue-700 cursor-pointer text-left"
                      >
                        {prov.name}
                      </button>
                      <span className="text-[11px] font-extrabold text-orange-700 uppercase">
                        · {svcLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${statusCls}`}
                      >
                        {prov.status.replace(/_/g, ' ')}
                      </span>
                      {prov.status === 'approved' && prov.autoVerified && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-0.5">
                          <span className="material-symbols-outlined text-[12px]">verified</span>
                          <span>Auto Verified</span>
                        </span>
                      )}
                    </div>

                    {(() => {
                      const idAcct = resolvePartnerIdAccountInfo({
                        partnerId: prov.id,
                        idAccountNumber: prov.idAccountNumber || acctMatch?.idAccountNumber,
                        idNumber: rp?.idNumber || acctMatch?.vehicleDetails?.idNumber,
                        serviceId: prov.originalServiceId || prov.serviceId,
                        countryCode: cc,
                      });
                      return (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-amber-300 font-black">
                            ID Account: {idAcct.idAccountNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-bold">
                            Partner ID: {prov.id}
                          </span>
                        </div>
                      );
                    })()}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                        <CountryFlagBadge
                          code={cc}
                          flag={cMeta.flag}
                          name={cMeta.name}
                          size={14}
                        />
                        <span>{cMeta.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                          {cMeta.code} ({cMeta.dialCode}) · {cMeta.currency}
                        </span>
                      </span>
                      <span>·</span>
                      <span>{prov.city || rp?.city || '—'}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums text-slate-800">
                        {formatPhoneWithCountryCode(prov.contactNumber || acctMatch?.mobile, cc)}
                      </span>
                      {rp?.idNumber && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-slate-700">ID: {rp.idNumber}</span>
                        </>
                      )}
                      {businessOrVehicle && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-slate-800">{businessOrVehicle}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-700 tabular-nums pt-0.5">
                      <span>
                        Deliveries: <strong>{deliv.total}</strong> ({deliv.active} Active ·{' '}
                        {deliv.completed} Done · {deliv.cancelled} Cancel)
                      </span>
                      <span>
                        Earnings:{' '}
                        <strong>{formatAmountForCountry(pay.totalEarnings, cMeta.currency)}</strong>{' '}
                        (Pending:{' '}
                        <strong className="text-amber-800">
                          {formatAmountForCountry(pay.pendingPayment, cMeta.currency)}
                        </strong>{' '}
                        · Paid:{' '}
                        <strong className="text-emerald-800">
                          {formatAmountForCountry(pay.paidAmount, cMeta.currency)}
                        </strong>
                        )
                      </span>
                      <span>
                        Commission:{' '}
                        <strong>
                          {commPct}% + {currencyMeta.symbol} {commFixed.toFixed(2)} Fixed
                        </strong>
                      </span>
                    </div>

                    {prov.rejectReason && prov.status === 'rejected' && (
                      <div className="text-[11px] font-semibold text-red-700">
                        Reject Reason: {prov.rejectReason}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedPartnerId(prov.id)}
                    className="min-h-[38px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]">open_in_new</span>
                    <span>Partner Details</span>
                  </button>

                  {prov.status !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatusUpdate(prov, 'approved')}
                      className="min-h-[38px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
                    >
                      Accept
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setQuickRejectTarget(prov);
                      setQuickRejectReason(prov.rejectReason || '');
                    }}
                    className="min-h-[38px] px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
                  >
                    Reject
                  </button>

                  {prov.status === 'blocked' || prov.status === 'suspended' ? (
                    <button
                      type="button"
                      onClick={() => handleQuickStatusUpdate(prov, 'approved')}
                      className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                    >
                      Unblock
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickStatusUpdate(prov, 'blocked', 'Blocked by Admin')
                      }
                      className="min-h-[38px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
                    >
                      Block
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <AdminPaginationBar
        page={Math.min(partnerPage, Math.max(1, Math.ceil(filteredPartners.length / 20)))}
        totalItems={filteredPartners.length}
        pageSize={20}
        itemLabel="partners"
        onPageChange={setPartnerPage}
      />

      {/* Quick Reject With Reason Modal */}
      {quickRejectTarget && (
        <div
          className="fixed inset-0 z-[180] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQuickRejectTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950">
                  Reject Partner: {quickRejectTarget.name}
                </h3>
                <p className="text-xs text-slate-600">
                  Enter the rejection reason to send to the partner.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickRejectTarget(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <input
              type="text"
              value={quickRejectReason}
              onChange={(e) => setQuickRejectReason(e.target.value)}
              placeholder="Write rejection reason (required)..."
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuickRejectTarget(null)}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const reason = quickRejectReason.trim();
                  if (!reason) {
                    onNotify('Please enter a rejection reason.');
                    return;
                  }
                  handleQuickStatusUpdate(quickRejectTarget, 'rejected', reason);
                  setQuickRejectTarget(null);
                  setQuickRejectReason('');
                }}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
