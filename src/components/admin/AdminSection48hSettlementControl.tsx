import React, { useEffect, useMemo, useState } from 'react';
import {
  type AdminStaffAccount,
  type SuperAdminPanelState,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import { removePartnerAccountById } from '../../utils/adminServicesStore';
import {
  handleRemotePartnerDeleted,
  type PartnerAccount,
  updatePartnerAccountFromAdmin,
} from '../../utils/authStorage';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import {
  clearRiderCompanyDueByAdmin,
  useDeliveryBoyStore,
} from '../../utils/deliveryBoyStore';
import {
  type AdminSettlement48hAction,
  computeAllPartners48hSummaries,
  dispatchPartner48hAdminActionOnServer,
  format48hDurationShort,
  type Partner48hDueSummary,
  saveSettlement48hPolicyOnServer,
  useSettlement48hState,
} from '../../utils/partnerSettlement48h';
import {
  type PaymentProofRecord,
  updatePaymentProofStatus,
  usePaymentProofs,
} from '../../utils/paymentProofStore';
import { deletePartnerAccountOnServer } from '../../utils/realtimeOrderSync';
import {
  markCompanyCommissionPaid,
  payPartnerUdhaar,
  useServiceFinance,
} from '../../utils/serviceFinanceStore';
import { useTaxiRidesStore } from '../../utils/taxiAdminStore';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';

interface AdminSection48hSettlementControlProps {
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  partners: PartnerAccount[];
  onNotify: (msg: string) => void;
}

type StatusFilterTab =
  | 'overdue'
  | 'within48h'
  | 'warned'
  | 'restricted'
  | 'unpaid_all'
  | 'all';

const SERVICE_FILTER_OPTIONS = [
  { id: 'ALL', label: 'All Sub-Apps' },
  { id: 'eats', label: 'Smart Eats' },
  { id: 'mart', label: 'MART' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'homeservices', label: 'Home Service' },
  { id: 'spa', label: 'SPA Center' },
  { id: 'taxi', label: 'Taxi Service' },
  { id: 'delivery', label: 'Delivery Boy' },
  { id: 'drive', label: 'Smart Drive' },
];

export const AdminSection48hSettlementControl: React.FC<
  AdminSection48hSettlementControlProps
> = ({ panel, activeStaff, partners, onNotify }) => {
  const finance = useServiceFinance();
  const taxiRides = useTaxiRidesStore();
  const deliveryStore = useDeliveryBoyStore();
  const settlementState = useSettlement48hState();
  const paymentProofs = usePaymentProofs();

  const [statusFilter, setStatusFilter] = useState<StatusFilterTab>('overdue');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Editable Policy Settings
  const [windowHoursInput, setWindowHoursInput] = useState(
    String(settlementState.policy.windowHours || 48)
  );
  const [autoWarnChecked, setAutoWarnChecked] = useState(
    settlementState.policy.autoWarnOnPartnerScreen
  );
  const [autoRestrictInput, setAutoRestrictInput] = useState(
    settlementState.policy.autoRestrictAfterHours
      ? String(settlementState.policy.autoRestrictAfterHours)
      : ''
  );
  const [headlineInput, setHeadlineInput] = useState(settlementState.policy.warningHeadline);
  const [messageInput, setMessageInput] = useState(settlementState.policy.warningMessage);
  const [savingPolicy, setSavingPolicy] = useState(false);

  useEffect(() => {
    setWindowHoursInput(String(settlementState.policy.windowHours || 48));
    setAutoWarnChecked(settlementState.policy.autoWarnOnPartnerScreen);
    setAutoRestrictInput(
      settlementState.policy.autoRestrictAfterHours
        ? String(settlementState.policy.autoRestrictAfterHours)
        : ''
    );
    setHeadlineInput(settlementState.policy.warningHeadline);
    setMessageInput(settlementState.policy.warningMessage);
  }, [
    settlementState.policy.windowHours,
    settlementState.policy.autoWarnOnPartnerScreen,
    settlementState.policy.autoRestrictAfterHours,
    settlementState.policy.warningHeadline,
    settlementState.policy.warningMessage,
  ]);

  // Action Modals
  const [warnModalTarget, setWarnModalTarget] = useState<Partner48hDueSummary | null>(null);
  const [warnCustomMessage, setWarnCustomMessage] = useState('');
  const [warnSendWhatsApp, setWarnSendWhatsApp] = useState(true);
  const [deleteModalTarget, setDeleteModalTarget] = useState<Partner48hDueSummary | null>(null);
  const [busyPartnerId, setBusyPartnerId] = useState<string | null>(null);
  const [previewProof, setPreviewProof] = useState<PaymentProofRecord | null>(null);

  const allSummaries = useMemo(
    () =>
      computeAllPartners48hSummaries({
        panel,
        partners,
        finance,
        taxiRides,
        deliveryStore,
        settlementState,
        paymentProofs,
      }),
    [panel, partners, finance, taxiRides, deliveryStore, settlementState, paymentProofs]
  );

  const counts = useMemo(() => {
    let overdue = 0;
    let within48h = 0;
    let warned = 0;
    let restricted = 0;
    let unpaidAll = 0;
    for (const s of allSummaries) {
      if (s.isOverdue48h) overdue++;
      if (s.isWithin48hPending) within48h++;
      if (s.hasManualWarning) warned++;
      if (s.isRestricted) restricted++;
      if (s.totalPendingDue > 0) unpaidAll++;
    }
    return { overdue, within48h, warned, restricted, unpaidAll, all: allSummaries.length };
  }, [allSummaries]);

  const overdueTotalsText = useMemo(() => {
    const byCur = new Map<string, number>();
    for (const s of allSummaries) {
      if (s.isOverdue48h && s.totalPendingDue > 0) {
        byCur.set(s.currencyCode, (byCur.get(s.currencyCode) || 0) + s.totalPendingDue);
      }
    }
    if (byCur.size === 0) return '0';
    return Array.from(byCur.entries())
      .map(([cur, amt]) => formatAmountForCountry(amt, cur))
      .join(' · ');
  }, [allSummaries]);

  const availableCountries = useMemo(() => {
    const set = new Set<string>();
    allSummaries.forEach((s) => {
      if (s.countryCode) set.add(s.countryCode);
    });
    return Array.from(set).sort();
  }, [allSummaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSummaries.filter((s) => {
      if (statusFilter === 'overdue' && !s.isOverdue48h) return false;
      if (statusFilter === 'within48h' && !s.isWithin48hPending) return false;
      if (statusFilter === 'warned' && !s.hasManualWarning) return false;
      if (statusFilter === 'restricted' && !s.isRestricted) return false;
      if (statusFilter === 'unpaid_all' && s.totalPendingDue <= 0) return false;

      if (serviceFilter !== 'ALL' && s.serviceKey !== serviceFilter) return false;
      if (countryFilter !== 'ALL' && s.countryCode !== countryFilter) return false;

      if (q) {
        const idAcct = resolvePartnerIdAccountInfo({
          partnerId: s.partnerId,
          serviceId: s.serviceKey,
          countryCode: s.countryCode,
        }).idAccountNumber;
        const hay = `${s.partnerId} ${idAcct} ${s.partnerName} ${s.shopName} ${s.mobile} ${s.city} ${s.serviceLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allSummaries, statusFilter, serviceFilter, countryFilter, searchQuery]);

  const partnerSettlementProofs = useMemo(
    () =>
      paymentProofs.filter(
        (p) =>
          (p.orderId || '').startsWith('48H-') ||
          (p.referenceNote || '').toLowerCase().includes('48h') ||
          (p.serviceLabel || '').toLowerCase().includes('48h')
      ),
    [paymentProofs]
  );

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    const parsedWindow = Math.max(1, Math.min(720, Math.round(Number(windowHoursInput) || 48)));
    const parsedRestrict = autoRestrictInput.trim()
      ? Math.max(1, Math.min(720, Math.round(Number(autoRestrictInput))))
      : null;

    const res = await saveSettlement48hPolicyOnServer({
      windowHours: parsedWindow,
      autoWarnOnPartnerScreen: autoWarnChecked,
      autoRestrictAfterHours: parsedRestrict,
      warningHeadline: headlineInput.trim(),
      warningMessage: messageInput.trim(),
    });
    setSavingPolicy(false);
    onNotify(
      res.ok
        ? `Saved ${parsedWindow}-Hour Settlement Policy & synced live.`
        : res.error || 'Policy saved locally.'
    );
  };

  const executePartnerAction = async (
    action: AdminSettlement48hAction,
    target: Partner48hDueSummary,
    options?: { message?: string; sendWhatsApp?: boolean }
  ) => {
    setBusyPartnerId(target.partnerId);
    try {
      const amountDueText = formatAmountForCountry(
        target.totalPendingDue,
        target.currencyCode
      );

      if (action === 'mark_paid') {
        for (const orderId of target.unpaidOrderIds) {
          markCompanyCommissionPaid({
            orderId,
            paid: true,
            paidBy: activeStaff.name || 'Super Admin',
          });
        }
        const financeSvc =
          target.serviceKey === 'taxi'
            ? 'drive'
            : (target.serviceKey as Parameters<typeof payPartnerUdhaar>[0]['serviceId']);
        if (target.serviceKey === 'delivery') {
          clearRiderCompanyDueByAdmin(
            target.partnerId,
            activeStaff.name || 'Super Admin',
            '48h Settlement Cleared by Admin'
          );
        } else if (target.totalPendingDue > 0) {
          payPartnerUdhaar({
            serviceId: financeSvc,
            partnerId: target.partnerId,
            partnerName: target.partnerName,
            amount: target.totalPendingDue,
            paymentMethod: 'Company Bank / Verified by Admin',
          });
        }
      } else if (action === 'suspend' || action === 'block') {
        const nextStatus = action === 'block' ? 'blocked' : 'suspended';
        const reason =
          options?.message?.trim() ||
          `Account ${nextStatus === 'blocked' ? 'Blocked' : 'Disabled'} for unpaid 48h company payment (${amountDueText}). Deposit payment & upload receipt to reactivate.`;
        updatePartnerAccountFromAdmin(target.partnerId, {
          approvalStatus: nextStatus,
          rejectReason: reason,
        });
        updateSuperAdminState((prev) => ({
          ...prev,
          providers: prev.providers.map((p) =>
            p.id === target.partnerId
              ? { ...p, status: nextStatus, rejectReason: reason, online: false }
              : p
          ),
        }));
      } else if (action === 'unblock') {
        updatePartnerAccountFromAdmin(target.partnerId, {
          approvalStatus: 'approved',
          rejectReason: '',
        });
        updateSuperAdminState((prev) => ({
          ...prev,
          providers: prev.providers.map((p) =>
            p.id === target.partnerId
              ? { ...p, status: 'approved', rejectReason: '' }
              : p
          ),
        }));
      } else if (action === 'delete') {
        removePartnerAccountById(target.partnerId);
        handleRemotePartnerDeleted(target.partnerId);
        updateSuperAdminState((prev) => ({
          ...prev,
          providers: prev.providers.filter((p) => p.id !== target.partnerId),
        }));
        void deletePartnerAccountOnServer(target.partnerId);
      }

      const srvRes = await dispatchPartner48hAdminActionOnServer({
        action,
        partnerId: target.partnerId,
        partnerName: target.shopName || target.partnerName,
        serviceId: target.serviceKey,
        mobile: target.mobile,
        whatsappNumber: target.whatsappNumber,
        countryCode: target.countryCode,
        message: options?.message,
        amountDueText,
        adminName: activeStaff.name || 'Super Admin',
        sendWhatsApp: options?.sendWhatsApp,
      });

      const actionLabel =
        action === 'warn'
          ? `⚠️ Screen Warning sent to ${target.partnerName}${srvRes.whatsappSent ? ' (+ WhatsApp ✓)' : ''}`
          : action === 'clear_warning'
            ? `Cleared warning for ${target.partnerName}`
            : action === 'mark_paid'
              ? `Marked ${target.partnerName} dues (${amountDueText}) as PAID ✓`
              : action === 'suspend'
                ? `Disabled (Suspended) ${target.partnerName}`
                : action === 'block'
                  ? `Blocked ${target.partnerName}`
                  : action === 'unblock'
                    ? `Reactivated ${target.partnerName} ✓`
                    : `Permanently deleted ${target.partnerName}`;
      onNotify(actionLabel);
    } finally {
      setBusyPartnerId(null);
    }
  };

  const handleOpenWarnModal = (target: Partner48hDueSummary) => {
    const dueStr = formatAmountForCountry(target.totalPendingDue, target.currencyCode);
    setWarnModalTarget(target);
    setWarnCustomMessage(
      `⚠️ URGENT: Your pending company payment (${dueStr}) has crossed the 48-hour limit. Please deposit into the Company Account immediately and upload your receipt, otherwise your account will be Disabled, Blocked, or Permanently Deleted.`
    );
    setWarnSendWhatsApp(true);
  };

  return (
    <div className="space-y-4">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="rounded-xl bg-rose-600 text-white p-3.5 shadow-sm">
          <div className="text-[11px] font-bold uppercase text-rose-100">
            Overdue (&gt;{settlementState.policy.windowHours}h)
          </div>
          <div className="text-2xl font-black tabular-nums mt-0.5">{counts.overdue}</div>
          <div className="text-[11px] font-bold text-amber-200 truncate">{overdueTotalsText}</div>
        </div>
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5">
          <div className="text-[11px] font-bold uppercase text-amber-900">Within 48h Window</div>
          <div className="text-2xl font-black text-amber-950 tabular-nums mt-0.5">
            {counts.within48h}
          </div>
          <div className="text-[11px] text-amber-800 font-semibold">Pending deposit</div>
        </div>
        <div className="rounded-xl bg-orange-50 border border-orange-300 p-3.5">
          <div className="text-[11px] font-bold uppercase text-orange-900">Active Warnings</div>
          <div className="text-2xl font-black text-orange-950 tabular-nums mt-0.5">
            {counts.warned}
          </div>
          <div className="text-[11px] text-orange-800 font-semibold">Live on partner screen</div>
        </div>
        <div className="rounded-xl bg-slate-900 text-white p-3.5">
          <div className="text-[11px] font-bold uppercase text-slate-300">Disabled / Blocked</div>
          <div className="text-2xl font-black tabular-nums mt-0.5">{counts.restricted}</div>
          <div className="text-[11px] text-rose-300 font-semibold">Restricted accounts</div>
        </div>
        <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-3.5">
          <div className="text-[11px] font-bold uppercase text-emerald-900">
            Deposit Receipts
          </div>
          <div className="text-2xl font-black text-emerald-950 tabular-nums mt-0.5">
            {partnerSettlementProofs.filter((p) => p.status === 'Pending Review').length}
          </div>
          <div className="text-[11px] text-emerald-800 font-semibold">Awaiting approval</div>
        </div>
      </div>

      {/* Policy Settings Form */}
      <form
        onSubmit={handleSavePolicy}
        className="rounded-2xl bg-white border border-slate-200 shadow-xs p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-orange-600">
                gavel
              </span>
              <span>48-Hour Partner Company Payment Enforcement Policy</span>
            </h3>
            <p className="text-[11px] text-slate-600 font-medium">
              Applies to every Partner Account across all Sub-Apps (Eats, MART, Marketplace, Home Service, SPA, Taxi, Delivery Boy, Smart Drive).
            </p>
          </div>
          <button
            type="submit"
            disabled={savingPolicy}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black cursor-pointer disabled:opacity-60"
          >
            {savingPolicy ? 'Saving...' : 'Save Policy Settings'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Payment Deposit Window (Hours)
            </label>
            <input
              type="number"
              min="1"
              max="720"
              value={windowHoursInput}
              onChange={(e) => setWindowHoursInput(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Optional Auto-Restrict Hours (blank = manual)
            </label>
            <input
              type="number"
              min="1"
              max="720"
              placeholder="e.g. 72 (or blank for Admin manual)"
              value={autoRestrictInput}
              onChange={(e) => setAutoRestrictInput(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold"
            />
          </div>
          <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 cursor-pointer self-end min-h-[36px]">
            <input
              type="checkbox"
              checked={autoWarnChecked}
              onChange={(e) => setAutoWarnChecked(e.target.checked)}
              className="w-4 h-4 accent-orange-600"
            />
            <span className="text-xs font-bold text-slate-800">
              WARNING ON — Show to Partners with Due &gt; 0 after {Number(windowHoursInput) || settlementState.policy.windowHours}h
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Warning Banner Headline
            </label>
            <input
              type="text"
              value={headlineInput}
              onChange={(e) => setHeadlineInput(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Default Warning Message (English / Urdu)
            </label>
            <input
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium"
            />
          </div>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'overdue', label: `Overdue (>${settlementState.policy.windowHours}h) (${counts.overdue})` },
              { id: 'within48h', label: `Within ${settlementState.policy.windowHours}h (${counts.within48h})` },
              { id: 'warned', label: `Warned (${counts.warned})` },
              { id: 'restricted', label: `Disabled/Blocked (${counts.restricted})` },
              { id: 'unpaid_all', label: `All Unpaid (${counts.unpaidAll})` },
              { id: 'all', label: `All Partners (${counts.all})` },
            ] as Array<{ id: StatusFilterTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer border ${
                statusFilter === tab.id
                  ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold bg-white"
          >
            {SERVICE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold bg-white"
          >
            <option value="ALL">All Countries ({availableCountries.length})</option>
            {availableCountries.map((cc) => (
              <option key={cc} value={cc}>
                {cc}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search partner name, ID Account, Partner ID, shop, phone..."
            className="h-9 px-3 rounded-lg border border-slate-300 text-xs font-medium"
          />
        </div>
      </div>

      {/* Partner Control List */}
      <div className="space-y-2.5">
        {filteredSummaries.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs font-bold text-slate-500">
            No partners match this filter right now.
          </div>
        ) : (
          filteredSummaries.map((item) => {
            const meta = resolveCountryMeta({
              countryCode: item.countryCode,
              city: item.city,
              contactNumber: item.mobile,
            });
            const formattedPhone = formatPhoneWithCountryCode(item.mobile, meta.code);
            const isBusy = busyPartnerId === item.partnerId;

            return (
              <div
                key={`ctrl-${item.partnerId}`}
                className={`rounded-2xl bg-white border-2 p-3.5 shadow-xs space-y-2.5 ${
                  item.isRestricted
                    ? 'border-slate-800 bg-slate-50/70'
                    : item.isOverdue48h
                      ? 'border-rose-400'
                      : item.hasManualWarning
                        ? 'border-amber-400'
                        : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-orange-500 text-white text-[10px] font-black uppercase">
                        {item.serviceLabel}
                      </span>
                      <CountryFlagBadge
                        code={meta.code}
                        flag={meta.flag}
                        name={meta.name}
                        size={14}
                      />
                      <span className="text-sm font-black text-slate-950 truncate">
                        {item.shopName || item.partnerName}
                      </span>
                      {item.shopName && item.shopName !== item.partnerName && (
                        <span className="text-xs font-semibold text-slate-600">
                          ({item.partnerName})
                        </span>
                      )}
                      {item.isOverdue48h && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black">
                          OVERDUE +{format48hDurationShort(item.hoursOverdue)}
                        </span>
                      )}
                      {item.isWithin48hPending && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-black">
                          {format48hDurationShort(item.hoursRemaining)} left in 48h
                        </span>
                      )}
                      {item.hasManualWarning && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-black">
                          ⚠️ SCREEN WARNING ACTIVE
                        </span>
                      )}
                      {item.isRestricted && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-black uppercase">
                          {item.approvalStatus === 'blocked' ? 'BLOCKED' : 'DISABLED'}
                        </span>
                      )}
                      {item.pendingProofCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-[10px] font-black">
                          {item.pendingProofCount} Receipt(s) Pending
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] font-semibold text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10px] font-black">
                        ID Account:{' '}
                        {
                          resolvePartnerIdAccountInfo({
                            partnerId: item.partnerId,
                            serviceId: item.serviceKey,
                            countryCode: item.countryCode,
                          }).idAccountNumber
                        }
                      </span>
                      <span>Partner ID: <span className="font-mono">{item.partnerId}</span></span>
                      <span>Phone: {formattedPhone || 'N/A'}</span>
                      <span>City: {item.city || meta.name}</span>
                      <span>Unpaid Orders: {item.unpaidOrderCount}</span>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Company Payment Due
                    </div>
                    <div
                      className={`text-lg font-black tabular-nums ${
                        item.totalPendingDue > 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatAmountForCountry(item.totalPendingDue, item.currencyCode)}
                    </div>
                  </div>
                </div>

                {/* Action Control Bar */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleOpenWarnModal(item)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-black cursor-pointer disabled:opacity-50"
                  >
                    ⚠️ Send Warning
                  </button>
                  {item.hasManualWarning && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void executePartnerAction('clear_warning', item)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      Clear Warning
                    </button>
                  )}
                  {item.totalPendingDue > 0 && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void executePartnerAction('mark_paid', item)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                    >
                      Mark Paid / Clear Dues
                    </button>
                  )}
                  {!item.isRestricted ? (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void executePartnerAction('suspend', item)}
                        className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                      >
                        Disable Account
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void executePartnerAction('block', item)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                      >
                        Block Account
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void executePartnerAction('unblock', item)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black cursor-pointer disabled:opacity-50"
                    >
                      Activate / Unblock ✓
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeleteModalTarget(item)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-[11px] font-black cursor-pointer disabled:opacity-50 ml-auto"
                  >
                    Delete Account
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Partner 48h Payment Receipts Strip */}
      {partnerSettlementProofs.length > 0 && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <h3 className="text-sm font-black text-slate-900">
            Partner 48h Payment Deposit Receipts ({partnerSettlementProofs.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {partnerSettlementProofs.slice(0, 10).map((prf) => {
              const matchedPartnerId = prf.orderId?.startsWith('48H-')
                ? prf.orderId.slice(4)
                : '';
              const matchedSummary = allSummaries.find(
                (s) => s.partnerId === matchedPartnerId
              );
              return (
                <div
                  key={prf.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setPreviewProof(prf)}
                      className="w-12 h-12 rounded-lg overflow-hidden border border-slate-300 shrink-0 cursor-pointer bg-white"
                    >
                      <img
                        src={prf.photoDataUrl}
                        alt={prf.customerName}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <div className="font-black text-slate-900 truncate">
                        {prf.customerName} · {formatAmountForCountry(prf.amount, prf.currencyCode)}
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">
                        {prf.paymentMethod} · {prf.createdAt}
                      </div>
                      <div className="text-[10px] font-black uppercase mt-0.5 text-amber-800">
                        {prf.status}
                      </div>
                    </div>
                  </div>
                  {prf.status === 'Pending Review' && (
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          updatePaymentProofStatus(
                            prf.id,
                            'Verified',
                            `Verified by ${activeStaff.name}`
                          );
                          if (matchedSummary) {
                            await executePartnerAction('mark_paid', matchedSummary);
                            if (matchedSummary.isRestricted) {
                              await executePartnerAction('unblock', matchedSummary);
                            }
                          } else {
                            onNotify(`Payment receipt ${prf.id} marked Verified.`);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black cursor-pointer"
                      >
                        Verify & Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updatePaymentProofStatus(
                            prf.id,
                            'Rejected',
                            `Rejected by ${activeStaff.name}`
                          );
                          onNotify(`Receipt ${prf.id} rejected.`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[10px] font-black cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Send Warning Modal */}
      {warnModalTarget && (
        <div
          className="fixed inset-0 z-[130] bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-4 space-y-3 shadow-2xl border-2 border-amber-400">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900">
                ⚠️ Send Live Screen Warning to {warnModalTarget.shopName || warnModalTarget.partnerName}
              </h3>
              <button
                type="button"
                onClick={() => setWarnModalTarget(null)}
                className="w-7 h-7 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={warnCustomMessage}
              onChange={(e) => setWarnCustomMessage(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-300 text-xs font-medium"
            />
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={warnSendWhatsApp}
                onChange={(e) => setWarnSendWhatsApp(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>Also send WhatsApp alert if configured</span>
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setWarnModalTarget(null)}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = warnModalTarget;
                  setWarnModalTarget(null);
                  void executePartnerAction('warn', target, {
                    message: warnCustomMessage,
                    sendWhatsApp: warnSendWhatsApp,
                  });
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
              >
                Send Warning Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Permanent Delete Modal */}
      {deleteModalTarget && (
        <div
          className="fixed inset-0 z-[130] bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-4 space-y-3 shadow-2xl border-2 border-rose-600">
            <h3 className="text-sm font-black text-rose-800">
              Delete Partner Account Permanently?
            </h3>
            <p className="text-xs text-slate-700 font-medium">
              Are you sure you want to permanently delete{' '}
              <strong>{deleteModalTarget.shopName || deleteModalTarget.partnerName}</strong> ({deleteModalTarget.serviceLabel})? This removes all credentials, registrations, and logs on server and closes their active session immediately.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteModalTarget(null)}
                className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = deleteModalTarget;
                  setDeleteModalTarget(null);
                  void executePartnerAction('delete', target);
                }}
                className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-black cursor-pointer"
              >
                Yes, Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Proof Preview */}
      {previewProof && (
        <div
          className="fixed inset-0 z-[140] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="max-w-lg w-full bg-white rounded-2xl p-3 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-xs font-black">
              <span>
                {previewProof.customerName} · {previewProof.paymentMethod}
              </span>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="px-2 py-1 rounded bg-slate-100 cursor-pointer"
              >
                Close
              </button>
            </div>
            <img
              src={previewProof.photoDataUrl}
              alt="Payment receipt"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-50"
            />
          </div>
        </div>
      )}
    </div>
  );
};
