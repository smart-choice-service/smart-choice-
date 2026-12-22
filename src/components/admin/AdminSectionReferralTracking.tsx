import { useMemo, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import type { UserProfile } from '../../types';
import {
  hydrateReferralActivityFromServer,
  ReferralActivityRecord,
  ReferralParticipantRole,
  SuperAdminPanelState,
  useAdminReferralAmounts,
  useReferralActivityLogs,
} from '../../utils/adminPanelStore';
import { CustomerAccount, PartnerAccount } from '../../utils/authStorage';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { useAllTaxiReferralAdminData } from '../../utils/taxiAdminStore';
import { CountryFlagBadge } from '../CountryFlagBadge';

interface AdminSectionReferralTrackingProps {
  panel: SuperAdminPanelState;
  customers?: CustomerAccount[];
  partners?: PartnerAccount[];
  smartDriveUsers?: UserProfile[];
  onNotify?: (msg: string) => void;
}

export function AdminSectionReferralTracking({
  panel,
  customers = [],
  partners = [],
  smartDriveUsers = [],
  onNotify,
}: AdminSectionReferralTrackingProps) {
  const { formatPrice } = useGlobalCurrency();
  const logs = useReferralActivityLogs();
  const taxiRefState = useAllTaxiReferralAdminData();
  const { customerAmount, partnerAmount, customerWelcomeAmount } = useAdminReferralAmounts();

  const [actionFilter, setActionFilter] = useState<'ALL' | 'JOIN' | 'SEND'>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'customer' | 'partner'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Merge logged referral events with any historical referredByCode records so Admin sees 100% of data
  const combinedRecords = useMemo(() => {
    const map = new Map<string, ReferralActivityRecord>();
    for (const item of logs) {
      if (item && item.id) {
        map.set(item.id, item);
      }
    }

    const resolveDirectoryPerson = (codeOrId?: string) => {
      const q = String(codeOrId || '').trim().toUpperCase();
      if (!q) return null;
      const matchedPartner = partners.find(
        (p) =>
          p.id.toUpperCase() === q ||
          `SC-P-${p.id.slice(-8)}`.toUpperCase() === q ||
          `SC-PARTNER-${p.id.slice(-6)}`.toUpperCase() === q
      );
      if (matchedPartner) {
        return {
          id: matchedPartner.id,
          role: 'partner' as ReferralParticipantRole,
          name: matchedPartner.name,
          phone: matchedPartner.mobile,
          email: matchedPartner.email,
          countryCode: matchedPartner.countryCode,
        };
      }
      const matchedCustomer = customers.find(
        (c) =>
          c.id.toUpperCase() === q ||
          (c.referralCode || '').toUpperCase() === q ||
          `SC-C-${c.id.slice(-8)}`.toUpperCase() === q
      );
      if (matchedCustomer) {
        return {
          id: matchedCustomer.id,
          role: 'customer' as ReferralParticipantRole,
          name: matchedCustomer.name,
          phone: matchedCustomer.mobile,
          email: matchedCustomer.email,
          countryCode: matchedCustomer.countryCode,
        };
      }
      const matchedSd = smartDriveUsers.find(
        (u) =>
          u.id.toUpperCase() === q ||
          (u.referralCode || '').toUpperCase() === q
      );
      if (matchedSd) {
        return {
          id: matchedSd.id,
          role: (matchedSd.role === 'driver' ? 'partner' : 'customer') as ReferralParticipantRole,
          name: matchedSd.name,
          phone: matchedSd.phone,
          email: matchedSd.email,
          countryCode: matchedSd.countryCode,
        };
      }
      const matchedProvider = panel.providers.find((pr) => pr.id.toUpperCase() === q);
      if (matchedProvider) {
        return {
          id: matchedProvider.id,
          role: 'partner' as ReferralParticipantRole,
          name: matchedProvider.name,
          phone: matchedProvider.contactNumber,
          email: matchedProvider.email,
          countryCode: matchedProvider.countryCode,
        };
      }
      return null;
    };

    // Enrich existing records if any sender/joiner fields were sparse
    for (const [id, rec] of map.entries()) {
      const senderMatch =
        resolveDirectoryPerson(rec.senderId) || resolveDirectoryPerson(rec.senderReferralCode);
      const joinerMatch = resolveDirectoryPerson(rec.joinerId);
      if (senderMatch || joinerMatch) {
        map.set(id, {
          ...rec,
          senderId: rec.senderId || senderMatch?.id,
          senderRole: rec.senderRole || senderMatch?.role || 'customer',
          senderName:
            rec.senderName && !rec.senderName.startsWith('Code ') && rec.senderName !== 'Referrer'
              ? rec.senderName
              : senderMatch?.name || rec.senderName,
          senderPhone: rec.senderPhone || senderMatch?.phone,
          senderEmail: rec.senderEmail || senderMatch?.email,
          senderCountryCode: rec.senderCountryCode || senderMatch?.countryCode,
          joinerId: rec.joinerId || joinerMatch?.id,
          joinerRole: rec.joinerRole || joinerMatch?.role,
          joinerName: rec.joinerName || joinerMatch?.name,
          joinerPhone: rec.joinerPhone || joinerMatch?.phone,
          joinerEmail: rec.joinerEmail || joinerMatch?.email,
          joinerCountryCode: rec.joinerCountryCode || joinerMatch?.countryCode,
        });
      }
    }

    // Backfill historical taxi/customer referral joins from taxiRefState.profiles if missing
    const existingJoinKeys = new Set(
      Array.from(map.values())
        .filter((r) => r.action === 'JOIN')
        .map((r) => `${r.senderReferralCode}::${r.joinerId || r.joinerPhone || r.joinerName || ''}`)
    );

    for (const prof of taxiRefState.profiles) {
      const refCode = (prof.referredByCode || '').trim().toUpperCase();
      if (!refCode) continue;
      const key = `${refCode}::${prof.userKey}`;
      if (existingJoinKeys.has(key)) continue;

      const inviterProf = taxiRefState.profiles.find(
        (p) => p.referralCode.toUpperCase() === refCode
      );
      const dirSender = resolveDirectoryPerson(refCode);
      const dirJoiner = resolveDirectoryPerson(prof.userKey);
      const senderRole: ReferralParticipantRole =
        dirSender?.role ||
        (String(inviterProf?.userKey || '').toLowerCase().includes('partner')
          ? 'partner'
          : 'customer');
      const joinerRole: ReferralParticipantRole =
        dirJoiner?.role ||
        (String(prof.userKey || '').toLowerCase().includes('partner') ? 'partner' : 'customer');
      const senderReward = senderRole === 'partner' ? partnerAmount : customerAmount;

      map.set(`hist-taxi-${prof.userKey}`, {
        id: `hist-taxi-${prof.userKey}`,
        action: 'JOIN',
        senderId: inviterProf?.userKey || dirSender?.id,
        senderRole,
        senderName: inviterProf?.userName || dirSender?.name || `Code ${refCode}`,
        senderPhone: inviterProf?.userPhone || dirSender?.phone,
        senderEmail: dirSender?.email,
        senderCountryCode: dirSender?.countryCode,
        senderReferralCode: refCode,
        channel: 'Referral Code Applied',
        joinerId: prof.userKey,
        joinerRole,
        joinerName: prof.userName,
        joinerPhone: prof.userPhone || dirJoiner?.phone,
        joinerEmail: dirJoiner?.email,
        joinerCountryCode: dirJoiner?.countryCode,
        senderRewardAmount: senderReward,
        joinerRewardAmount: customerWelcomeAmount,
        status: senderReward > 0 ? 'Joined & Rewarded' : 'Joined',
        createdAtIso: prof.updatedAt || prof.createdAt || new Date().toISOString(),
      });
    }

    // Also include SmartDrive users with referredBy if not yet in events
    for (const sdUser of smartDriveUsers) {
      const rawRef = (sdUser.referredBy || '').trim();
      if (!rawRef) continue;
      const senderSd = smartDriveUsers.find(
        (u) =>
          u.id === rawRef ||
          (u.referralCode || '').toUpperCase() === rawRef.toUpperCase()
      );
      const refCode = (senderSd?.referralCode || rawRef).toUpperCase();
      const alreadyLogged = Array.from(map.values()).some(
        (r) =>
          r.action === 'JOIN' &&
          (r.senderReferralCode === refCode || (senderSd?.id && r.senderId === senderSd.id)) &&
          (r.joinerId === sdUser.id || (sdUser.phone && r.joinerPhone === sdUser.phone))
      );
      if (alreadyLogged) continue;

      const senderRole: ReferralParticipantRole =
        senderSd?.role === 'driver' ? 'partner' : 'customer';
      const joinerRole: ReferralParticipantRole =
        sdUser.role === 'driver' ? 'partner' : 'customer';
      const senderReward = senderRole === 'partner' ? partnerAmount : customerAmount;

      map.set(`hist-sd-${sdUser.id}`, {
        id: `hist-sd-${sdUser.id}`,
        action: 'JOIN',
        senderId: senderSd?.id,
        senderRole,
        senderName: senderSd?.name || `Code ${refCode}`,
        senderPhone: senderSd?.phone,
        senderEmail: senderSd?.email,
        senderCountryCode: senderSd?.countryCode,
        senderReferralCode: refCode,
        channel: 'Smart Drive Referral Join',
        joinerId: sdUser.id,
        joinerRole,
        joinerName: sdUser.name,
        joinerPhone: sdUser.phone,
        joinerEmail: sdUser.email,
        joinerCountryCode: sdUser.countryCode,
        senderRewardAmount: senderReward,
        status: 'Joined & Rewarded',
        createdAtIso: new Date().toISOString(),
      });
    }

    return Array.from(map.values()).sort(
      (a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || '')
    );
  }, [
    logs,
    partners,
    customers,
    smartDriveUsers,
    panel.providers,
    taxiRefState.profiles,
    partnerAmount,
    customerAmount,
    customerWelcomeAmount,
  ]);

  const stats = useMemo(() => {
    const sendEvents = combinedRecords.filter((r) => r.action === 'SEND');
    const joinEvents = combinedRecords.filter((r) => r.action === 'JOIN');
    const customerSenders = sendEvents.filter((r) => r.senderRole === 'customer').length;
    const partnerSenders = sendEvents.filter((r) => r.senderRole === 'partner').length;
    const customerJoiners = joinEvents.filter((r) => r.joinerRole !== 'partner').length;
    const partnerJoiners = joinEvents.filter((r) => r.joinerRole === 'partner').length;
    const bonusBuckets = new Map<string, number>();
    for (const r of joinEvents) {
      const sReward = Number(r.senderRewardAmount || 0);
      const jReward = Number(r.joinerRewardAmount || 0);
      if (sReward > 0) {
        const sMeta = resolveCountryMeta({
          countryCode: r.senderCountryCode,
          phone: r.senderPhone,
        });
        bonusBuckets.set(sMeta.currency, (bonusBuckets.get(sMeta.currency) || 0) + sReward);
      }
      if (jReward > 0) {
        const jMeta = resolveCountryMeta({
          countryCode: r.joinerCountryCode || r.senderCountryCode,
          phone: r.joinerPhone || r.senderPhone,
        });
        bonusBuckets.set(jMeta.currency, (bonusBuckets.get(jMeta.currency) || 0) + jReward);
      }
    }
    const bonusSummary =
      bonusBuckets.size > 0
        ? Array.from(bonusBuckets.entries())
            .map(([cur, amt]) => formatAmountForCountry(amt, cur))
            .join(' · ')
        : formatAmountForCountry(0, 'AED');
    return {
      total: combinedRecords.length,
      sendCount: sendEvents.length,
      joinCount: joinEvents.length,
      customerSenders,
      partnerSenders,
      customerJoiners,
      partnerJoiners,
      bonusSummary,
    };
  }, [combinedRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedRecords.filter((item) => {
      if (actionFilter !== 'ALL' && item.action !== actionFilter) return false;
      if (roleFilter !== 'ALL') {
        const matchesRole =
          item.senderRole === roleFilter || item.joinerRole === roleFilter;
        if (!matchesRole) return false;
      }
      if (!q) return true;
      const blob = [
        item.action,
        item.senderName,
        item.senderPhone,
        item.senderEmail,
        item.senderCountryCode,
        item.senderRole,
        item.senderReferralCode,
        item.joinerName,
        item.joinerPhone,
        item.joinerEmail,
        item.joinerCountryCode,
        item.joinerRole,
        item.channel,
        item.status,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return blob.includes(q);
    });
  }, [combinedRecords, actionFilter, roleFilter, searchQuery]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await hydrateReferralActivityFromServer();
    setRefreshing(false);
    onNotify?.('Referral Send & Join log synced from server.');
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Action',
      'Status',
      'Channel',
      'Sender Role',
      'Sender Name',
      'Sender Phone',
      'Sender Email',
      'Sender Country',
      'Referral Code',
      'Joiner Role',
      'Joiner Name',
      'Joiner Phone',
      'Joiner Email',
      'Joiner Country',
      'Sender Bonus',
      'Joiner Bonus',
      'Created At',
    ];
    const rows = filteredRecords.map((r) => [
      r.id,
      r.action,
      r.status,
      r.channel,
      r.senderRole,
      r.senderName,
      r.senderPhone || '',
      r.senderEmail || '',
      r.senderCountryCode || '',
      r.senderReferralCode,
      r.joinerRole || '',
      r.joinerName || '',
      r.joinerPhone || '',
      r.joinerEmail || '',
      r.joinerCountryCode || '',
      String(r.senderRewardAmount ?? 0),
      String(r.joinerRewardAmount ?? 0),
      r.createdAtIso,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartchoice-referrals-send-join-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Referrals Send & Join CSV exported!');
  };

  const renderCountryTag = (code?: string, phone?: string) => {
    const clean = (code || '').trim().toUpperCase();
    if (!clean && !phone) return null;
    const meta = resolveCountryMeta({ countryCode: clean, phone });
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
        <CountryFlagBadge
          code={meta.code}
          flag={meta.flag}
          name={meta.name}
          size={14}
        />
        <span>{meta.code} ({meta.dialCode}) · {meta.currency}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-indigo-950 via-slate-900 to-emerald-950 text-white p-4 sm:p-5 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Customer &amp; Partner Referral Activity
            </div>
            <h2 className="text-base sm:text-lg font-black">
              Referrals — Sender (Send Wala) &amp; Joiner (Join Wala) Data
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Complete live record of every Customer or Partner who sent/shared a referral and everyone who joined via referral link, code, or QR.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <span className={`material-symbols-outlined text-[16px] ${refreshing ? 'animate-spin' : ''}`}>
                refresh
              </span>
              <span>{refreshing ? 'Syncing...' : 'Sync Server'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[38px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">download</span>
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Referral Logs</div>
          <div className="text-xl font-black text-slate-950 mt-1 tabular-nums">{stats.total}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">All Send &amp; Join events</div>
        </div>
        <div className="rounded-2xl bg-white border border-indigo-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-indigo-700 uppercase">Sent (Send Wala)</div>
          <div className="text-xl font-black text-indigo-950 mt-1 tabular-nums">{stats.sendCount}</div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Customer: <strong>{stats.customerSenders}</strong> · Partner:{' '}
            <strong>{stats.partnerSenders}</strong>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-emerald-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-emerald-700 uppercase">Joined (Join Wala)</div>
          <div className="text-xl font-black text-emerald-950 mt-1 tabular-nums">{stats.joinCount}</div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Customer: <strong>{stats.customerJoiners}</strong> · Partner:{' '}
            <strong>{stats.partnerJoiners}</strong>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-amber-200 p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-amber-800 uppercase">Referral Bonus Credited</div>
          <div className="text-xl font-black text-amber-950 mt-1 tabular-nums">
            {stats.bonusSummary}
          </div>
          <div className="text-[11px] text-slate-600 mt-0.5">
            Rate: C {formatPrice(customerAmount)} · P {formatPrice(partnerAmount)}
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <section className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'ALL', label: `All (${stats.total})` },
              { id: 'JOIN', label: `Joined / Join Wala (${stats.joinCount})` },
              { id: 'SEND', label: `Sent / Send Wala (${stats.sendCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActionFilter(tab.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                actionFilter === tab.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <span className="hidden sm:inline-block w-px h-5 bg-slate-200 mx-1" />

          {(
            [
              { id: 'ALL', label: 'All Roles' },
              { id: 'customer', label: 'Customer Only' },
              { id: 'partner', label: 'Partner Only' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoleFilter(r.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                roleFilter === r.id
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-white hover:bg-orange-50 text-slate-700 border-slate-200'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 max-w-md">
          <span className="material-symbols-outlined text-[18px] text-slate-400 absolute left-3 top-1/2 -translate-y-1/2">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Sender, Joiner, Mobile, Email, or Code..."
            className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </section>

      {/* Referral Records List */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2 shadow-2xs">
          <span className="material-symbols-outlined text-4xl text-slate-300">group_add</span>
          <div className="text-sm font-extrabold text-slate-900">
            No Referral Send or Join Records Yet
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Whenever any Customer or Partner copies/shares a referral link or QR code, or when someone joins using a referral code or QR, both Sender and Joiner details will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((item) => {
            const isJoin = item.action === 'JOIN';
            const senderReward = Number(item.senderRewardAmount || 0);
            const joinerReward = Number(item.joinerRewardAmount || 0);
            const totalReward = senderReward + joinerReward;
            const senderMeta = resolveCountryMeta({
              countryCode: item.senderCountryCode,
              phone: item.senderPhone,
            });
            const joinerMeta = resolveCountryMeta({
              countryCode: item.joinerCountryCode || item.senderCountryCode,
              phone: item.joinerPhone,
            });
            const formattedSenderPhone = formatPhoneWithCountryCode(item.senderPhone, senderMeta.code);
            const formattedJoinerPhone = formatPhoneWithCountryCode(item.joinerPhone, joinerMeta.code);
            const dateLabel = item.createdAtIso
              ? new Date(item.createdAtIso).toLocaleString([], {
                  year: 'numeric',
                  month: 'short',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Just now';

            return (
              <article
                key={item.id}
                className={`rounded-2xl bg-white border shadow-2xs overflow-hidden ${
                  isJoin ? 'border-emerald-200' : 'border-indigo-200'
                }`}
              >
                {/* Top Strip */}
                <div
                  className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b ${
                    isJoin
                      ? 'bg-emerald-50/80 border-emerald-100'
                      : 'bg-indigo-50/80 border-indigo-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        isJoin
                          ? 'bg-emerald-600 text-white'
                          : 'bg-indigo-600 text-white'
                      }`}
                    >
                      {isJoin ? 'JOIN (JOIN WALA)' : 'SEND (SEND WALA)'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                      {item.channel}
                    </span>
                    <span className="font-mono text-[11px] font-black text-slate-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded">
                      Code: {item.senderReferralCode}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[11px]">
                    {totalReward > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-extrabold">
                        Bonus:{' '}
                        {senderReward > 0 && joinerReward > 0 && senderMeta.currency !== joinerMeta.currency
                          ? `${formatAmountForCountry(senderReward, senderMeta.currency)} + ${formatAmountForCountry(joinerReward, joinerMeta.currency)}`
                          : formatAmountForCountry(totalReward, senderMeta.currency)}
                      </span>
                    )}
                    <span className="font-semibold text-slate-500">{dateLabel}</span>
                  </div>
                </div>

                {/* Two-Column Sender & Joiner Data */}
                <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* SENDER (SEND WALA DATA) */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                        Sender (Send Wala Data)
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          item.senderRole === 'partner'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-blue-100 text-blue-900 border border-blue-200'
                        }`}
                      >
                        {item.senderRole === 'partner' ? 'Partner' : 'Customer'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-950">
                        {item.senderName}
                      </span>
                      {renderCountryTag(senderMeta.code, item.senderPhone)}
                    </div>
                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      <div>
                        Mobile: <span className="font-mono font-semibold text-slate-800">{formattedSenderPhone}</span>
                      </div>
                      {item.senderEmail && (
                        <div>
                          Email: <span className="font-semibold text-slate-800">{item.senderEmail}</span>
                        </div>
                      )}
                      {item.senderId && (
                        <div className="text-[10px] text-slate-400 font-mono truncate">
                          Account ID: {item.senderId}
                        </div>
                      )}
                      {senderReward > 0 && (
                        <div className="text-emerald-700 font-bold">
                          Sender Bonus Earned: +{formatAmountForCountry(senderReward, senderMeta.currency)}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* JOINER (JOIN WALA DATA) */}
                  <div
                    className={`rounded-xl border p-3 space-y-1.5 ${
                      isJoin
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-slate-50/70 border-dashed border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                        Joiner (Join Wala Data)
                      </span>
                      {isJoin ? (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                            item.joinerRole === 'partner'
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                          }`}
                        >
                          {item.joinerRole === 'partner' ? 'Partner' : 'Customer'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                          Pending Join
                        </span>
                      )}
                    </div>

                    {isJoin ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-950">
                            {item.joinerName || 'New Joined User'}
                          </span>
                          {renderCountryTag(joinerMeta.code, item.joinerPhone)}
                        </div>
                        <div className="text-[11px] text-slate-600 space-y-0.5">
                          <div>
                            Mobile:{' '}
                            <span className="font-mono font-semibold text-slate-800">
                              {formattedJoinerPhone}
                            </span>
                          </div>
                          {item.joinerEmail && (
                            <div>
                              Email:{' '}
                              <span className="font-semibold text-slate-800">
                                {item.joinerEmail}
                              </span>
                            </div>
                          )}
                          {item.joinerId && (
                            <div className="text-[10px] text-slate-400 font-mono truncate">
                              Account ID: {item.joinerId}
                            </div>
                          )}
                          {joinerReward > 0 && (
                            <div className="text-emerald-700 font-bold">
                              Joiner Welcome Bonus: +{formatAmountForCountry(joinerReward, joinerMeta.currency)}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-slate-600 space-y-1">
                        <div className="font-semibold text-slate-700">
                          Referral invite sent via {item.channel}. Waiting for friend/partner to join using code{' '}
                          <span className="font-mono font-extrabold text-slate-900">
                            {item.senderReferralCode}
                          </span>
                          .
                        </div>
                        {item.referralLink && (
                          <div className="text-[10px] font-mono text-slate-500 break-all bg-white border border-slate-200 rounded-lg px-2 py-1">
                            {item.referralLink}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
