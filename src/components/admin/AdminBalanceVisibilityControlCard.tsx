import React from 'react';
import {
  setBalanceVisibilityControl,
  useBalanceVisibilityControl,
} from '../../utils/adminPanelStore';

interface AdminBalanceVisibilityControlCardProps {
  onNotify?: (msg: string) => void;
  compact?: boolean;
}

export const AdminBalanceVisibilityControlCard: React.FC<AdminBalanceVisibilityControlCardProps> = ({
  onNotify,
  compact = false,
}) => {
  const vis = useBalanceVisibilityControl();
  const bothVisible = vis.showPartnerBalance && vis.showCustomerBalance;
  const bothHidden = !vis.showPartnerBalance && !vis.showCustomerBalance;

  const handleToggleAll = (nextVisible: boolean) => {
    setBalanceVisibilityControl({
      showPartnerBalance: nextVisible,
      showCustomerBalance: nextVisible,
    });
    onNotify?.(
      nextVisible
        ? 'Balance Visibility Control: Partner & Customer Balance set to SHOW.'
        : 'Balance Visibility Control: Partner & Customer Balance set to HIDE.'
    );
  };

  const handleTogglePartner = () => {
    const next = !vis.showPartnerBalance;
    setBalanceVisibilityControl({ showPartnerBalance: next });
    onNotify?.(`Partner Balance visibility set to ${next ? 'SHOW' : 'HIDE'}.`);
  };

  const handleToggleCustomer = () => {
    const next = !vis.showCustomerBalance;
    setBalanceVisibilityControl({ showCustomerBalance: next });
    onNotify?.(`Customer Balance visibility set to ${next ? 'SHOW' : 'HIDE'}.`);
  };

  return (
    <section
      aria-label="Balance Visibility Control"
      className={`rounded-2xl bg-white border-2 border-indigo-300 shadow-sm ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black text-slate-950 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-indigo-600">
              visibility
            </span>
            <span>Balance Visibility Control</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Show / Hide Partner and Customer Balance in Partner &amp; Customer accounts (Phase 1 UI Only).
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleToggleAll(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
              bothVisible
                ? 'bg-emerald-600 border-emerald-700 text-white'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-emerald-50'
            }`}
          >
            Show All
          </button>
          <button
            type="button"
            onClick={() => handleToggleAll(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
              bothHidden
                ? 'bg-rose-600 border-rose-700 text-white'
                : 'bg-white border-slate-300 text-slate-800 hover:bg-rose-50'
            }`}
          >
            Hide All
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-slate-900">Partner Balance</div>
            <div className="text-[11px] font-semibold text-slate-600">
              {vis.showPartnerBalance
                ? 'Shown as "Your Balance: [Total]"'
                : 'Hidden in Partner account'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={vis.showPartnerBalance}
            onClick={handleTogglePartner}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
              vis.showPartnerBalance
                ? 'bg-emerald-600 border-emerald-700 text-white'
                : 'bg-rose-100 border-rose-300 text-rose-800'
            }`}
          >
            {vis.showPartnerBalance ? 'SHOW' : 'HIDE'}
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-slate-900">Customer Balance</div>
            <div className="text-[11px] font-semibold text-slate-600">
              {vis.showCustomerBalance
                ? 'Shown as "Your Balance: [Total]"'
                : 'Hidden in Customer account'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={vis.showCustomerBalance}
            onClick={handleToggleCustomer}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border cursor-pointer transition-colors ${
              vis.showCustomerBalance
                ? 'bg-emerald-600 border-emerald-700 text-white'
                : 'bg-rose-100 border-rose-300 text-rose-800'
            }`}
          >
            {vis.showCustomerBalance ? 'SHOW' : 'HIDE'}
          </button>
        </div>
      </div>
    </section>
  );
};
