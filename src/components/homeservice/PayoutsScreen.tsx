import { useState } from 'react';
import { AdminPaymentProofsPanel } from '../admin/AdminPaymentProofsPanel';
import type { CountryManager, TransactionRecord } from './types';

const VISIBILITY_ROLES = [
  'Customers',
  'Smart Partners',
  'Restaurants',
  'Sellers',
  'Smart Drive',
  'Delivery',
];

const COMMISSION_MODULES = [
  {
    label: 'Home Service Partner (Smart Professional)',
    rate: '20%',
    isFixed: false,
  },
  { label: 'Restaurant Partner', rate: '15%', isFixed: false },
  { label: 'Marketplace Seller', rate: '12%', isFixed: false },
  { label: 'Smart Drive Driver', rate: '18%', isFixed: false },
  { label: 'Delivery Partner', rate: 'AED 5.00 Fixed', isFixed: true },
];

interface PayoutsScreenProps {
  transactions: TransactionRecord[];
  managers: CountryManager[];
  onReleaseTransaction: (txId: string) => void;
  onAddManager: (manager: Omit<CountryManager, 'id'>) => void;
  onToggleManagerCommissionAccess: (managerId: string) => void;
}

export function PayoutsScreen({
  transactions,
  managers,
  onReleaseTransaction,
  onAddManager,
  onToggleManagerCommissionAccess,
}: PayoutsScreenProps) {
  const [activeTab, setActiveTab] = useState<
    'transactions' | 'rules' | 'managers'
  >('transactions');
  const [settlementSchedule, setSettlementSchedule] = useState(
    'Payout: Scheduled Daily',
  );
  const [roleVisibility, setRoleVisibility] = useState<Record<string, boolean>>({
    Customers: true,
    'Smart Partners': true,
    Restaurants: true,
    Sellers: true,
    'Smart Drive': true,
    Delivery: false,
  });
  const [commissionScope, setCommissionScope] = useState(
    'Scope: Country-Wise (UAE)',
  );
  const [commissionType, setCommissionType] = useState('Type: Percentage (%)');
  const [samplePaymentAed, setSamplePaymentAed] = useState('100');
  const [sampleRatePercent, setSampleRatePercent] = useState('20');
  const [gatewayStates, setGatewayStates] = useState<Record<string, boolean>>({
    'Stripe Connect (Split Payouts)': true,
    'UAE Bank Transfer / IBAN Rail': true,
    'Cash on Service (Ledger)': true,
  });
  const [showAddManager, setShowAddManager] = useState(false);
  const [mgrName, setMgrName] = useState('');
  const [mgrRole, setMgrRole] = useState('Regional Operations Manager');
  const [mgrRegions, setMgrRegions] = useState('Dubai & Northern Emirates');
  const [mgrCommissionAccess, setMgrCommissionAccess] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const handleExportReport = () => {
    const csv = [
      [
        'Transaction ID',
        'Module & Method',
        'Currency',
        'Customer Paid',
        'Commission',
        'Partner Payout',
        'Status',
      ].join(','),
      ...transactions.map((t) =>
        [
          t.id,
          `"${t.moduleAndMethod}"`,
          t.currency,
          t.customerPaid.toFixed(2),
          `${t.commissionAmount.toFixed(2)} (${t.commissionLabel})`,
          t.partnerPayout.toFixed(2),
          t.status,
        ].join(','),
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'smart-choice-financial-report.csv';
    link.click();
    URL.revokeObjectURL(url);
    setExportNotice(
      `Exported ${transactions.length} transactions (${settlementSchedule}).`,
    );
  };

  const handleCreateManager = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mgrName.trim()) return;
    onAddManager({
      name: mgrName.trim(),
      role: mgrRole.trim(),
      assignedRegions: mgrRegions.trim(),
      permissionsSummary: mgrCommissionAccess
        ? `Assigned: ${mgrRegions.trim()} · Permissions: Edit Commission Rates (Main Admin Granted), Release Payouts`
        : `Assigned: ${mgrRegions.trim()} · Permissions: Manage Areas, Edit KM Limits, Partner Assignments · Commission Edit: Restricted`,
      commissionAccess: mgrCommissionAccess,
    });
    setMgrName('');
    setShowAddManager(false);
  };

  const paymentNumeric = Math.max(0, Number(samplePaymentAed) || 0);
  const rateNumeric = Math.max(
    0,
    Math.min(100, Number(sampleRatePercent) || 0),
  );
  const calculatedCommission =
    commissionType === 'Type: Fixed Amount'
      ? Math.min(paymentNumeric, rateNumeric)
      : (paymentNumeric * rateNumeric) / 100;
  const calculatedPartnerEarnings = Math.max(
    0,
    paymentNumeric - calculatedCommission,
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[36px] tracking-[-0.25px] font-bold text-on-surface">
            Global Financial Management
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            Automated customer payments, instant commission splitting, partner
            payouts, gateway controls, and manager permissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Settlement Schedule"
            value={settlementSchedule}
            onChange={(e) => setSettlementSchedule(e.target.value)}
            className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-label text-[12px] font-semibold text-on-surface focus:outline-none focus:border-primary"
          >
            <option>Payout: Instant (Where Supported)</option>
            <option>Payout: Same-Day Settlement</option>
            <option>Payout: Scheduled Daily</option>
            <option>Payout: Weekly</option>
            <option>Payout: Monthly</option>
          </select>

          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-primary text-on-primary px-4 py-2.5 font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>Export Report</span>
          </button>
        </div>
      </header>

      {exportNotice && (
        <div
          role="status"
          className="rounded-md bg-primary-container text-on-primary-container px-4 py-2.5 flex items-center justify-between"
        >
          <span className="font-label text-[13px] font-semibold">
            {exportNotice}
          </span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            aria-label="Dismiss notice"
            className="p-1 rounded-sm hover:bg-primary/10 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      <section
        aria-label="Financial summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      >
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Customer Payments
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-primary tabular-nums">
            AED 612,400
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Company Commissions
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-accent tabular-nums">
            AED 91,860
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Partner Earnings
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-success tabular-nums">
            AED 520,540
          </p>
        </article>
        <article className="h-full rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col justify-between gap-2">
          <span className="font-label text-[12px] font-semibold text-on-surface-variant">
            Pending / Refunds
          </span>
          <p className="font-headline text-[28px] leading-[36px] font-bold text-warning tabular-nums">
            AED 18.2K · 4
          </p>
        </article>
      </section>

      <section
        aria-label="Payment visibility control"
        className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-[18px] font-bold text-on-surface">
              Commission &amp; Payment Visibility Control
            </h2>
            <p className="font-body text-[12px] text-on-surface-variant">
              Control whether commission deductions and saved payment details
              are visible per role. Synced with Central DB.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-full font-label text-[11px] font-semibold border bg-surface-container text-on-surface border-outline-variant">
              Customer Commission: Always Hidden ✓
            </span>
            <span className="px-3 py-1.5 rounded-full font-label text-[11px] font-semibold border bg-surface-container text-on-surface border-outline-variant">
              Partner Commission: Always Hidden ✓
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {VISIBILITY_ROLES.map((role) => (
            <label
              key={role}
              className="rounded-md bg-surface p-2.5 border border-outline-variant flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="font-label text-[11px] font-semibold text-on-surface">
                {role}
              </span>
              <input
                type="checkbox"
                checked={!!roleVisibility[role]}
                onChange={(e) =>
                  setRoleVisibility((prev) => ({
                    ...prev,
                    [role]: e.target.checked,
                  }))
                }
                className="rounded border-outline-variant text-primary focus:ring-primary"
              />
            </label>
          ))}
        </div>
      </section>

      <div
        role="tablist"
        aria-label="Financial management sections"
        className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'transactions'}
          onClick={() => setActiveTab('transactions')}
          className={`px-4 py-2 rounded-md font-label text-[12px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'transactions'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
          }`}
        >
          Transactions &amp; Payouts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'rules'}
          onClick={() => setActiveTab('rules')}
          className={`px-4 py-2 rounded-md font-label text-[12px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'rules'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
          }`}
        >
          Auto-Commission &amp; Gateways
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'managers'}
          onClick={() => setActiveTab('managers')}
          className={`px-4 py-2 rounded-md font-label text-[12px] font-semibold transition-colors cursor-pointer ${
            activeTab === 'managers'
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
          }`}
        >
          Manager Permissions
        </button>
      </div>

      {activeTab === 'transactions' && (
        <section className="flex flex-col gap-4">
          <div className="w-full overflow-x-auto rounded-lg bg-surface-container-low border border-outline-variant">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container border-b border-outline-variant">
                <tr>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Transaction
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Module &amp; Method
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Customer Paid
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Commission
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Partner Payout
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant">
                    Status
                  </th>
                  <th className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface-variant text-right">
                    Control
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-surface">
                    <td className="px-3 py-3 font-mono text-[13px] text-on-surface tabular-nums">
                      {tx.id}
                    </td>
                    <td className="px-3 py-3 font-body text-[12px] text-on-surface-variant">
                      {tx.moduleAndMethod}
                    </td>
                    <td className="px-3 py-3 font-label text-[12px] font-semibold text-on-surface tabular-nums whitespace-nowrap">
                      {tx.currency} {tx.customerPaid.toFixed(2)}
                    </td>
                    <td className="px-3 py-3 font-mono text-[13px] text-accent tabular-nums whitespace-nowrap">
                      {tx.currency} {tx.commissionAmount.toFixed(2)} (
                      {tx.commissionLabel})
                    </td>
                    <td
                      className={`px-3 py-3 font-label text-[12px] font-semibold tabular-nums whitespace-nowrap ${
                        tx.status === 'Payout Pending'
                          ? 'text-primary'
                          : tx.status === 'Refund Processing'
                            ? 'text-on-surface'
                            : 'text-success'
                      }`}
                    >
                      {tx.currency} {tx.partnerPayout.toFixed(2)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold whitespace-nowrap ${
                          tx.status === 'Payout Successful'
                            ? 'bg-success-container text-on-success-container'
                            : tx.status === 'Payout Pending'
                              ? 'bg-warning-container text-on-warning-container'
                              : tx.status === 'Refund Processing'
                                ? 'bg-error-container text-on-error-container'
                                : 'bg-primary-container text-on-primary-container'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {tx.status === 'Payout Pending' ? (
                        <button
                          type="button"
                          onClick={() => onReleaseTransaction(tx.id)}
                          className="rounded-md bg-primary text-on-primary px-2.5 py-1 font-label text-[11px] font-semibold hover:bg-on-primary-container cursor-pointer"
                        >
                          Release
                        </button>
                      ) : (
                        <span
                          className={`font-label text-[11px] font-semibold ${
                            tx.status === 'Refund Processing'
                              ? 'text-error'
                              : 'text-outline'
                          }`}
                        >
                          {tx.controlLabel ?? 'Released'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <AdminPaymentProofsPanel title="Home Service & All Services Customer Payment Photos" />
        </section>
      )}

      {activeTab === 'rules' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <article className="rounded-lg bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-[18px] font-bold text-on-surface">
                Flexible Commission Rules
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-[11px] font-semibold">
                Main Admin Only
              </span>
            </div>
            <p className="font-body text-[12px] text-on-surface-variant">
              Set Percentage (%) or Fixed Amount commissions by Country, City,
              Area, Category, or Individual Partner. Completed transactions
              retain their original commission records.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                aria-label="Commission Scope"
                value={commissionScope}
                onChange={(e) => setCommissionScope(e.target.value)}
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-label text-[11px] font-semibold text-on-surface"
              >
                <option>Scope: Country-Wise (UAE)</option>
                <option>Scope: City-Wise (Sharjah)</option>
                <option>Scope: Area-Wise (Al Majaz)</option>
                <option>Scope: Service Category</option>
                <option>Scope: Individual Partner</option>
              </select>
              <select
                aria-label="Commission Type"
                value={commissionType}
                onChange={(e) => setCommissionType(e.target.value)}
                className="rounded-md bg-surface border border-outline-variant px-3 py-2 font-label text-[11px] font-semibold text-on-surface"
              >
                <option>Type: Percentage (%)</option>
                <option>Type: Fixed Amount</option>
              </select>
            </div>

            <div className="divide-y divide-outline-variant rounded-md bg-surface border border-outline-variant px-3">
              {COMMISSION_MODULES.map((m) => (
                <div
                  key={m.label}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <span className="font-label text-[12px] font-semibold text-on-surface">
                    {m.label}
                  </span>
                  <span
                    className={`font-mono text-[13px] tabular-nums ${
                      m.isFixed ? 'text-accent' : 'text-primary'
                    }`}
                  >
                    {m.rate}
                  </span>
                </div>
              ))}
            </div>

            <div className="rounded-md bg-surface p-4 border border-outline-variant flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                    Test Customer Payment (AED)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={samplePaymentAed}
                    onChange={(e) => setSamplePaymentAed(e.target.value)}
                    className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-1.5 font-mono text-[13px] tabular-nums"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold text-on-surface-variant">
                    {commissionType === 'Type: Fixed Amount'
                      ? 'Fixed Fee (AED)'
                      : 'Rate (%)'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={sampleRatePercent}
                    onChange={(e) => setSampleRatePercent(e.target.value)}
                    className="rounded-md bg-surface-container-low border border-outline-variant px-2.5 py-1.5 font-mono text-[13px] tabular-nums"
                  />
                </label>
              </div>
              <div className="flex justify-between font-body text-[14px]">
                <span>Customer Payment</span>
                <span className="font-label font-semibold tabular-nums">
                  AED {paymentNumeric.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between font-body text-[14px] text-accent">
                <span>
                  Company Commission (
                  {commissionType === 'Type: Fixed Amount'
                    ? `AED ${rateNumeric.toFixed(2)}`
                    : `${rateNumeric}%`}
                  )
                </span>
                <span className="font-label font-semibold tabular-nums">
                  - AED {calculatedCommission.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between font-title text-[16px] font-semibold text-success pt-2 border-t border-outline-variant">
                <span>Partner Earnings</span>
                <span className="tabular-nums">
                  AED {calculatedPartnerEarnings.toFixed(2)}
                </span>
              </div>
            </div>
          </article>

          <article className="rounded-lg bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-3">
            <h2 className="font-headline text-[18px] font-bold text-on-surface">
              Connected Payment Gateways
            </h2>
            {Object.entries(gatewayStates).map(([gateway, enabled]) => (
              <div
                key={gateway}
                className="flex items-center justify-between p-3 rounded-md bg-surface border border-outline-variant"
              >
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  {gateway}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setGatewayStates((prev) => ({
                      ...prev,
                      [gateway]: !prev[gateway],
                    }))
                  }
                  className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold cursor-pointer ${
                    enabled
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {enabled ? 'Active' : 'Paused'}
                </button>
              </div>
            ))}
          </article>
        </section>
      )}

      {activeTab === 'managers' && (
        <section className="flex flex-col gap-4">
          <div className="rounded-lg bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-headline text-[18px] font-bold text-on-surface">
                  Admin Manager Permissions
                </h2>
                <p className="font-body text-[12px] text-on-surface-variant">
                  Main Admin controls assigned countries, cities, KM limits,
                  partner assignments, and commission edit access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddManager((v) => !v)}
                className="rounded-md bg-primary text-on-primary px-3.5 py-2 font-label text-[12px] font-semibold cursor-pointer"
              >
                {showAddManager ? 'Cancel' : '+ Add Manager'}
              </button>
            </div>

            {showAddManager && (
              <form
                onSubmit={handleCreateManager}
                className="rounded-md bg-surface border border-outline-variant p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
              >
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold text-on-surface">
                    Manager Name *
                  </span>
                  <input
                    type="text"
                    required
                    value={mgrName}
                    onChange={(e) => setMgrName(e.target.value)}
                    placeholder="e.g. Sara Al-Qasimi"
                    className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-1.5 font-body text-[13px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold text-on-surface">
                    Title / Role
                  </span>
                  <input
                    type="text"
                    value={mgrRole}
                    onChange={(e) => setMgrRole(e.target.value)}
                    className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-1.5 font-body text-[13px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-semibold text-on-surface">
                    Assigned Regions
                  </span>
                  <input
                    type="text"
                    value={mgrRegions}
                    onChange={(e) => setMgrRegions(e.target.value)}
                    className="rounded-md bg-surface-container-low border border-outline-variant px-3 py-1.5 font-body text-[13px]"
                  />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 font-label text-[11px] font-semibold text-on-surface cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mgrCommissionAccess}
                      onChange={(e) => setMgrCommissionAccess(e.target.checked)}
                      className="rounded border-outline-variant text-primary"
                    />
                    <span>Commission Edit</span>
                  </label>
                  <button
                    type="submit"
                    className="rounded-md bg-primary text-on-primary px-3 py-1.5 font-label text-[12px] font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-outline-variant">
              {managers.map((mgr) => (
                <div
                  key={mgr.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-label text-[12px] font-semibold text-on-surface">
                      {mgr.name} · {mgr.role}
                    </p>
                    <p className="font-body text-[12px] text-on-surface-variant">
                      {mgr.permissionsSummary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleManagerCommissionAccess(mgr.id)}
                    className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-semibold cursor-pointer ${
                      mgr.commissionAccess
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-primary-container text-on-primary-container'
                    }`}
                  >
                    {mgr.commissionAccess
                      ? 'Commission Access'
                      : 'Area & KM Only'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
