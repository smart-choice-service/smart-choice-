import { useMemo, useState } from 'react';
import {
  formatAmountForCountry,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import {
  deletePaymentProof,
  PaymentProofRecord,
  PaymentProofStatus,
  updatePaymentProofStatus,
  usePaymentProofs,
} from '../../utils/paymentProofStore';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { AdminPaginationBar } from './AdminPaginationBar';

interface AdminPaymentProofsPanelProps {
  onNotify?: (msg: string) => void;
  title?: string;
}

export function AdminPaymentProofsPanel({
  onNotify,
  title = 'Customer Payment Screenshots & Photos (Company Proof Inbox)',
}: AdminPaymentProofsPanelProps) {
  const proofs = usePaymentProofs();

  const [statusFilter, setStatusFilter] = useState<'ALL' | PaymentProofStatus>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [lightboxProof, setLightboxProof] = useState<PaymentProofRecord | null>(null);
  const [proofPage, setProofPage] = useState(1);
  const PROOFS_PAGE_SIZE = 20;

  const uniqueServices = useMemo(() => {
    const set = new Set<string>();
    proofs.forEach((p) => {
      if (p.serviceLabel) set.add(p.serviceLabel);
    });
    return Array.from(set);
  }, [proofs]);

  const filteredProofs = useMemo(() => {
    return proofs.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (serviceFilter !== 'ALL' && p.serviceLabel !== serviceFilter) return false;
      return true;
    });
  }, [proofs, statusFilter, serviceFilter]);

  const pendingCount = proofs.filter((p) => p.status === 'Pending Review').length;
  const verifiedCount = proofs.filter((p) => p.status === 'Verified').length;

  const handleSetStatus = (proof: PaymentProofRecord, nextStatus: PaymentProofStatus) => {
    updatePaymentProofStatus(proof.id, nextStatus);
    onNotify?.(`Payment Proof #${proof.id} (${proof.customerName}) marked ${nextStatus}.`);
    if (lightboxProof?.id === proof.id) {
      setLightboxProof({ ...proof, status: nextStatus });
    }
  };

  return (
    <section className="rounded-xl bg-white border-2 border-amber-400 shadow-sm p-4 space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 border-b border-slate-200 pb-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[20px]">receipt_long</span>
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 flex flex-wrap items-center gap-2">
              <span>{title}</span>
              {pendingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-black">
                  {pendingCount} New / Pending
                </span>
              )}
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">
              Customers jo Camera ya Gallery se payment screenshot / receipt photo send karte hain woh yahan Company ko live show hoti hai.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
            Total: {proofs.length}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
            Verified: {verifiedCount}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'Pending Review', 'Verified', 'Rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                statusFilter === st
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {uniqueServices.length > 0 && (
          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-900"
          >
            <option value="ALL">All Services</option>
            {uniqueServices.map((svc) => (
              <option key={svc} value={svc}>
                {svc}
              </option>
            ))}
          </select>
        )}
      </div>

      {filteredProofs.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center space-y-1.5">
          <span className="material-symbols-outlined text-3xl text-slate-400">photo_library</span>
          <div className="text-xs font-extrabold text-slate-800">
            No customer payment screenshots uploaded yet
          </div>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            Whenever any customer sends payment via Company Bank, Mobile Pay, or Global Bank and uploads a photo from Camera or Gallery, it appears here immediately.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredProofs
            .slice(
              (Math.min(proofPage, Math.max(1, Math.ceil(filteredProofs.length / PROOFS_PAGE_SIZE))) - 1) *
                PROOFS_PAGE_SIZE,
              Math.min(proofPage, Math.max(1, Math.ceil(filteredProofs.length / PROOFS_PAGE_SIZE))) *
                PROOFS_PAGE_SIZE
            )
            .map((proof) => {
              const pMeta = resolveCountryMeta({
                countryCode: proof.countryCode,
                currency: proof.currencyCode,
              });
              return (
            <div
              key={proof.id}
              className={`rounded-xl border p-3 flex flex-col gap-2.5 ${
                proof.status === 'Verified'
                  ? 'bg-emerald-50/40 border-emerald-300'
                  : proof.status === 'Rejected'
                    ? 'bg-rose-50/40 border-rose-300'
                    : 'bg-amber-50/40 border-amber-300'
              }`}
            >
              <button
                type="button"
                onClick={() => setLightboxProof(proof)}
                className="relative group w-full h-44 rounded-lg overflow-hidden border border-slate-300 bg-slate-100 cursor-pointer"
                title="Click to zoom full photo"
              >
                <img
                  src={proof.photoDataUrl}
                  alt={`Payment proof ${proof.id}`}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-white text-[10px] font-bold">
                  {proof.captureSource === 'camera' ? '📷 Camera' : '🖼️ Gallery'}
                </span>
                <span
                  className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-black ${
                    proof.status === 'Verified'
                      ? 'bg-emerald-600 text-white'
                      : proof.status === 'Rejected'
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-500 text-white'
                  }`}
                >
                  {proof.status}
                </span>
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-white/90 text-slate-900 text-[10px] font-extrabold shadow">
                  Tap to Zoom
                </span>
              </button>

              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-slate-950 truncate">{proof.customerName}</strong>
                  <span className="font-mono font-black text-emerald-700 shrink-0">
                    {proof.amount > 0
                      ? formatAmountForCountry(proof.amount, pMeta.currency)
                      : pMeta.currency}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                  <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-900">
                    {proof.serviceLabel}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900">
                    {proof.paymentMethod}
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                    <CountryFlagBadge code={pMeta.code} flag={pMeta.flag} name={pMeta.name} size={14} />
                    <span>
                      {pMeta.code} ({pMeta.dialCode}) · {pMeta.currency}
                    </span>
                  </span>
                </div>
                {proof.referenceNote && (
                  <div className="text-[11px] text-slate-700 font-mono truncate">
                    Ref: {proof.referenceNote}
                  </div>
                )}
                <div className="text-[10px] text-slate-500 flex items-center justify-between">
                  <span>#{proof.id}</span>
                  <span>{proof.createdAt}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/80">
                <button
                  type="button"
                  onClick={() => handleSetStatus(proof, 'Verified')}
                  className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
                >
                  Verify ✓
                </button>
                <button
                  type="button"
                  onClick={() => handleSetStatus(proof, 'Rejected')}
                  className="flex-1 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold cursor-pointer"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deletePaymentProof(proof.id);
                    onNotify?.(`Deleted payment proof #${proof.id}.`);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer"
                  title="Delete photo"
                >
                  <span className="material-symbols-outlined text-[14px] align-middle">delete</span>
                </button>
              </div>
            </div>
              );
            })}
        </div>
      )}
      <AdminPaginationBar
        page={Math.min(proofPage, Math.max(1, Math.ceil(filteredProofs.length / PROOFS_PAGE_SIZE)))}
        totalItems={filteredProofs.length}
        pageSize={PROOFS_PAGE_SIZE}
        itemLabel="proofs"
        onPageChange={setProofPage}
      />

      {/* Full-Size Lightbox Modal */}
      {lightboxProof && (() => {
        const lbMeta = resolveCountryMeta({
          countryCode: lightboxProof.countryCode,
          currency: lightboxProof.currencyCode,
        });
        return (
        <div
          className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxProof(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-950 truncate flex items-center gap-1.5">
                  <CountryFlagBadge code={lbMeta.code} flag={lbMeta.flag} name={lbMeta.name} size={14} />
                  <span>
                    {lightboxProof.customerName} · {lightboxProof.serviceLabel}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">
                  #{lightboxProof.id} · {lbMeta.code} ({lbMeta.currency}) · {lightboxProof.paymentMethod} ·{' '}
                  {lightboxProof.amount > 0
                    ? formatAmountForCountry(lightboxProof.amount, lbMeta.currency)
                    : lbMeta.currency}{' '}
                  · {lightboxProof.createdAt}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxProof(null)}
                className="px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Close ✕
              </button>
            </div>
            <div className="bg-slate-950 p-3 flex items-center justify-center max-h-[70vh] overflow-auto">
              <img
                src={lightboxProof.photoDataUrl}
                alt={`Full receipt ${lightboxProof.id}`}
                loading="lazy"
                decoding="async"
                className="max-w-full max-h-[65vh] object-contain rounded-lg"
              />
            </div>
            <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-700">
                {lightboxProof.referenceNote ? `Ref: ${lightboxProof.referenceNote}` : 'Payment Receipt Photo'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSetStatus(lightboxProof, 'Verified')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Verify Payment ✓
                </button>
                <button
                  type="button"
                  onClick={() => handleSetStatus(lightboxProof, 'Rejected')}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Reject
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </section>
  );
}
