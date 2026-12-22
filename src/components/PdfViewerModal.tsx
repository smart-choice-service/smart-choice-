import React, { useEffect, useState } from 'react';
import type { OrderRecord, UserRole } from '../types';
import { COMPANY_LOGO_URL, COMPANY_NAME } from '../utils/companyBranding';
import { formatDuration, formatMoney } from '../utils/i18nAndCurrency';
import { generateOrderInvoicePdf, type GeneratedPdfResult } from '../utils/pdfGenerator';

interface PdfViewerModalProps {
  open: boolean;
  onClose: () => void;
  order: OrderRecord;
  viewerRole: UserRole;
  countryCode: string;
  onToast: (title: string, body: string, variant?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  open,
  onClose,
  order,
  viewerRole,
  countryCode,
  onToast,
}) => {
  const [pdfData, setPdfData] = useState<GeneratedPdfResult | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    let createdUrl = '';
    generateOrderInvoicePdf(order, viewerRole, countryCode).then((res) => {
      if (!active) {
        URL.revokeObjectURL(res.blobUrl);
        return;
      }
      createdUrl = res.blobUrl;
      setPdfData(res);
    });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [open, order, viewerRole, countryCode]);

  if (!open) return null;

  const handlePrint = () => {
    window.print();
    onToast('Print Dialog Opened', `Preparing ${pdfData?.fileName || order.invoiceNo} for print.`, 'info');
  };

  const handleShare = async () => {
    const summaryText = `${COMPANY_NAME} — SMART DRIVE Tax Invoice ${order.invoiceNo} | Order #${order.id} | ${order.pickup} -> ${order.dropoff} | Total: ${formatMoney(order.totalAmount, countryCode)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${COMPANY_NAME} Invoice ${order.invoiceNo}`,
          text: summaryText,
        });
        onToast('Invoice Shared', `${order.invoiceNo} shared cleanly.`, 'success');
        return;
      }
    } catch {
      // user cancelled or unsupported
    }
    navigator.clipboard?.writeText(summaryText).catch(() => {});
    onToast('Invoice Details Copied', 'Invoice summary copied to clipboard for sharing.', 'success');
  };

  return (
    <div className="fixed inset-0 z-50 bg-navy/85 backdrop-blur-sm p-3 flex items-center justify-center">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border-2 border-navy text-navy flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Top Toolbar */}
        <div className="no-print bg-navy text-white px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={COMPANY_LOGO_URL}
              alt={COMPANY_NAME}
              className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="font-headline font-bold text-sm truncate">
                {pdfData?.fileName || `${order.invoiceNo}.pdf`}
              </h3>
              <span className="text-[10px] text-emerald-300 font-mono">
                {COMPANY_NAME} • Verified Invoice
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-xs flex items-center justify-center cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* High-DPI In-App Invoice Document Preview (guarantees visible preview in all iframes) */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-100 space-y-3">
          <div
            id="sc-printable-invoice-sheet"
            className="bg-white rounded-xl border border-slate-300 shadow-md overflow-hidden"
          >
            <div className="bg-navy text-white p-3.5 border-b-2 border-orange flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={COMPANY_LOGO_URL}
                  alt={COMPANY_NAME}
                  className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-headline font-bold text-sm truncate">{COMPANY_NAME}</div>
                  <div className="text-[10px] text-orange uppercase font-semibold truncate">
                    SMART DRIVE • {viewerRole === 'admin' ? 'Official Tax Invoice' : 'Verified Receipt'}
                  </div>
                </div>
              </div>
              <div className="text-right text-[10px] font-mono shrink-0">
                <div className="font-bold text-white">{order.invoiceNo}</div>
                <div className="text-slate-300">Order #{order.id}</div>
              </div>
            </div>

            <div className="p-3.5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10px]">Date &amp; Window</span>
                  <strong className="text-navy">{order.startTime} – {order.endTime}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Distance &amp; Duration</span>
                  <strong className="text-navy font-mono">
                    {order.distanceKm} KM • {formatDuration(order.durationMins)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Driver &amp; Vehicle</span>
                  <strong className="text-navy">{order.driverName} • {order.vehicleLabel}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Plate Number</span>
                  <strong className="text-navy font-mono">{order.plateNumber}</strong>
                </div>
              </div>

              <div className="space-y-1 text-[11px] border-b border-slate-200 pb-2.5">
                <div>
                  <span className="text-slate-400 font-bold">Pickup: </span>
                  <span className="text-navy font-semibold">{order.pickup}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-bold">Dropoff: </span>
                  <span className="text-navy font-semibold">{order.dropoff}</span>
                </div>
              </div>

              {/* Strictly Role-Scoped Breakdown */}
              {viewerRole === 'customer' && (
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Base Fare</span>
                    <span className="font-mono font-semibold">{formatMoney(order.baseFare, countryCode)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Distance Charge ({order.distanceKm} KM)</span>
                    <span className="font-mono font-semibold">{formatMoney(order.distanceCharge, countryCode)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-headline font-bold text-sm text-navy">
                    <span>Total Paid ({order.paymentMethod.toUpperCase()})</span>
                    <span className="font-mono text-orange">{formatMoney(order.totalAmount, countryCode)}</span>
                  </div>
                </div>
              )}

              {viewerRole === 'driver' && (
                order.status === 'completed' ? (
                  <div className="space-y-1.5 text-xs bg-emerald-50 p-2.5 rounded-lg border border-emerald-200 tabular-nums">
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>Total Received</span>
                      <span className="font-mono">+ {formatMoney(order.totalAmount, countryCode)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-rose-600">
                      <span>Company Commission</span>
                      <span className="font-mono">- {formatMoney(order.adminCommission, countryCode)}</span>
                    </div>
                    <div className="flex justify-between font-headline font-bold text-sm text-emerald-900 border-t border-emerald-200 pt-1.5">
                      <span>Your Net Earning</span>
                      <span className="font-mono">{formatMoney(order.driverNet, countryCode)}</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 text-xs bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                    <div className="flex justify-between font-headline font-bold text-sm text-emerald-900">
                      <span>Collect from Customer</span>
                      <span className="font-mono">
                        {formatMoney(order.totalAmount, countryCode)}
                      </span>
                    </div>
                  </div>
                )
              )}

              {viewerRole === 'admin' && (
                <div className="space-y-1.5 text-xs bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                  <div className="flex justify-between">
                    <span>Customer Paid:</span>
                    <strong className="font-mono">{formatMoney(order.totalAmount, countryCode)}</strong>
                  </div>
                  <div className="flex justify-between text-amber-800">
                    <span>Admin Commission ({order.adminCommissionPct}%):</span>
                    <strong className="font-mono">{formatMoney(order.adminCommission, countryCode)}</strong>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Driver Payout:</span>
                    <strong className="font-mono">{formatMoney(order.driverNet, countryCode)}</strong>
                  </div>
                </div>
              )}

              {order.customerSignature && (
                <div className="pt-2 border-t border-slate-100">
                  <span className="text-[10px] text-slate-400 font-bold block mb-1">Customer Digital Signature:</span>
                  <img
                    src={order.customerSignature}
                    alt="Customer Signature"
                    className="h-12 border border-slate-200 rounded bg-white px-2"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Footer */}
        <div className="no-print p-3 bg-white border-t border-slate-200 grid grid-cols-2 gap-2 text-xs">
          <a
            href={pdfData?.blobUrl || '#'}
            download={pdfData?.fileName || `${order.invoiceNo}.pdf`}
            onClick={() =>
              onToast('PDF Saved to Device', `${pdfData?.fileName || order.invoiceNo} downloaded.`, 'success')
            }
            className="py-2.5 px-3 rounded-xl bg-navy hover:bg-navy-dark text-white font-headline font-bold flex items-center justify-center gap-1.5 shadow"
          >
            <span className="material-symbols-outlined text-sm text-orange">download</span>
            <span>Download PDF</span>
          </a>

          <a
            href={pdfData?.blobUrl || '#'}
            target="_blank"
            rel="noreferrer"
            className="py-2.5 px-3 rounded-xl bg-orange hover:bg-orange-dark text-white font-headline font-bold flex items-center justify-center gap-1.5 shadow"
          >
            <span className="material-symbols-outlined text-sm">open_in_new</span>
            <span>Open File</span>
          </a>

          <button
            type="button"
            onClick={handlePrint}
            className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-navy font-headline font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">print</span>
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">share</span>
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
};
