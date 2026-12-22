import React, { useEffect, useState } from 'react';
import {
  COMPANY_LOGO_URL,
  COMPANY_NAME,
  getServiceBillMeta,
} from '../utils/companyBranding';
import { formatMoney } from '../utils/i18nAndCurrency';
import {
  generateServiceBillPdf,
  type GeneratedPdfResult,
  type ServiceBillData,
} from '../utils/pdfGenerator';

interface ServiceInvoiceModalProps {
  open: boolean;
  onClose: () => void;
  bill: ServiceBillData | null;
  onNotify?: (msg: string) => void;
}

export const ServiceInvoiceModal: React.FC<ServiceInvoiceModalProps> = ({
  open,
  onClose,
  bill,
  onNotify,
}) => {
  const [pdfData, setPdfData] = useState<GeneratedPdfResult | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  useEffect(() => {
    if (!open || !bill) {
      setPdfData(null);
      return;
    }
    let active = true;
    let createdUrl = '';
    setIsGenerating(true);
    void generateServiceBillPdf(bill)
      .then((res) => {
        if (!active) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        createdUrl = res.blobUrl;
        setPdfData(res);
      })
      .finally(() => {
        if (active) setIsGenerating(false);
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [open, bill]);

  if (!open || !bill) return null;

  const meta = getServiceBillMeta(bill.serviceId);
  const cc = (bill.countryCode || 'AE').toUpperCase();
  const invoiceNo =
    bill.invoiceNo ||
    `INV-${meta.prefix}-${String(bill.orderId).replace(/[^A-Za-z0-9-]/g, '').slice(-8)}`;
  const items =
    Array.isArray(bill.items) && bill.items.length > 0
      ? bill.items
      : [{ label: bill.summary || `${meta.label} Order`, qty: 1, total: bill.totalAmount }];

  const handlePrint = () => {
    window.print();
    onNotify?.(`Printing ${COMPANY_NAME} Invoice ${invoiceNo}...`);
  };

  const handleShare = async () => {
    const shareText = `${COMPANY_NAME} — ${bill.serviceName || meta.label} | Invoice ${invoiceNo} | Order #${bill.orderId} | Customer: ${bill.customerName} | Total: ${formatMoney(bill.totalAmount, cc)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${COMPANY_NAME} Invoice ${invoiceNo}`,
          text: shareText,
        });
        onNotify?.(`Invoice ${invoiceNo} shared.`);
        return;
      }
    } catch {
      // user cancelled or share unsupported
    }
    try {
      await navigator.clipboard?.writeText(shareText);
      onNotify?.(`Invoice ${invoiceNo} copied to clipboard.`);
    } catch {
      onNotify?.(`Invoice ${invoiceNo} ready.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm p-3 sm:p-4 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Controls */}
        <div className="no-print bg-[#0a122a] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={COMPANY_LOGO_URL}
              alt={COMPANY_NAME}
              className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold truncate font-['Space_Grotesk',sans-serif]">
                {COMPANY_NAME} — Bill / Invoice
              </h3>
              <p className="text-[10px] text-amber-300 truncate">
                {bill.serviceName || meta.label} · {invoiceNo}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close invoice"
          >
            ✕
          </button>
        </div>

        {/* Printable Invoice Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 bg-slate-100">
          <div
            id="sc-printable-invoice-sheet"
            className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden text-slate-900"
          >
            {/* Company Logo + Brand Name Header */}
            <div className="bg-[#0a122a] text-white p-4 border-b-4 border-[#ff6b00] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow">
                  <img
                    src={COMPANY_LOGO_URL}
                    alt={COMPANY_NAME}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate font-['Space_Grotesk',sans-serif]">
                    {COMPANY_NAME}
                  </div>
                  <div className="text-[11px] font-bold text-[#ff9f43] uppercase tracking-wider truncate">
                    {bill.serviceName || meta.label}
                  </div>
                  <div className="text-[9.5px] text-slate-300 truncate">
                    Official Bill &amp; Verified Tax Receipt
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 font-mono">
                <div className="text-[11px] font-extrabold text-white">{invoiceNo}</div>
                <div className="text-[10px] text-slate-300">Order #{bill.orderId}</div>
                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[9px] font-extrabold uppercase">
                  {bill.status || 'Confirmed'}
                </span>
              </div>
            </div>

            {/* Customer / Partner / Date Grid */}
            <div className="p-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <div>
                  <span className="block text-[10px] font-bold uppercase text-slate-400">
                    Customer
                  </span>
                  <strong className="text-slate-900 font-bold block truncate">
                    {bill.customerName || 'Customer'}
                  </strong>
                  {bill.customerPhone && (
                    <span className="text-[10.5px] font-mono text-slate-600 block">
                      {bill.customerPhone}
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">
                    Date &amp; Time
                  </span>
                  <strong className="text-slate-900 font-semibold block">
                    {bill.scheduledAt || bill.createdAt || new Date().toLocaleDateString('en-GB')}
                  </strong>
                  {typeof bill.distanceKm === 'number' && bill.distanceKm > 0 && (
                    <span className="text-[10.5px] font-mono font-bold text-indigo-700 block">
                      Distance: {bill.distanceKm.toFixed(1)} KM
                    </span>
                  )}
                </div>

                {(bill.partnerName || bill.riderName || bill.vehicleInfo) && (
                  <div className="col-span-2 pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {bill.partnerName && (
                      <span>
                        <span className="text-slate-400 font-bold">Partner: </span>
                        <strong className="text-slate-900">{bill.partnerName}</strong>
                      </span>
                    )}
                    {bill.riderName && (
                      <span>
                        <span className="text-slate-400 font-bold">Rider: </span>
                        <strong className="text-slate-900">{bill.riderName}</strong>
                      </span>
                    )}
                    {bill.vehicleInfo && (
                      <span className="font-mono text-slate-700">{bill.vehicleInfo}</span>
                    )}
                  </div>
                )}

                {bill.customerAddress && (
                  <div className="col-span-2 pt-2 border-t border-slate-200 text-[11px]">
                    <span className="text-slate-400 font-bold">Address / Route: </span>
                    <span className="text-slate-800 font-medium">{bill.customerAddress}</span>
                  </div>
                )}
              </div>

              {/* Itemized Bill Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-900 text-white px-3 py-2 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider">
                  <span>Service / Item</span>
                  <div className="flex items-center gap-6">
                    <span>Qty</span>
                    <span className="w-20 text-right">Amount</span>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <div
                      key={`${item.label}-${idx}`}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]"
                    >
                      <span className="font-medium text-slate-800 flex-1">{item.label}</span>
                      <div className="flex items-center gap-6 shrink-0 font-mono">
                        <span className="text-slate-500">{item.qty ?? 1}</span>
                        <span className="w-20 text-right font-bold text-slate-900">
                          {formatMoney(Number(item.total || 0), cc)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Totals Summary */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
                {typeof bill.subtotal === 'number' && (
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-mono font-semibold">
                      {formatMoney(bill.subtotal, cc)}
                    </span>
                  </div>
                )}
                {typeof bill.deliveryFee === 'number' && bill.deliveryFee > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery / Service Charge</span>
                    <span className="font-mono font-semibold">
                      {formatMoney(bill.deliveryFee, cc)}
                    </span>
                  </div>
                )}
                {typeof bill.vatAmount === 'number' && bill.vatAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>VAT / Tax</span>
                    <span className="font-mono font-semibold">
                      {formatMoney(bill.vatAmount, cc)}
                    </span>
                  </div>
                )}
                {typeof bill.discountAmount === 'number' && bill.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Promo Discount</span>
                    <span className="font-mono">-{formatMoney(bill.discountAmount, cc)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-300 font-extrabold text-sm text-slate-950">
                  <span>Total Amount ({(bill.paymentMethod || 'Paid').toUpperCase()})</span>
                  <span className="font-mono text-base text-[#ff6b00]">
                    {formatMoney(bill.totalAmount, cc)}
                  </span>
                </div>

                {bill.viewerRole === 'partner' && typeof bill.partnerEarningAmount === 'number' && (() => {
                  const isBillCompleted =
                    (bill.status || '').toLowerCase().includes('completed') ||
                    bill.payoutStatus === 'Paid to Bank' ||
                    bill.payoutStatus === 'In Partner Wallet' ||
                    bill.payoutStatus === 'Cash Udhaar Recorded';
                  const commAmt =
                    bill.adminCommissionAmount ??
                    Math.max(0, Math.round((bill.totalAmount - bill.partnerEarningAmount) * 100) / 100);
                  const netAmt = Math.max(0, Math.round((bill.totalAmount - commAmt) * 100) / 100);
                  if (!isBillCompleted) {
                    return (
                      <div className="flex items-center justify-between pt-1.5 border-t border-emerald-200 text-emerald-800 font-bold text-xs">
                        <span>Collect from Customer</span>
                        <span className="font-mono">{formatMoney(bill.totalAmount, cc)}</span>
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-1 pt-1.5 border-t border-emerald-200 text-xs tabular-nums">
                      <div className="flex items-center justify-between text-emerald-700 font-bold">
                        <span>Total Received</span>
                        <span className="font-mono">+ {formatMoney(bill.totalAmount, cc)}</span>
                      </div>
                      <div className="flex items-center justify-between text-rose-600 font-bold">
                        <span>Company Commission</span>
                        <span className="font-mono">- {formatMoney(commAmt, cc)}</span>
                      </div>
                      <div className="flex items-center justify-between text-emerald-900 font-extrabold">
                        <span>Your Net Earning</span>
                        <span className="font-mono">{formatMoney(netAmt, cc)}</span>
                      </div>
                    </div>
                  );
                })()}

                {bill.viewerRole === 'admin' && typeof bill.partnerEarningAmount === 'number' && (
                  <div className="pt-1.5 border-t border-amber-200 text-[11px] flex justify-between text-amber-900 font-bold">
                    <span>Partner: {formatMoney(bill.partnerEarningAmount, cc)}</span>
                    <span>
                      Admin Comm:{' '}
                      {formatMoney(
                        bill.adminCommissionAmount ??
                          Math.max(0, bill.totalAmount - bill.partnerEarningAmount),
                        cc
                      )}
                    </span>
                  </div>
                )}
              </div>

              {bill.payoutStatus && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-1">
                  <span className="font-semibold text-emerald-700">
                    Settlement: {bill.payoutStatus}
                  </span>
                </div>
              )}

              {/* Company Verified Footer */}
              <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <img
                    src={COMPANY_LOGO_URL}
                    alt={COMPANY_NAME}
                    className="w-5 h-5 rounded object-contain bg-slate-100 p-0.5"
                  />
                  <span className="font-bold text-slate-700">{COMPANY_NAME}</span>
                </div>
                <span>Verified Electronic Bill • Thank You</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="no-print p-3 bg-white border-t border-slate-200 grid grid-cols-3 gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="py-2.5 px-3 rounded-xl bg-[#0a122a] hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow"
          >
            <span className="material-symbols-outlined text-[16px] text-[#ff9f43]">print</span>
            <span>Print Bill</span>
          </button>

          <a
            href={pdfData?.blobUrl || '#'}
            download={pdfData?.fileName || `${invoiceNo}.pdf`}
            onClick={(e) => {
              if (!pdfData?.blobUrl) {
                e.preventDefault();
                return;
              }
              onNotify?.(`PDF ${pdfData.fileName} downloaded.`);
            }}
            className={`py-2.5 px-3 rounded-xl bg-[#ff6b00] hover:bg-[#e05d00] text-white font-bold flex items-center justify-center gap-1.5 shadow ${
              isGenerating || !pdfData?.blobUrl ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            <span>{isGenerating ? 'Preparing...' : 'Download PDF'}</span>
          </a>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow"
          >
            <span className="material-symbols-outlined text-[16px]">share</span>
            <span>Share</span>
          </button>
        </div>
      </div>
    </div>
  );
};
