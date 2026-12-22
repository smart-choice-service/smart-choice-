import { useMemo, useState } from 'react';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import type { CustomerAccount, PartnerAccount } from '../../utils/authStorage';
import {
  buildProviderRecordFromPartnerAccount,
  CreditUdharEntry,
  getCreditUdharAgeDays,
  getCreditUdharRemaining,
  getEffectiveAdminCountryFilter,
  isCreditUdharFiveDaysDue,
  isCreditUdharInactive,
  isCreditUdharOneMonthDue,
  matchesAdminCountryFilter,
  resolveRecordCountryCode,
  resolveUdharCategory,
  sortCreditUdharPriority,
  SuperAdminPanelState,
  syncUdharStateToServer,
  UDHAR_SIX_CATEGORIES,
  UdharServiceCategory,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { ActionButton, ConfirmActionModal } from '../ui/ActionButton';

interface AdminSectionCreditUdharProps {
  panel: SuperAdminPanelState;
  customers: CustomerAccount[];
  partners: PartnerAccount[];
  onNotify: (msg: string) => void;
}

function addDaysIso(baseIso: string, days: number): string {
  const ts = Date.parse(`${baseIso}T00:00:00Z`);
  if (!Number.isFinite(ts)) {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }
  return new Date(ts + days * 86400000).toISOString().slice(0, 10);
}

function formatUdharTotalsByCurrency(
  entries: CreditUdharEntry[],
  getValue: (e: CreditUdharEntry) => number
): string {
  const buckets = new Map<string, number>();
  for (const e of entries) {
    const val = Number(getValue(e) || 0);
    if (val === 0 && entries.length > 0) continue;
    const meta = resolveCountryMeta({
      countryCode: e.countryCode,
      city: e.city,
      mobile: e.mobile,
    });
    buckets.set(meta.currency, (buckets.get(meta.currency) || 0) + val);
  }
  if (buckets.size === 0) {
    return formatAmountForCountry(0, 'AED');
  }
  return Array.from(buckets.entries())
    .map(([cur, amt]) => formatAmountForCountry(amt, cur))
    .join(' · ');
}

export function AdminSectionCreditUdhar({
  panel,
  customers,
  partners,
  onNotify,
}: AdminSectionCreditUdharProps) {
  const effectiveCountry = getEffectiveAdminCountryFilter(panel);

  const [filterCountryMode, setFilterCountryMode] = useState<'active' | 'all'>('all');
  const [tabFilter, setTabFilter] = useState<'all' | 'due_1m' | 'partner' | 'customer' | 'settled'>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState('');

  // Add Credit / Udhar form
  const [accountType, setAccountType] = useState<'partner' | 'customer'>('partner');
  const [selectedAccountRef, setSelectedAccountRef] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState(
    effectiveCountry !== 'ALL' ? effectiveCountry : 'PK'
  );
  const [serviceId, setServiceId] = useState<UdharServiceCategory>('mart');
  const [serviceLabel, setServiceLabel] = useState('MART');
  const [amountInput, setAmountInput] = useState('');
  const [issuedAtInput, setIssuedAtInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [noteInput, setNoteInput] = useState('');

  // Partial payment modal
  const [partialTarget, setPartialTarget] = useState<CreditUdharEntry | null>(null);
  const [partialAmountInput, setPartialAmountInput] = useState('');

  // Confirm delete modal
  const [deleteTarget, setDeleteTarget] = useState<CreditUdharEntry | null>(null);

  const todayMs = Date.now();

  const partnerDirectoryOptions = useMemo(() => {
    const existingIds = new Set(panel.providers.map((p) => p.id));
    const merged = [
      ...panel.providers,
      ...partners
        .filter((pt) => !existingIds.has(pt.id))
        .map((pt) => buildProviderRecordFromPartnerAccount(pt)),
    ];
    return merged.map((p) => ({
      id: p.id,
      name: p.name,
      mobile: p.contactNumber,
      city: p.city || 'Dubai',
      countryCode: resolveRecordCountryCode({
        countryCode: p.countryCode,
        city: p.city,
        mobile: p.contactNumber,
      }),
      serviceLabel: p.serviceId.toUpperCase(),
    }));
  }, [panel.providers, partners]);

  const customerDirectoryOptions = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; mobile: string; city: string; countryCode: string }
    >();
    customers.forEach((c) => {
      const ov = panel.userOverrides[c.id];
      const cc = resolveRecordCountryCode({
        countryCode: ov?.countryCode ?? c.countryCode,
        city: ov?.city,
        mobile: ov?.contactOverride ?? c.mobile,
      });
      map.set(c.id, {
        id: c.id,
        name: c.name,
        mobile: ov?.contactOverride ?? c.mobile,
        city: ov?.city || (cc === 'PK' ? 'Lahore' : 'Dubai'),
        countryCode: cc,
      });
    });
    Object.values(panel.userOverrides).forEach((ov) => {
      if (!map.has(ov.userId)) {
        map.set(ov.userId, {
          id: ov.userId,
          name:
            ov.bankDetails?.accountTitle ||
            (ov.userId === 'demo-user-pk'
              ? 'Ali Raza'
              : ov.userId === 'demo-user-1'
                ? 'Fatima Zahra'
                : ov.email.split('@')[0]),
          mobile: ov.contactOverride || '+971 50 000 0000',
          city: ov.city || 'Dubai',
          countryCode: resolveRecordCountryCode({
            countryCode: ov.countryCode,
            city: ov.city,
            mobile: ov.contactOverride,
          }),
        });
      }
    });
    return Array.from(map.values());
  }, [customers, panel.userOverrides]);

  const handleSelectDirectoryAccount = (id: string) => {
    setSelectedAccountRef(id);
    if (!id) return;
    if (accountType === 'partner') {
      const found = partnerDirectoryOptions.find((p) => p.id === id);
      if (found) {
        const cat = resolveUdharCategory({ serviceLabel: found.serviceLabel });
        setFullName(found.name);
        setMobile(found.mobile);
        setCity(found.city);
        setCountryCode(found.countryCode);
        setServiceId(cat.id);
        setServiceLabel(cat.label);
      }
    } else {
      const found = customerDirectoryOptions.find((c) => c.id === id);
      if (found) {
        setFullName(found.name);
        setMobile(found.mobile);
        setCity(found.city);
        setCountryCode(found.countryCode);
      }
    }
  };

  const countryScopedLedger = useMemo(() => {
    const sorted = sortCreditUdharPriority(panel.creditUdharLedger || [], todayMs);
    if (filterCountryMode === 'all' || effectiveCountry === 'ALL') {
      return sorted;
    }
    return sorted.filter((entry) => matchesAdminCountryFilter(entry, effectiveCountry));
  }, [panel.creditUdharLedger, filterCountryMode, effectiveCountry, todayMs]);

  // Automatic 1-Month Overdue List (shown pinned at TOP of screen!)
  const oneMonthDueList = useMemo(
    () => countryScopedLedger.filter((entry) => isCreditUdharOneMonthDue(entry, todayMs)),
    [countryScopedLedger, todayMs]
  );

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return countryScopedLedger.filter((entry) => {
      const remaining = getCreditUdharRemaining(entry);
      const isDue1m = isCreditUdharOneMonthDue(entry, todayMs);
      const isSettled = entry.status === 'settled' || remaining <= 0;

      if (tabFilter === 'due_1m' && !isDue1m) return false;
      if (tabFilter === 'partner' && entry.accountType !== 'partner') return false;
      if (tabFilter === 'customer' && entry.accountType !== 'customer') return false;
      if (tabFilter === 'settled' && !isSettled) return false;

      if (!q) return true;
      return (
        entry.fullName.toLowerCase().includes(q) ||
        entry.accountId.toLowerCase().includes(q) ||
        entry.mobile.toLowerCase().includes(q) ||
        entry.city.toLowerCase().includes(q)
      );
    });
  }, [countryScopedLedger, tabFilter, searchQuery, todayMs]);

  const totalDue1mSummary = useMemo(
    () => formatUdharTotalsByCurrency(oneMonthDueList, (e) => getCreditUdharRemaining(e)),
    [oneMonthDueList]
  );
  const totalActiveUdharSummary = useMemo(
    () =>
      formatUdharTotalsByCurrency(
        countryScopedLedger.filter((e) => !isCreditUdharInactive(e)),
        (e) => getCreditUdharRemaining(e)
      ),
    [countryScopedLedger]
  );
  const totalCollectedSummary = useMemo(
    () => formatUdharTotalsByCurrency(countryScopedLedger, (e) => e.paidAmount || 0),
    [countryScopedLedger]
  );

  const handleAddCreditEntry = () => {
    const cleanName = fullName.trim();
    const numAmount = Number(amountInput);
    if (!cleanName) {
      onNotify('Please select or enter Partner / Customer name.');
      return false;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      onNotify('Please enter a valid Credit / Udhar amount greater than 0.');
      return false;
    }
    const cleanIssued = issuedAtInput || new Date().toISOString().slice(0, 10);
    const dueIso = addDaysIso(cleanIssued, 30);
    const catMeta = UDHAR_SIX_CATEGORIES.find((c) => c.id === serviceId) || UDHAR_SIX_CATEGORIES[2];

    const nextEntry: CreditUdharEntry = {
      id: `udhar-${Date.now()}`,
      accountType,
      accountId: selectedAccountRef || `${accountType}-${Date.now().toString().slice(-5)}`,
      fullName: cleanName,
      mobile: mobile.trim() || '—',
      city: city.trim() || (countryCode === 'PK' ? 'Lahore' : 'Dubai'),
      countryCode: countryCode || 'AE',
      serviceId: catMeta.id,
      serviceLabel: serviceLabel.trim() || catMeta.label,
      amount: Number(numAmount.toFixed(2)),
      paidAmount: 0,
      issuedAt: cleanIssued,
      dueDate: dueIso,
      note: noteInput.trim() || 'Monthly Credit / Udhar',
      status: 'pending',
      createdAt: new Date().toISOString().slice(0, 10),
      reminder5DaysSent: false,
      overdue1MonthSent: false,
    };

    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: [nextEntry, ...(prev.creditUdharLedger || [])],
    }));
    void syncUdharStateToServer(nextState);

    setSelectedAccountRef('');
    setFullName('');
    setMobile('');
    setCity('');
    setAmountInput('');
    setNoteInput('');
    const dueNow = isCreditUdharOneMonthDue(nextEntry, Date.now());
    const addedMeta = resolveCountryMeta({
      countryCode: nextEntry.countryCode,
      city: nextEntry.city,
      mobile: nextEntry.mobile,
    });
    onNotify(
      dueNow
        ? `Added ${cleanName} (${formatAmountForCountry(numAmount, addedMeta.currency)}) — 1 Month Completed, shown at TOP Alert!`
        : `Credit / Udhar added for ${cleanName} (${catMeta.label} · ${addedMeta.currency} · 1-Month Due Date: ${dueIso}) ✅`
    );
    return true;
  };

  const handleMarkFullPaid = (entry: CreditUdharEntry) => {
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: (prev.creditUdharLedger || []).map((item) =>
        item.id === entry.id
          ? { ...item, paidAmount: item.amount, status: 'settled' }
          : item
      ),
    }));
    void syncUdharStateToServer(nextState);
    onNotify(`Marked ${entry.fullName} Credit / Udhar as Full Paid — reminder band ✅`);
  };

  const handleStopOrCancel = (entry: CreditUdharEntry, nextStatus: 'stopped' | 'cancelled') => {
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: (prev.creditUdharLedger || []).map((item) =>
        item.id === entry.id ? { ...item, status: nextStatus } : item
      ),
    }));
    void syncUdharStateToServer(nextState);
    onNotify(
      nextStatus === 'stopped'
        ? `Stopped Credit / Udhar for ${entry.fullName} — reminder dobara nahi jayega.`
        : `Cancelled Credit / Udhar for ${entry.fullName} — reminder dobara nahi jayega.`
    );
  };

  const handleExtend30Days = (entry: CreditUdharEntry) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const nextDue = addDaysIso(todayStr, 30);
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: (prev.creditUdharLedger || []).map((item) =>
        item.id === entry.id
          ? {
              ...item,
              issuedAt: todayStr,
              dueDate: nextDue,
              reminder5DaysSent: false,
              overdue1MonthSent: false,
            }
          : item
      ),
    }));
    void syncUdharStateToServer(nextState);
    onNotify(`Extended ${entry.fullName} due date to ${nextDue} (+30 Days) ✅`);
  };

  const handleConfirmPartialPay = () => {
    if (!partialTarget) return;
    const payAmt = Number(partialAmountInput);
    const rem = getCreditUdharRemaining(partialTarget);
    if (!Number.isFinite(payAmt) || payAmt <= 0) {
      onNotify('Enter a valid payment amount greater than 0.');
      return;
    }
    const newPaid = Math.min(partialTarget.amount, Number((partialTarget.paidAmount + payAmt).toFixed(2)));
    const settled = newPaid >= partialTarget.amount;
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: (prev.creditUdharLedger || []).map((item) =>
        item.id === partialTarget.id
          ? { ...item, paidAmount: newPaid, status: settled ? 'settled' : 'partial' }
          : item
      ),
    }));
    void syncUdharStateToServer(nextState);
    const targetMeta = resolveCountryMeta({
      countryCode: partialTarget.countryCode,
      city: partialTarget.city,
      mobile: partialTarget.mobile,
    });
    onNotify(
      settled
        ? `${partialTarget.fullName} Credit / Udhar fully cleared ✅`
        : `Recorded ${formatAmountForCountry(Math.min(payAmt, rem), targetMeta.currency)} payment from ${partialTarget.fullName} ✅`
    );
    setPartialTarget(null);
    setPartialAmountInput('');
  };

  return (
    <div className="space-y-4">
      {/* ==================== 1. AUTOMATIC 1-MONTH DUE TOP PRIORITY PANEL ==================== */}
      <section
        className={`rounded-2xl border-2 p-4 shadow-sm space-y-3 ${
          oneMonthDueList.length > 0
            ? 'bg-gradient-to-br from-rose-50 via-amber-50 to-white border-rose-400'
            : 'bg-emerald-50 border-emerald-300'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-3 h-3 rounded-full ${
                oneMonthDueList.length > 0 ? 'bg-rose-600' : 'bg-emerald-600'
              }`}
            />
            <div>
              <h2 className="text-base font-extrabold text-slate-950">
                1 Month Completed — Automatic Top Credit / Udhar List ({oneMonthDueList.length})
              </h2>
              <p className="text-xs text-slate-700 font-medium">
                Jis bhi Partner ya Customer ke Credit / Udhar ko 1 Month (30 Days) poora ho jaye, wo automatic yahan sab se upar show hota hai
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {oneMonthDueList.length > 0 && (
              <span className="px-3 py-1 rounded-xl bg-rose-600 text-white text-xs font-black shadow-xs">
                Total 1M Due: {totalDue1mSummary}
              </span>
            )}
            <div className="inline-flex rounded-lg bg-white border border-slate-300 p-0.5 text-[10px] font-extrabold">
              <button
                type="button"
                onClick={() => setFilterCountryMode('all')}
                className={`px-2 py-1 rounded cursor-pointer ${
                  filterCountryMode === 'all' ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`}
              >
                All Countries
              </button>
              <button
                type="button"
                onClick={() => setFilterCountryMode('active')}
                className={`px-2 py-1 rounded cursor-pointer ${
                  filterCountryMode === 'active' ? 'bg-blue-600 text-white' : 'text-slate-700'
                }`}
              >
                Top Header ({effectiveCountry})
              </button>
            </div>
          </div>
        </div>

        {oneMonthDueList.length === 0 ? (
          <div className="rounded-xl bg-white/90 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
            Abhi koi 1 Month overdue Credit / Udhar pending nahi hai. Jab kisi ka 1 mahina poora hoga, automatic yahan upar aa jayega.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {oneMonthDueList.map((entry) => {
              const remaining = getCreditUdharRemaining(entry);
              const ageDays = getCreditUdharAgeDays(entry, todayMs);
              const cMeta = resolveCountryMeta({
                countryCode: entry.countryCode,
                city: entry.city,
                mobile: entry.mobile,
              });
              const formattedPhone = formatPhoneWithCountryCode(entry.mobile, cMeta.code);
              return (
                <div
                  key={`top-${entry.id}`}
                  className="rounded-xl bg-white border-2 border-rose-300 p-3 shadow-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          entry.accountType === 'partner'
                            ? 'bg-orange-500 text-white'
                            : 'bg-blue-600 text-white'
                        }`}
                      >
                        {entry.accountType === 'partner' ? 'Partner' : 'Customer'}
                      </span>
                      <CountryFlagBadge code={cMeta.code} flag={cMeta.flag} name={cMeta.name} size={14} />
                      <span className="font-extrabold text-sm text-slate-950 truncate">
                        {entry.fullName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700 shrink-0">
                        {cMeta.code} ({cMeta.dialCode}) · {cMeta.currency}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black uppercase">
                      {ageDays} Days · 1 Month+ Due
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-slate-700 font-semibold space-y-0.5">
                      <div>
                        <span className="font-mono">{formattedPhone}</span> · {cMeta.name} ({entry.city})
                        {entry.serviceLabel ? ` · ${entry.serviceLabel}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Start: <strong>{entry.issuedAt}</strong> · 1M Due: <strong>{entry.dueDate}</strong>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-bold text-rose-700 uppercase">Remaining Udhar</div>
                      <div className="text-base font-black text-rose-700">
                        {formatAmountForCountry(remaining, cMeta.currency)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-rose-100">
                    <ActionButton
                      variant="approve"
                      size="xs"
                      onClick={() => handleMarkFullPaid(entry)}
                    >
                      Mark Full Paid
                    </ActionButton>
                    <ActionButton
                      variant="payout"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => {
                        setPartialTarget(entry);
                        setPartialAmountInput(String(Math.min(remaining, Math.round(remaining / 2) || remaining)));
                      }}
                    >
                      Partial Pay
                    </ActionButton>
                    <ActionButton
                      variant="back"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => handleExtend30Days(entry)}
                    >
                      +30 Days Renew
                    </ActionButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ==================== 2. SUMMARY STATS ==================== */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5">
          <div className="font-bold text-rose-700 uppercase text-[10px]">
            1 Month+ Overdue Accounts
          </div>
          <div className="text-lg font-black text-rose-900 mt-0.5">
            {oneMonthDueList.length} · {totalDue1mSummary}
          </div>
        </div>
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5">
          <div className="font-bold text-amber-800 uppercase text-[10px]">
            Total Pending Credit / Udhar
          </div>
          <div className="text-lg font-black text-amber-950 mt-0.5">
            {totalActiveUdharSummary}
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
          <div className="font-bold text-emerald-700 uppercase text-[10px]">
            Total Recovered / Paid
          </div>
          <div className="text-lg font-black text-emerald-900 mt-0.5">
            {totalCollectedSummary}
          </div>
        </div>
      </section>

      {/* ==================== 3. ADD NEW CREDIT / UDHAR (PARTNER OR CUSTOMER) ==================== */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-950">
              Add New Credit / Udhar (Partner ya Customer)
            </h3>
            <p className="text-[11px] text-slate-600">
              1 Month (30 Days) due date automatic set hoti hai — 1 mahina complete hote hi account upar screen par aa jayega
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 border border-slate-300 p-1">
            <button
              type="button"
              onClick={() => {
                setAccountType('partner');
                setSelectedAccountRef('');
              }}
              className={`px-3 py-1 rounded-lg font-extrabold cursor-pointer ${
                accountType === 'partner' ? 'bg-orange-500 text-white' : 'text-slate-700'
              }`}
            >
              Partner Credit
            </button>
            <button
              type="button"
              onClick={() => {
                setAccountType('customer');
                setSelectedAccountRef('');
              }}
              className={`px-3 py-1 rounded-lg font-extrabold cursor-pointer ${
                accountType === 'customer' ? 'bg-blue-600 text-white' : 'text-slate-700'
              }`}
            >
              Customer Credit
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <select
            aria-label="Select Partner or Customer"
            value={selectedAccountRef}
            onChange={(e) => handleSelectDirectoryAccount(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
          >
            <option value="">
              -- Select {accountType === 'partner' ? 'Partner' : 'Customer'} (Optional) --
            </option>
            {(accountType === 'partner' ? partnerDirectoryOptions : customerDirectoryOptions).map(
              (item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.city} · {item.countryCode})
                </option>
              )
            )}
          </select>

          <select
            aria-label="Select Service Category"
            value={serviceId}
            onChange={(e) => {
              const nextId = e.target.value as UdharServiceCategory;
              const found = UDHAR_SIX_CATEGORIES.find((c) => c.id === nextId);
              setServiceId(nextId);
              if (found) setServiceLabel(found.label);
            }}
            className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-extrabold text-slate-900"
          >
            {UDHAR_SIX_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                Category: {c.label}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={`${accountType === 'partner' ? 'Partner' : 'Customer'} Full Name *`}
            className="bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
          />

          <input
            type="text"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="Mobile Number"
            className="bg-white border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-900"
          />

          <input
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City (e.g. Lahore, Dubai)"
            className="bg-white border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-900"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-700 block">
              Credit / Udhar Amount ({resolveCountryMeta({ countryCode, city, mobile }).currency}) *
            </span>
            <input
              type="number"
              min={1}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="e.g. 5000"
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-black text-slate-950"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-700 block">Credit Start Date</span>
            <input
              type="date"
              value={issuedAtInput}
              onChange={(e) => setIssuedAtInput(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold text-slate-900"
            />
          </label>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
            <div className="text-[10px] font-bold text-slate-500 uppercase">Auto 1-Month Due Date</div>
            <div className="font-mono font-extrabold text-blue-700">
              {addDaysIso(issuedAtInput || new Date().toISOString().slice(0, 10), 30)}
            </div>
          </div>

          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-700 block">Note / Reason</span>
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Stock credit, ride credit..."
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-semibold text-slate-900"
            />
          </label>

          <ActionButton variant="save" size="md" onClick={handleAddCreditEntry}>
            Save Credit / Udhar
          </ActionButton>
        </div>
      </section>

      {/* ==================== 4. FULL CREDIT / UDHAR LIST (AUTO-SORTED) ==================== */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${countryScopedLedger.length})` },
              { id: 'due_1m', label: `1 Month+ Due (${oneMonthDueList.length})` },
              {
                id: 'partner',
                label: `Partner (${countryScopedLedger.filter((e) => e.accountType === 'partner').length})`,
              },
              {
                id: 'customer',
                label: `Customer (${countryScopedLedger.filter((e) => e.accountType === 'customer').length})`,
              },
              {
                id: 'settled',
                label: `Settled (${countryScopedLedger.filter((e) => e.status === 'settled').length})`,
              },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTabFilter(t.id as typeof tabFilter)}
                className={`px-3 py-1.5 rounded-lg font-extrabold border cursor-pointer ${
                  tabFilter === t.id
                    ? 'bg-slate-900 text-white border-slate-950'
                    : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Name, ID, Mobile, City..."
            className="w-full sm:w-64 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 font-semibold text-slate-900"
          />
        </div>

        {filteredLedger.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-slate-500 font-semibold">
            No Credit / Udhar records match this filter.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredLedger.map((entry) => {
              const remaining = getCreditUdharRemaining(entry);
              const ageDays = getCreditUdharAgeDays(entry, todayMs);
              const isDue1m = isCreditUdharOneMonthDue(entry, todayMs);
              const is5d = isCreditUdharFiveDaysDue(entry, todayMs);
              const isInactive = isCreditUdharInactive(entry);
              const cat = resolveUdharCategory(entry);
              const cMeta = resolveCountryMeta({
                countryCode: entry.countryCode,
                city: entry.city,
                mobile: entry.mobile,
              });
              const formattedPhone = formatPhoneWithCountryCode(entry.mobile, cMeta.code);

              return (
                <div
                  key={entry.id}
                  className={`rounded-xl border p-3.5 space-y-2.5 ${
                    isDue1m
                      ? 'bg-rose-50/70 border-2 border-rose-400'
                      : is5d
                        ? 'bg-amber-50/60 border-2 border-amber-400'
                        : isInactive
                          ? 'bg-slate-50 border-slate-200 opacity-85'
                          : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            entry.accountType === 'partner'
                              ? 'bg-orange-500 text-white'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {entry.accountType === 'partner' ? 'Partner' : 'Customer'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-black uppercase">
                          {cat.label}
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                          <CountryFlagBadge code={cMeta.code} flag={cMeta.flag} name={cMeta.name} size={13} />
                          <span>{cMeta.code} ({cMeta.dialCode}) · {cMeta.currency}</span>
                        </span>
                        <span className="font-extrabold text-sm text-slate-950">
                          {entry.fullName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          ({entry.accountId})
                        </span>
                        {isDue1m ? (
                          <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase">
                            1 MONTH+ DUE ({ageDays} Days)
                          </span>
                        ) : is5d ? (
                          <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-black uppercase">
                            5 Days Due Window
                          </span>
                        ) : entry.status === 'settled' || remaining <= 0 ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black uppercase">
                            Settled / Paid
                          </span>
                        ) : entry.status === 'stopped' ? (
                          <span className="px-2 py-0.5 rounded bg-rose-900 text-white text-[10px] font-black uppercase">
                            Stopped
                          </span>
                        ) : entry.status === 'cancelled' ? (
                          <span className="px-2 py-0.5 rounded bg-slate-600 text-white text-[10px] font-black uppercase">
                            Cancelled
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                            {ageDays} Days · {Math.max(0, 30 - ageDays)} Days to 1M
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-700 font-semibold flex flex-wrap gap-x-3 gap-y-0.5">
                        <span className="font-mono">{formattedPhone}</span>
                        <span>
                          {cMeta.name} · {entry.city}
                        </span>
                        <span>🏷️ {cat.label}</span>
                      </div>

                      <div className="text-[11px] text-slate-600">
                        Issued: <strong>{entry.issuedAt}</strong> · 1M Due:{' '}
                        <strong>{entry.dueDate}</strong> · Note: {entry.note}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          Total: {formatAmountForCountry(entry.amount, cMeta.currency)} · Paid: {formatAmountForCountry(entry.paidAmount, cMeta.currency)}
                        </div>
                        <div
                          className={`text-base font-black ${
                            isDue1m
                              ? 'text-rose-700'
                              : isInactive
                                ? 'text-emerald-700'
                                : 'text-slate-950'
                          }`}
                        >
                          Due: {formatAmountForCountry(remaining, cMeta.currency)}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isInactive && (
                          <>
                            <ActionButton
                              variant="approve"
                              size="xs"
                              onClick={() => handleMarkFullPaid(entry)}
                            >
                              Mark Paid
                            </ActionButton>
                            <ActionButton
                              variant="payout"
                              size="xs"
                              flashSuccess={false}
                              onClick={() => {
                                setPartialTarget(entry);
                                setPartialAmountInput(String(remaining));
                              }}
                            >
                              Pay Part
                            </ActionButton>
                            <ActionButton
                              variant="suspend"
                              size="xs"
                              flashSuccess={false}
                              onClick={() => handleStopOrCancel(entry, 'stopped')}
                            >
                              Stop
                            </ActionButton>
                            <ActionButton
                              variant="back"
                              size="xs"
                              flashSuccess={false}
                              onClick={() => handleStopOrCancel(entry, 'cancelled')}
                            >
                              Cancel
                            </ActionButton>
                          </>
                        )}
                        <ActionButton
                          variant="delete"
                          size="xs"
                          flashSuccess={false}
                          onClick={() => setDeleteTarget(entry)}
                        >
                          Delete
                        </ActionButton>
                      </div>
                    </div>
                  </div>

                  {/* Reminder Sent Ticks */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-extrabold ${
                        entry.reminder5DaysSent
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      {entry.reminder5DaysSent ? '☑' : '☐'} Reminder Sent - 5 Days Before:{' '}
                      <strong>{entry.reminder5DaysSent ? 'YES ✓' : 'NO'}</strong>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border font-extrabold ${
                        entry.overdue1MonthSent
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      {entry.overdue1MonthSent ? '☑' : '☐'} 1 Month Alert Sent:{' '}
                      <strong>{entry.overdue1MonthSent ? 'YES ✓' : 'NO'}</strong>
                    </span>
                    {isInactive && (
                      <span className="text-slate-500 font-bold">
                        · Reminder Stopped ({entry.status.toUpperCase()})
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Partial Payment Modal */}
      {partialTarget && (
        <div
          className="fixed inset-0 z-[145] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPartialTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h4 className="text-base font-extrabold text-slate-950">Record Credit Payment</h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {partialTarget.fullName} · Remaining:{' '}
                {formatAmountForCountry(
                  getCreditUdharRemaining(partialTarget),
                  resolveCountryMeta({
                    countryCode: partialTarget.countryCode,
                    city: partialTarget.city,
                    mobile: partialTarget.mobile,
                  }).currency
                )}
              </p>
            </div>
            <input
              type="number"
              min={1}
              value={partialAmountInput}
              onChange={(e) => setPartialAmountInput(e.target.value)}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-black text-slate-950"
            />
            <div className="flex items-center justify-end gap-2">
              <ActionButton variant="back" size="sm" flashSuccess={false} onClick={() => setPartialTarget(null)}>
                Cancel
              </ActionButton>
              <ActionButton variant="approve" size="sm" onClick={handleConfirmPartialPay}>
                Save Payment
              </ActionButton>
            </div>
          </div>
        </div>
      )}

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Credit / Udhar Entry?"
        message={`Remove record for "${deleteTarget?.fullName}" (${
          deleteTarget
            ? formatAmountForCountry(
                deleteTarget.amount,
                resolveCountryMeta({
                  countryCode: deleteTarget.countryCode,
                  city: deleteTarget.city,
                  mobile: deleteTarget.mobile,
                }).currency
              )
            : ''
        })?`}
        confirmVariant="delete"
        confirmLabel="Yes, Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            const nextState = updateSuperAdminState((prev) => ({
              ...prev,
              creditUdharLedger: (prev.creditUdharLedger || []).filter(
                (item) => item.id !== deleteTarget.id
              ),
            }));
            void syncUdharStateToServer(nextState);
            onNotify(`Removed Credit / Udhar entry for ${deleteTarget.fullName} — future reminders stopped.`);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
