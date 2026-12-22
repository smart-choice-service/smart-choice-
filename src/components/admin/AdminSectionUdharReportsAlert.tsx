import { useMemo, useState } from 'react';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import { getCustomerAccounts, getPartnerAccounts } from '../../utils/authStorage';
import {
  buildProviderRecordFromPartnerAccount,
  CreditUdharEntry,
  downloadCsvReport,
  formatUdharReminderMessage,
  getCreditUdharAgeDays,
  getCreditUdharDaysUntilDue,
  getCreditUdharRemaining,
  getEffectiveAdminCountryFilter,
  isCreditUdharFiveDaysDue,
  isCreditUdharInactive,
  isCreditUdharOneMonthDue,
  resolveRecordCountryCode,
  resolveUdharCategory,
  runUdharReminderDispatchCycle,
  sortCreditUdharPriority,
  SuperAdminPanelState,
  syncUdharStateToServer,
  UDHAR_SIX_CATEGORIES,
  UdharServiceCategory,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { ActionButton, ConfirmActionModal } from '../ui/ActionButton';

interface AdminSectionUdharReportsAlertProps {
  panel: SuperAdminPanelState;
  onNotify: (msg: string) => void;
}

function addDaysIso(baseIso: string, days: number): string {
  const ts = Date.parse(`${baseIso}T00:00:00Z`);
  if (!Number.isFinite(ts)) {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }
  return new Date(ts + days * 86400000).toISOString().slice(0, 10);
}

function formatTime12h(hour: number, minute: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${suffix}`;
}

export function AdminSectionUdharReportsAlert({
  panel,
  onNotify,
}: AdminSectionUdharReportsAlertProps) {
  const effectiveCountry = getEffectiveAdminCountryFilter(panel);

  const [accountFilter, setAccountFilter] = useState<'all' | 'partner' | 'customer'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | UdharServiceCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'due_5d' | 'due_1m' | 'settled' | 'stopped' | 'cancelled'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'all' | '5_days_before' | '1_month_overdue'>('all');
  const [dispatchBusy, setDispatchBusy] = useState(false);

  // Quick Add Credit / Udhar form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newAccountType, setNewAccountType] = useState<'partner' | 'customer'>('partner');
  const [newAccountRef, setNewAccountRef] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newMobile, setNewMobile] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newCountryCode, setNewCountryCode] = useState(
    effectiveCountry !== 'ALL' ? effectiveCountry : 'PK'
  );
  const [newServiceId, setNewServiceId] = useState<UdharServiceCategory>('mart');
  const [newAmount, setNewAmount] = useState('');
  const [newIssuedAt, setNewIssuedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [newNote, setNewNote] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<CreditUdharEntry | null>(null);

  const reminderSettings = panel.udharReminderSettings || {
    enabled: true,
    reminderHour: 10,
    reminderMinute: 0,
  };
  const reminderHistory = panel.udharReminderHistory || [];
  const todayMs = Date.now();

  const partnerDirectoryOptions = useMemo(() => {
    const partners = getPartnerAccounts();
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
      serviceId: resolveUdharCategory({ serviceId: p.serviceId as UdharServiceCategory, serviceLabel: p.serviceId }).id,
    }));
  }, [panel.providers]);

  const customerDirectoryOptions = useMemo(() => {
    const customers = getCustomerAccounts();
    return customers.map((c) => {
      const ov = panel.userOverrides[c.id];
      const cc = resolveRecordCountryCode({
        countryCode: ov?.countryCode ?? c.countryCode,
        city: ov?.city,
        mobile: ov?.contactOverride ?? c.mobile,
      });
      return {
        id: c.id,
        name: c.name,
        mobile: ov?.contactOverride ?? c.mobile,
        city: ov?.city || (cc === 'PK' ? 'Lahore' : 'Dubai'),
        countryCode: cc,
      };
    });
  }, [panel.userOverrides]);

  const sortedLedger = useMemo(
    () => sortCreditUdharPriority(panel.creditUdharLedger || [], todayMs),
    [panel.creditUdharLedger, todayMs]
  );

  const due5DaysEntries = useMemo(
    () => sortedLedger.filter((e) => isCreditUdharFiveDaysDue(e, todayMs)),
    [sortedLedger, todayMs]
  );

  const due1MonthEntries = useMemo(
    () => sortedLedger.filter((e) => isCreditUdharOneMonthDue(e, todayMs)),
    [sortedLedger, todayMs]
  );

  const filteredLedger = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedLedger.filter((entry) => {
      const cat = resolveUdharCategory(entry);
      if (accountFilter !== 'all' && entry.accountType !== accountFilter) return false;
      if (categoryFilter !== 'ALL' && cat.id !== categoryFilter) return false;

      if (statusFilter === 'due_5d' && !isCreditUdharFiveDaysDue(entry, todayMs)) return false;
      if (statusFilter === 'due_1m' && !isCreditUdharOneMonthDue(entry, todayMs)) return false;
      if (statusFilter === 'settled' && entry.status !== 'settled' && getCreditUdharRemaining(entry) > 0) {
        return false;
      }
      if (statusFilter === 'stopped' && entry.status !== 'stopped') return false;
      if (statusFilter === 'cancelled' && entry.status !== 'cancelled') return false;

      if (!q) return true;
      return (
        entry.fullName.toLowerCase().includes(q) ||
        entry.mobile.toLowerCase().includes(q) ||
        entry.city.toLowerCase().includes(q) ||
        cat.label.toLowerCase().includes(q)
      );
    });
  }, [sortedLedger, accountFilter, categoryFilter, statusFilter, searchQuery, todayMs]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return reminderHistory;
    return reminderHistory.filter((h) => h.reminderType === historyFilter);
  }, [reminderHistory, historyFilter]);

  const timeInputValue = `${String(reminderSettings.reminderHour ?? 10).padStart(2, '0')}:${String(
    reminderSettings.reminderMinute ?? 0
  ).padStart(2, '0')}`;

  const handleToggleEnabled = () => {
    const nextEnabled = !reminderSettings.enabled;
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      udharReminderSettings: {
        ...(prev.udharReminderSettings || { enabled: true, reminderHour: 10, reminderMinute: 0 }),
        enabled: nextEnabled,
      },
    }));
    void syncUdharStateToServer(nextState);
    onNotify(
      nextEnabled
        ? 'Udhar Automatic Reminder System ON — Subah 10 AM par automatic reminders bhejega ✅'
        : 'Udhar Automatic Reminder System OFF kar diya gaya.'
    );
  };

  const handleChangeReminderTime = (timeStr: string) => {
    const [hRaw, mRaw] = timeStr.split(':');
    const hour = Math.min(23, Math.max(0, Number(hRaw) || 10));
    const minute = Math.min(59, Math.max(0, Number(mRaw) || 0));
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      udharReminderSettings: {
        ...(prev.udharReminderSettings || { enabled: true, reminderHour: 10, reminderMinute: 0 }),
        reminderHour: hour,
        reminderMinute: minute,
      },
    }));
    void syncUdharStateToServer(nextState);
    onNotify(`Reminder Time updated to ${formatTime12h(hour, minute)} ✅`);
  };

  const handleRunManualDispatchAll = async () => {
    setDispatchBusy(true);
    try {
      const res = await runUdharReminderDispatchCycle({ forceManual: true });
      if (res.sentCount === 0) {
        onNotify('Abhi koi naya pending 5-Days Due ya 1-Month Overdue reminder baaqi nahi hai.');
      } else {
        onNotify(
          `Sent ${res.sentCount} Udhar reminder(s) via App Notification + SMS + WhatsApp (if configured) ✅`
        );
      }
    } finally {
      setDispatchBusy(false);
    }
  };

  const handleSendSingleEntryReminder = async (
    entry: CreditUdharEntry,
    type: '5_days_before' | '1_month_overdue'
  ) => {
    if (isCreditUdharInactive(entry)) {
      onNotify(`Cannot send reminder — ${entry.fullName} status is ${entry.status.toUpperCase()}.`);
      return;
    }
    setDispatchBusy(true);
    try {
      const res = await runUdharReminderDispatchCycle({
        forceManual: true,
        targetEntryId: entry.id,
        targetType: type,
      });
      if (res.sentCount > 0) {
        onNotify(
          `${type === '5_days_before' ? '5-Days Due' : '1-Month Overdue'} reminder sent to ${entry.fullName} ✅`
        );
      } else {
        onNotify(`Reminder already sent or ${entry.fullName} is no longer eligible.`);
      }
    } finally {
      setDispatchBusy(false);
    }
  };

  const handleUpdateEntryStatus = (
    entry: CreditUdharEntry,
    nextStatus: 'settled' | 'stopped' | 'cancelled'
  ) => {
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: (prev.creditUdharLedger || []).map((item) => {
        if (item.id !== entry.id) return item;
        if (nextStatus === 'settled') {
          return { ...item, paidAmount: item.amount, status: 'settled' };
        }
        return { ...item, status: nextStatus };
      }),
    }));
    void syncUdharStateToServer(nextState);
    if (nextStatus === 'settled') {
      onNotify(`Marked Paid: ${entry.fullName} — isko dobara reminder nahi jayega ✅`);
    } else if (nextStatus === 'stopped') {
      onNotify(`Credit / Udhar STOPPED for ${entry.fullName} — future reminders band kar diye gaye.`);
    } else {
      onNotify(`Credit / Udhar CANCELLED for ${entry.fullName} — future reminders band kar diye gaye.`);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const removedName = deleteTarget.fullName;
    const removedId = deleteTarget.id;
    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: (prev.creditUdharLedger || []).filter((item) => item.id !== removedId),
    }));
    void syncUdharStateToServer(nextState);
    setDeleteTarget(null);
    onNotify(`Deleted ${removedName} — future reminders permanently stopped.`);
  };

  const handleAddQuickUdhar = () => {
    const cleanName = newFullName.trim();
    const numAmt = Number(newAmount);
    if (!cleanName) {
      onNotify('Please select or enter Partner / Customer name.');
      return false;
    }
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      onNotify('Please enter a valid Udhar amount greater than 0.');
      return false;
    }
    const issued = newIssuedAt || new Date().toISOString().slice(0, 10);
    const due = addDaysIso(issued, 30);
    const catMeta = UDHAR_SIX_CATEGORIES.find((c) => c.id === newServiceId) || UDHAR_SIX_CATEGORIES[2];

    const newEntry: CreditUdharEntry = {
      id: `udhar-${Date.now()}`,
      accountType: newAccountType,
      accountId: newAccountRef || `${newAccountType}-${Date.now().toString().slice(-5)}`,
      fullName: cleanName,
      mobile: newMobile.trim() || '—',
      city: newCity.trim() || (newCountryCode === 'PK' ? 'Lahore' : 'Dubai'),
      countryCode: newCountryCode || 'AE',
      serviceId: catMeta.id,
      serviceLabel: catMeta.label,
      amount: Number(numAmt.toFixed(2)),
      paidAmount: 0,
      issuedAt: issued,
      dueDate: due,
      note: newNote.trim() || `${catMeta.label} Credit / Udhar`,
      status: 'pending',
      createdAt: new Date().toISOString().slice(0, 10),
      reminder5DaysSent: false,
      overdue1MonthSent: false,
    };

    const nextState = updateSuperAdminState((prev) => ({
      ...prev,
      creditUdharLedger: [newEntry, ...(prev.creditUdharLedger || [])],
    }));
    void syncUdharStateToServer(nextState);

    setNewAccountRef('');
    setNewFullName('');
    setNewMobile('');
    setNewCity('');
    setNewAmount('');
    setNewNote('');
    setShowAddForm(false);
    onNotify(`Added ${catMeta.label} Udhar for ${cleanName} (Due: ${due}) ✅`);
    return true;
  };

  const handleExportUdharCsv = () => {
    const rows = sortedLedger.map((entry) => {
      const cat = resolveUdharCategory(entry);
      const rem = getCreditUdharRemaining(entry);
      return {
        ID: entry.id,
        AccountType: entry.accountType.toUpperCase(),
        Name: entry.fullName,
        Mobile: entry.mobile,
        Category: cat.label,
        City: entry.city,
        Country: entry.countryCode,
        TotalAmount: entry.amount,
        PaidAmount: entry.paidAmount,
        RemainingDue: rem,
        IssuedDate: entry.issuedAt,
        DueDate: entry.dueDate,
        Status: entry.status.toUpperCase(),
        ReminderSent_5DaysBefore: entry.reminder5DaysSent ? 'YES' : 'NO',
        AlertSent_1MonthOverdue: entry.overdue1MonthSent ? 'YES' : 'NO',
      };
    });
    downloadCsvReport('smart-choice-1month-udhar-alerts-and-reminders.csv', rows);
    onNotify('Downloaded 1 Month Credit / Udhar Alert Report CSV ✅');
  };

  const handleExportHistoryCsv = () => {
    const rows = reminderHistory.map((h) => ({
      SentAt: h.sentAt,
      RecipientName: h.recipientName,
      AccountType: h.accountType.toUpperCase(),
      Category: h.serviceLabel,
      Mobile: h.mobile,
      ReminderType: h.reminderType === '5_days_before' ? '5 DAYS BEFORE DUE' : '1 MONTH OVERDUE',
      Amount: h.amountText,
      DueDate: h.dueDate,
      AppNotification: h.channels.appNotification ? 'YES' : 'NO',
      SMS: h.channels.sms ? 'YES' : 'NO',
      WhatsApp: h.channels.whatsapp ? 'YES' : 'NO',
      Trigger: h.triggerMode === 'auto_10am' ? 'Auto 10:00 AM' : 'Manual',
      Message: h.message,
    }));
    downloadCsvReport('smart-choice-udhar-message-history.csv', rows);
    onNotify('Downloaded Udhar Reminder Message History CSV ✅');
  };

  return (
    <section className="rounded-2xl bg-white border-2 border-rose-300 shadow-sm p-4 sm:p-5 space-y-5">
      {/* ==================== HEADER + MASTER REMINDER CONTROLS ==================== */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rose-200 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`w-3 h-3 rounded-full shrink-0 ${
                reminderSettings.enabled ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <h3 className="text-base sm:text-lg font-black text-slate-950">
              1 Month Credit / Udhar Alert — Automatic Customer &amp; Partner Reminders
            </h3>
          </div>
          <p className="text-xs text-slate-700 font-medium">
            All 6 Categories (EATS, SPA CENTER, MART, MARKETPLACE, HOME SERVICES, SMART DRIVE) · Customer &amp; Partner · App Notification + SMS + WhatsApp
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 1. Reminder ON / OFF Button */}
          <button
            type="button"
            onClick={handleToggleEnabled}
            className={`px-3.5 py-2 rounded-xl text-xs font-black border-2 transition-colors cursor-pointer shadow-xs flex items-center gap-1.5 ${
              reminderSettings.enabled
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                : 'bg-slate-200 hover:bg-slate-300 text-slate-900 border-slate-400'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">
              {reminderSettings.enabled ? 'notifications_active' : 'notifications_off'}
            </span>
            <span>Auto Reminder: {reminderSettings.enabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* 2. Reminder Time (Default 10:00 AM) */}
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-950">
            <span className="material-symbols-outlined text-[16px] text-amber-700">schedule</span>
            <span>Reminder Time:</span>
            <input
              type="time"
              aria-label="Daily Udhar Reminder Time"
              value={timeInputValue}
              onChange={(e) => handleChangeReminderTime(e.target.value)}
              className="bg-white border border-amber-300 rounded-lg px-2 py-0.5 font-mono font-black text-slate-950 text-xs"
            />
            <span className="text-[11px] font-extrabold text-amber-800">
              ({formatTime12h(reminderSettings.reminderHour ?? 10, reminderSettings.reminderMinute ?? 0)} Daily)
            </span>
          </label>
        </div>
      </div>

      {/* ==================== ACTION BAR & QUICK SUMMARY ==================== */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#F5F7FA] border border-slate-200 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 font-extrabold">
            5 Days Before Due: {due5DaysEntries.length}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-rose-100 border border-rose-300 text-rose-950 font-extrabold">
            1 Month Overdue: {due1MonthEntries.length}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-blue-100 border border-blue-300 text-blue-950 font-extrabold">
            Message History Logs: {reminderHistory.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActionButton
            variant="payout"
            size="xs"
            disabled={dispatchBusy}
            onClick={() => void handleRunManualDispatchAll()}
          >
            {dispatchBusy ? 'Sending...' : 'Send Due Reminders Now'}
          </ActionButton>
          <ActionButton
            variant="edit"
            size="xs"
            flashSuccess={false}
            onClick={() => setShowAddForm((v) => !v)}
          >
            {showAddForm ? 'Close Add Udhar' : '+ Add Credit / Udhar'}
          </ActionButton>
          <ActionButton
            variant="save"
            size="xs"
            onClick={handleExportUdharCsv}
          >
            Export Udhar CSV
          </ActionButton>
          <ActionButton
            variant="view"
            size="xs"
            onClick={() => {
              window.print();
              onNotify('Opened PDF print dialog.');
            }}
          >
            Print PDF
          </ActionButton>
        </div>
      </div>

      {/* ==================== 2 AUTOMATIC MESSAGE TEMPLATES PREVIEW ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
        <div className="rounded-xl bg-amber-50/90 border border-amber-300 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-black uppercase">
              1. REMINDER - 5 DAYS BEFORE DUE DATE
            </span>
            <span className="text-[11px] font-bold text-amber-900">
              Auto {formatTime12h(reminderSettings.reminderHour ?? 10, reminderSettings.reminderMinute ?? 0)} · App + SMS + WhatsApp
            </span>
          </div>
          <p className="text-slate-900 font-semibold leading-relaxed bg-white/90 rounded-lg border border-amber-200 p-2.5">
            &ldquo;Assalam o Alaikum [Name], aapka Credit / Udhar [Amount] ka 5 din baad due hai. Due Date: [Date]. Please time par pay kar dein. - Smart Choice&rdquo;
          </p>
        </div>

        <div className="rounded-xl bg-rose-50/90 border border-rose-300 p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase">
              2. OVERDUE - AFTER 1 MONTH (30 DAYS)
            </span>
            <span className="text-[11px] font-bold text-rose-900">
              Auto {formatTime12h(reminderSettings.reminderHour ?? 10, reminderSettings.reminderMinute ?? 0)} · App + SMS + WhatsApp
            </span>
          </div>
          <p className="text-slate-900 font-semibold leading-relaxed bg-white/90 rounded-lg border border-rose-200 p-2.5">
            &ldquo;Assalam o Alaikum [Name], aapka Credit / Udhar [Amount] ka 1 Month poora ho gaya hai. Due Date: [Date] thi. Please foran pay kar dein, warna aapka Credit / Udhar STOP ho jayega. - Smart Choice&rdquo;
          </p>
        </div>
      </div>

      {/* ==================== QUICK ADD UDHAR FORM (6 CATEGORIES, PARTNER & CUSTOMER) ==================== */}
      {showAddForm && (
        <div className="rounded-xl bg-slate-50 border border-slate-300 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-sm text-slate-950">
              Add Partner / Customer Udhar (All 6 Categories Supported)
            </span>
            <div className="inline-flex rounded-lg bg-white border border-slate-300 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setNewAccountType('partner');
                  setNewAccountRef('');
                }}
                className={`px-3 py-1 rounded font-extrabold cursor-pointer ${
                  newAccountType === 'partner' ? 'bg-orange-500 text-white' : 'text-slate-700'
                }`}
              >
                Partner
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewAccountType('customer');
                  setNewAccountRef('');
                }}
                className={`px-3 py-1 rounded font-extrabold cursor-pointer ${
                  newAccountType === 'customer' ? 'bg-blue-600 text-white' : 'text-slate-700'
                }`}
              >
                Customer
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              aria-label="Select Account from Directory"
              value={newAccountRef}
              onChange={(e) => {
                const id = e.target.value;
                setNewAccountRef(id);
                if (!id) return;
                if (newAccountType === 'partner') {
                  const pt = partnerDirectoryOptions.find((p) => p.id === id);
                  if (pt) {
                    setNewFullName(pt.name);
                    setNewMobile(pt.mobile);
                    setNewCity(pt.city);
                    setNewCountryCode(pt.countryCode);
                    setNewServiceId(pt.serviceId);
                  }
                } else {
                  const cu = customerDirectoryOptions.find((c) => c.id === id);
                  if (cu) {
                    setNewFullName(cu.name);
                    setNewMobile(cu.mobile);
                    setNewCity(cu.city);
                    setNewCountryCode(cu.countryCode);
                  }
                }
              }}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-slate-900"
            >
              <option value="">-- Pick {newAccountType === 'partner' ? 'Partner' : 'Customer'} --</option>
              {(newAccountType === 'partner' ? partnerDirectoryOptions : customerDirectoryOptions).map(
                (item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.city} · {item.countryCode})
                  </option>
                )
              )}
            </select>

            <select
              aria-label="Select Service Category"
              value={newServiceId}
              onChange={(e) => setNewServiceId(e.target.value as UdharServiceCategory)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-extrabold text-slate-900"
            >
              {UDHAR_SIX_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  Category: {c.label}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={newFullName}
              onChange={(e) => setNewFullName(e.target.value)}
              placeholder="Full Name *"
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-slate-900"
            />
            <input
              type="text"
              value={newMobile}
              onChange={(e) => setNewMobile(e.target.value)}
              placeholder="Mobile (+971 / +92...)"
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
            <input
              type="number"
              min={1}
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder={`Udhar Amount (${resolveCountryMeta({ countryCode: newCountryCode, city: newCity, mobile: newMobile }).currency}) *`}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-black text-slate-950"
            />
            <input
              type="date"
              value={newIssuedAt}
              onChange={(e) => setNewIssuedAt(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-bold text-slate-900"
            />
            <input
              type="text"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="City"
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
            />
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Note"
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-semibold text-slate-900"
            />
            <ActionButton variant="save" size="sm" onClick={handleAddQuickUdhar}>
              Save Udhar Entry
            </ActionButton>
          </div>
        </div>
      )}

      {/* ==================== 6 CATEGORIES & ACCOUNT FILTERS ==================== */}
      <div className="space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-extrabold text-slate-700 mr-1">6 Categories:</span>
          <button
            type="button"
            onClick={() => setCategoryFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg border font-extrabold cursor-pointer ${
              categoryFilter === 'ALL'
                ? 'bg-slate-900 text-white border-slate-950'
                : 'bg-slate-50 text-slate-800 border-slate-300'
            }`}
          >
            ALL ({sortedLedger.length})
          </button>
          {UDHAR_SIX_CATEGORIES.map((cat) => {
            const count = sortedLedger.filter((e) => resolveUdharCategory(e).id === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-2.5 py-1 rounded-lg border font-extrabold cursor-pointer ${
                  categoryFilter === cat.id
                    ? 'bg-orange-500 text-white border-orange-600'
                    : 'bg-slate-50 text-slate-800 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Accounts' },
                { id: 'partner', label: 'Partner Only' },
                { id: 'customer', label: 'Customer Only' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAccountFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                  accountFilter === opt.id
                    ? 'bg-blue-600 text-white border-blue-700'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}

            <select
              aria-label="Filter Udhar Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-bold text-slate-800"
            >
              <option value="all">All Status</option>
              <option value="due_5d">5 Days Before Due</option>
              <option value="due_1m">1 Month Overdue</option>
              <option value="settled">Paid / Settled</option>
              <option value="stopped">Stopped</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Partner / Customer, Mobile, Category..."
            className="w-full sm:w-64 bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 font-semibold text-slate-900"
          />
        </div>
      </div>

      {/* ==================== UDHAR LIST WITH 5-DAY & 1-MONTH SENT TICKS ==================== */}
      <div className="space-y-2.5 text-xs">
        {filteredLedger.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-slate-500 font-semibold">
            No Credit / Udhar accounts match the selected category or filter.
          </div>
        ) : (
          filteredLedger.map((entry) => {
            const cat = resolveUdharCategory(entry);
            const remaining = getCreditUdharRemaining(entry);
            const ageDays = getCreditUdharAgeDays(entry, todayMs);
            const daysLeft = getCreditUdharDaysUntilDue(entry, todayMs);
            const is1m = isCreditUdharOneMonthDue(entry, todayMs);
            const is5d = isCreditUdharFiveDaysDue(entry, todayMs);
            const inactive = isCreditUdharInactive(entry);
            const cMeta = resolveCountryMeta({
              countryCode: entry.countryCode,
              city: entry.city,
              mobile: entry.mobile,
            });
            const formattedPhone = formatPhoneWithCountryCode(entry.mobile, cMeta.code);

            return (
              <div
                key={`rep-udhar-${entry.id}`}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  is1m
                    ? 'bg-rose-50/70 border-2 border-rose-400'
                    : is5d
                      ? 'bg-amber-50/70 border-2 border-amber-400'
                      : inactive
                        ? 'bg-slate-50 border-slate-200 opacity-85'
                        : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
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
                      <span className="font-extrabold text-sm text-slate-950">{entry.fullName}</span>
                      {is1m ? (
                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase">
                          1 Month+ Overdue ({ageDays}d)
                        </span>
                      ) : is5d ? (
                        <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-black uppercase">
                          {daysLeft} Days Left to Due
                        </span>
                      ) : entry.status === 'settled' || remaining <= 0 ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-black uppercase">
                          Paid · Reminder Off
                        </span>
                      ) : entry.status === 'stopped' ? (
                        <span className="px-2 py-0.5 rounded bg-rose-900 text-white text-[10px] font-black uppercase">
                          Stopped · Reminder Off
                        </span>
                      ) : entry.status === 'cancelled' ? (
                        <span className="px-2 py-0.5 rounded bg-slate-600 text-white text-[10px] font-black uppercase">
                          Cancelled · Reminder Off
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 text-[10px] font-bold">
                          {daysLeft} Days Left
                        </span>
                      )}
                    </div>

                    <div className="text-slate-700 font-semibold flex flex-wrap gap-x-3 gap-y-0.5">
                      <span className="font-mono">{formattedPhone}</span>
                      <span>
                        {cMeta.name} · {entry.city} ({cMeta.code})
                      </span>
                      <span>
                        Issued: <strong>{entry.issuedAt}</strong> · Due: <strong>{entry.dueDate}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        Total {formatAmountForCountry(entry.amount, cMeta.currency)} · Paid {formatAmountForCountry(entry.paidAmount, cMeta.currency)}
                      </div>
                      <div
                        className={`text-base font-black ${
                          is1m
                            ? 'text-rose-700'
                            : is5d
                              ? 'text-amber-800'
                              : inactive
                                ? 'text-emerald-700'
                                : 'text-slate-950'
                        }`}
                      >
                        Due: {formatAmountForCountry(remaining, cMeta.currency)}
                      </div>
                    </div>

                    {/* Mark Paid, Stop, Cancel, Delete Actions */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!inactive && (
                        <>
                          <ActionButton
                            variant="approve"
                            size="xs"
                            onClick={() => handleUpdateEntryStatus(entry, 'settled')}
                          >
                            Mark Paid
                          </ActionButton>
                          <ActionButton
                            variant="suspend"
                            size="xs"
                            flashSuccess={false}
                            onClick={() => handleUpdateEntryStatus(entry, 'stopped')}
                          >
                            Stop
                          </ActionButton>
                          <ActionButton
                            variant="back"
                            size="xs"
                            flashSuccess={false}
                            onClick={() => handleUpdateEntryStatus(entry, 'cancelled')}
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

                {/* Required Reminder Ticks Row: 5 Days Before YES / NO + 1 Month Alert Sent YES / NO */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-extrabold text-[11px] ${
                        entry.reminder5DaysSent
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      <span>{entry.reminder5DaysSent ? '☑' : '☐'}</span>
                      <span>
                        Reminder Sent - 5 Days Before:{' '}
                        <strong className={entry.reminder5DaysSent ? 'text-emerald-700' : 'text-slate-600'}>
                          {entry.reminder5DaysSent ? 'YES ✓' : 'NO'}
                        </strong>
                      </span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-extrabold text-[11px] ${
                        entry.overdue1MonthSent
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      <span>{entry.overdue1MonthSent ? '☑' : '☐'}</span>
                      <span>
                        1 Month Alert Sent:{' '}
                        <strong className={entry.overdue1MonthSent ? 'text-emerald-700' : 'text-slate-600'}>
                          {entry.overdue1MonthSent ? 'YES ✓' : 'NO'}
                        </strong>
                      </span>
                    </span>
                  </div>

                  {!inactive ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!entry.reminder5DaysSent && !is1m && (
                        <button
                          type="button"
                          disabled={dispatchBusy}
                          onClick={() => void handleSendSingleEntryReminder(entry, '5_days_before')}
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          Send 5-Day Reminder
                        </button>
                      )}
                      {!entry.overdue1MonthSent && is1m && (
                        <button
                          type="button"
                          disabled={dispatchBusy}
                          onClick={() => void handleSendSingleEntryReminder(entry, '1_month_overdue')}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          Send 1-Month Overdue Alert
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] font-bold text-slate-500">
                      Closed ({entry.status.toUpperCase()}) — Dobara reminder nahi jayega
                    </span>
                  )}
                </div>

                {!inactive && (is5d || is1m) && (
                  <div className="rounded-lg bg-white/80 border border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-700">
                    <span className="font-bold text-slate-900">Auto Message Preview: </span>
                    {formatUdharReminderMessage(entry, is1m ? '1_month_overdue' : '5_days_before')}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ==================== MESSAGE HISTORY (KIS KO KAB MESSAGE GAYA) ==================== */}
      <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h4 className="text-sm font-black text-slate-950">
              Reminder Message History ({filteredHistory.length})
            </h4>
            <p className="text-[11px] text-slate-600 font-medium">
              Kis Partner / Customer ko kab kaunsa message gaya (App Notification + SMS + WhatsApp)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${reminderHistory.length})` },
                {
                  id: '5_days_before',
                  label: `5 Days Before (${reminderHistory.filter((h) => h.reminderType === '5_days_before').length})`,
                },
                {
                  id: '1_month_overdue',
                  label: `1 Month Overdue (${reminderHistory.filter((h) => h.reminderType === '1_month_overdue').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer ${
                  historyFilter === tab.id
                    ? 'bg-slate-900 text-white border-slate-950'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <ActionButton
              variant="save"
              size="xs"
              onClick={handleExportHistoryCsv}
            >
              Export History CSV
            </ActionButton>
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="rounded-lg bg-white border border-slate-200 p-4 text-center text-xs text-slate-500 font-semibold">
            Abhi tak koi reminder message send nahi hua. Subah {formatTime12h(reminderSettings.reminderHour ?? 10, reminderSettings.reminderMinute ?? 0)} par automatic send hone ke baad (ya manual send ke baad) yahan poori list show hogi.
          </div>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {filteredHistory.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-white border border-slate-200 p-3 space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        item.accountType === 'partner'
                          ? 'bg-orange-500 text-white'
                          : 'bg-blue-600 text-white'
                      }`}
                    >
                      {item.accountType === 'partner' ? 'Partner' : 'Customer'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px] font-black">
                      {item.serviceLabel}
                    </span>
                    <span className="font-extrabold text-slate-950">{item.recipientName}</span>
                    <span className="text-slate-500 font-semibold">({item.mobile})</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        item.reminderType === '5_days_before'
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-rose-100 text-rose-900 border border-rose-300'
                      }`}
                    >
                      {item.reminderType === '5_days_before' ? '5 Days Before' : '1 Month Overdue'}
                    </span>
                  </div>

                  <div className="text-[11px] font-bold text-slate-600">
                    {new Date(item.sentAt).toLocaleString([], {
                      year: 'numeric',
                      month: 'short',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    ·{' '}
                    <span className="text-slate-800">
                      {item.triggerMode === 'auto_10am' ? 'Auto 10 AM' : 'Manual'}
                    </span>
                  </div>
                </div>

                <p className="text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium">
                  {item.message}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-[10px] font-extrabold">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                    App Notification ✓
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border ${
                      item.channels.sms
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                    title={item.smsStatus}
                  >
                    SMS: {item.channels.sms ? 'Sent ✓' : item.smsStatus || 'Not Configured'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border ${
                      item.channels.whatsapp
                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                    title={item.whatsappStatus}
                  >
                    WhatsApp: {item.channels.whatsapp ? 'Sent ✓' : item.whatsappStatus || 'Not Configured'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmActionModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Credit / Udhar & Stop Reminders?"
        message={`Delete record for "${deleteTarget?.fullName}"? Iske baad is bande ko koi automatic reminder nahi jayega.`}
        confirmVariant="delete"
        confirmLabel="Yes, Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}
