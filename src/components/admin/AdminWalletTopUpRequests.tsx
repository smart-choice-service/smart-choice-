import { useEffect, useState } from 'react';
import {
  adminApproveWalletTopUp,
  adminRejectWalletTopUp,
  getAllWalletTopUpTxsForAdmin,
  WALLET_TOPUP_TXS_UPDATED_EVENT,
  type WalletTopUpTx,
} from '../../utils/customerWalletLedger';

interface AdminWalletTopUpRequestsProps {
  adminName?: string;
  onNotify: (message: string) => void;
  onOpenCompanyAccounts?: () => void;
}

type StatusFilter = 'Pending' | 'Approved' | 'Rejected' | 'All';

export function AdminWalletTopUpRequests({
  adminName = 'Admin',
  onNotify,
  onOpenCompanyAccounts,
}: AdminWalletTopUpRequestsProps) {
  const [requests, setRequests] = useState<WalletTopUpTx[]>(() => getAllWalletTopUpTxsForAdmin());
  const [filter, setFilter] = useState<StatusFilter>('Pending');
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setRequests(getAllWalletTopUpTxsForAdmin());
    sync();
    window.addEventListener(WALLET_TOPUP_TXS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(WALLET_TOPUP_TXS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const counts = {
    Pending: requests.filter((r) => r.status === 'Pending').length,
    Approved: requests.filter((r) => r.status === 'Approved' || r.status === 'Success').length,
    Rejected: requests.filter((r) => r.status === 'Rejected' || r.status === 'Failed').length,
    All: requests.length,
  };

  const filtered = requests.filter((r) => {
    if (filter === 'All') return true;
    if (filter === 'Approved') return r.status === 'Approved' || r.status === 'Success';
    if (filter === 'Rejected') return r.status === 'Rejected' || r.status === 'Failed';
    return r.status === 'Pending';
  });

  const handleApprove = (tx: WalletTopUpTx) => {
    const res = adminApproveWalletTopUp({
      ownerRole: tx.ownerRole,
      txId: tx.id,
      adminName,
    });
    if (res.ok) {
      setRequests(getAllWalletTopUpTxsForAdmin());
      onNotify(
        `Payment Approved: ${tx.currency} ${tx.amount.toFixed(2)} added to ${
          tx.ownerRole === 'partner' ? 'Partner' : 'Customer'
        } Wallet.`
      );
    } else if (res.error) {
      onNotify(res.error);
    }
  };

  const handleReject = (tx: WalletTopUpTx) => {
    const res = adminRejectWalletTopUp({
      ownerRole: tx.ownerRole,
      txId: tx.id,
      adminName,
      reason: 'Payment Rejected',
    });
    if (res.ok) {
      setRequests(getAllWalletTopUpTxsForAdmin());
      onNotify(`Payment Rejected for #${tx.id.slice(-6)}. Balance unchanged.`);
    } else if (res.error) {
      onNotify(res.error);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-900 text-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold font-['Space_Grotesk',sans-serif]">
            Wallet Top-up Requests
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Verify Company Bank / Card / Mobile payment proofs before crediting Customer or Partner wallets.
          </p>
        </div>
        {onOpenCompanyAccounts && (
          <button
            type="button"
            onClick={onOpenCompanyAccounts}
            className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5 shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]">account_balance</span>
            <span>Manage Company Bank Accounts</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(
          [
            { id: 'Pending', bg: 'bg-amber-500 text-white', off: 'bg-amber-50 text-amber-900 border-amber-200' },
            { id: 'Approved', bg: 'bg-emerald-600 text-white', off: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
            { id: 'Rejected', bg: 'bg-rose-600 text-white', off: 'bg-rose-50 text-rose-900 border-rose-200' },
            { id: 'All', bg: 'bg-slate-900 text-white', off: 'bg-slate-100 text-slate-800 border-slate-200' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold cursor-pointer transition-colors ${
                active ? `${tab.bg} border-transparent shadow-sm` : tab.off
              }`}
            >
              {tab.id} ({counts[tab.id]})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">
          No {filter === 'All' ? '' : filter.toLowerCase()} wallet top-up requests found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((tx) => (
            <div
              key={`${tx.ownerRole}-${tx.id}`}
              className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                        tx.ownerRole === 'partner'
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {tx.ownerRole === 'partner' ? 'Partner Wallet' : 'Customer Wallet'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        tx.status === 'Approved' || tx.status === 'Success'
                          ? 'bg-emerald-100 text-emerald-800'
                          : tx.status === 'Rejected' || tx.status === 'Failed'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {tx.status}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">#{tx.id}</span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {tx.customerName || (tx.ownerRole === 'partner' ? 'Partner' : 'Customer')}
                    {tx.customerPhone ? ` · ${tx.customerPhone}` : ''}
                  </div>
                  <div className="text-xs text-slate-600">
                    <strong>{tx.bankName || tx.method}</strong>
                    {tx.method !== tx.bankName ? ` (${tx.method})` : ''} · {tx.date}
                    {tx.serviceTitle ? ` · ${tx.serviceTitle}` : ''}
                  </div>
                  {tx.paymentRef && (
                    <div className="text-xs font-mono font-bold text-slate-800 bg-slate-100 inline-block px-2 py-0.5 rounded">
                      Ref: {tx.paymentRef}
                    </div>
                  )}
                  <div className="text-[11px] font-semibold text-slate-500">{tx.statusDetail}</div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                    {tx.currency} {tx.amount.toFixed(2)}
                  </div>
                  {tx.reviewedBy && (
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      Reviewed by {tx.reviewedBy}
                    </div>
                  )}
                </div>
              </div>

              {tx.proofImageUrl && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <img
                    src={tx.proofImageUrl}
                    alt="Payment proof"
                    onClick={() => setPreviewProofUrl(tx.proofImageUrl || null)}
                    className="w-16 h-16 rounded-lg object-cover border border-slate-300 cursor-pointer shrink-0"
                  />
                  <div className="text-xs min-w-0">
                    <div className="font-bold text-slate-800">Uploaded Payment Proof</div>
                    <button
                      type="button"
                      onClick={() => setPreviewProofUrl(tx.proofImageUrl || null)}
                      className="text-indigo-700 font-bold underline cursor-pointer text-[11px]"
                    >
                      View Full Screenshot
                    </button>
                  </div>
                </div>
              )}

              {tx.status === 'Pending' && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleApprove(tx)}
                    className="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]">check_circle</span>
                    <span>Approve &amp; Add Balance</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(tx)}
                    className="min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]">cancel</span>
                    <span>Reject</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {previewProofUrl && (
        <div
          className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewProofUrl(null)}
        >
          <div
            className="max-w-lg w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 bg-slate-900 text-white flex items-center justify-between">
              <span className="text-xs font-bold">Payment Proof Screenshot</span>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="text-xs font-bold cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <img
              src={previewProofUrl}
              alt="Payment proof full preview"
              className="w-full max-h-[75dvh] object-contain bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
}
