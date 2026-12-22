import { jsPDF } from 'jspdf';
import type { OrderRecord, UserRole } from '../types';
import {
  COMPANY_NAME,
  COMPANY_TAGLINE,
  getServiceBillMeta,
  loadCompanyLogoDataUrl,
} from './companyBranding';
import { formatMoney } from './i18nAndCurrency';

export interface GeneratedPdfResult {
  blobUrl: string;
  fileName: string;
  dataUri: string;
}

export interface ServiceBillItem {
  label: string;
  qty?: number;
  unitPrice?: number;
  total: number;
}

export interface ServiceBillData {
  billId?: string;
  orderId: string;
  serviceId: string;
  serviceName?: string;
  invoiceNo?: string;
  createdAt?: string;
  scheduledAt?: string;
  status?: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  partnerName?: string;
  partnerPhone?: string;
  riderName?: string;
  vehicleInfo?: string;
  summary: string;
  items?: ServiceBillItem[];
  subtotal?: number;
  deliveryFee?: number;
  vatAmount?: number;
  discountAmount?: number;
  totalAmount: number;
  countryCode?: string;
  paymentMethod?: string;
  payoutStatus?: string;
  deliveryOtp?: string;
  distanceKm?: number;
  viewerRole?: 'customer' | 'partner' | 'admin';
  partnerEarningAmount?: number;
  adminCommissionAmount?: number;
}

function drawPdfCompanyHeader(
  doc: jsPDF,
  logoDataUrl: string | null,
  params: {
    companyName: string;
    serviceLabel: string;
    subtitle: string;
    invoiceNo: string;
    orderId: string;
    status: string;
  }
) {
  doc.setFillColor(10, 18, 42);
  doc.rect(0, 0, 210, 38, 'F');
  doc.setFillColor(255, 107, 0);
  doc.rect(0, 36, 210, 2, 'F');

  let textStartX = 14;
  if (logoDataUrl) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(12, 6, 24, 24, 3, 3, 'F');
      doc.addImage(logoDataUrl, 'PNG', 13, 7, 22, 22);
      textStartX = 41;
    } catch {
      textStartX = 14;
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(params.companyName, textStartX, 14);

  doc.setFontSize(10);
  doc.setTextColor(255, 159, 67);
  doc.text(params.serviceLabel.toUpperCase(), textStartX, 20.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(params.subtitle, textStartX, 26.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Invoice: ${params.invoiceNo}`, 196, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Order #${params.orderId}`, 196, 20.5, { align: 'right' });
  doc.text(`Status: ${params.status.toUpperCase()}`, 196, 26.5, { align: 'right' });
}

export async function generateServiceBillPdf(
  bill: ServiceBillData
): Promise<GeneratedPdfResult> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const meta = getServiceBillMeta(bill.serviceId);
  const cc = (bill.countryCode || 'AE').toUpperCase();
  const invoiceNo =
    bill.invoiceNo || `INV-${meta.prefix}-${String(bill.orderId).replace(/[^A-Za-z0-9-]/g, '').slice(-8)}`;
  const fileName = `${invoiceNo}.pdf`;
  const logoDataUrl = await loadCompanyLogoDataUrl();
  const serviceLabel = bill.serviceName || meta.label;
  const viewerRole = bill.viewerRole || 'customer';

  drawPdfCompanyHeader(doc, logoDataUrl, {
    companyName: COMPANY_NAME,
    serviceLabel,
    subtitle:
      viewerRole === 'admin'
        ? 'Official Tax Invoice & Audit Statement'
        : viewerRole === 'partner'
          ? 'Partner Service Bill & Payout Receipt'
          : COMPANY_TAGLINE,
    invoiceNo,
    orderId: bill.orderId,
    status: bill.status || 'Confirmed',
  });

  let y = 48;

  // Customer & Partner Details Card
  doc.setTextColor(15, 30, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('Service & Party Information', 14, y);
  y += 3.5;

  const hasAddress = Boolean(bill.customerAddress && bill.customerAddress.trim());
  const hasPartner = Boolean(bill.partnerName || bill.riderName || bill.vehicleInfo);
  const infoHeight = 26 + (hasAddress ? 7 : 0) + (hasPartner ? 7 : 0);
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, 182, infoHeight, 2, 2, 'FD');

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  let iy = y + 7;
  doc.text(
    `Date & Time: ${bill.scheduledAt || bill.createdAt || new Date().toLocaleString('en-GB')}`,
    18,
    iy
  );
  if (typeof bill.distanceKm === 'number' && bill.distanceKm > 0) {
    doc.text(`Distance: ${bill.distanceKm.toFixed(1)} KM`, 192, iy, { align: 'right' });
  } else {
    doc.text(`Payment: ${(bill.paymentMethod || 'Cash / Digital').toUpperCase()}`, 192, iy, {
      align: 'right',
    });
  }

  iy += 7;
  doc.setFont('helvetica', 'bold');
  doc.text(`Customer: ${bill.customerName || 'Valued Customer'}`, 18, iy);
  doc.setFont('helvetica', 'normal');
  if (bill.customerPhone) {
    doc.text(`Phone: ${bill.customerPhone}`, 192, iy, { align: 'right' });
  }

  if (hasAddress) {
    iy += 7;
    doc.text(`Address: ${String(bill.customerAddress).slice(0, 82)}`, 18, iy);
  }

  if (hasPartner) {
    iy += 7;
    const partnerLine = [
      bill.partnerName ? `Partner: ${bill.partnerName}` : '',
      bill.riderName ? `Rider: ${bill.riderName}` : '',
      bill.vehicleInfo ? `Vehicle: ${bill.vehicleInfo}` : '',
    ]
      .filter(Boolean)
      .join('  |  ');
    doc.text(partnerLine.slice(0, 90), 18, iy);
  }

  y += infoHeight + 10;

  // Order Items / Summary Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 30, 54);
  doc.text('Bill Items & Service Details', 14, y);
  y += 4;

  const lineItems: ServiceBillItem[] =
    Array.isArray(bill.items) && bill.items.length > 0
      ? bill.items
      : [{ label: bill.summary || `${serviceLabel} Order`, qty: 1, total: bill.totalAmount }];

  doc.setFillColor(15, 30, 54);
  doc.rect(14, y, 182, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text('Description', 18, y + 5.5);
  doc.text('Qty', 140, y + 5.5, { align: 'right' });
  doc.text('Amount', 192, y + 5.5, { align: 'right' });
  y += 8;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  for (const item of lineItems.slice(0, 14)) {
    const labelChunks = doc.splitTextToSize(String(item.label || 'Service Item'), 112);
    const rowH = Math.max(8, labelChunks.length * 5 + 3);
    doc.setDrawColor(226, 232, 240);
    doc.rect(14, y, 182, rowH, 'S');
    doc.text(labelChunks, 18, y + 5.5);
    doc.text(String(item.qty ?? 1), 140, y + 5.5, { align: 'right' });
    doc.text(formatMoney(Number(item.total || 0), cc), 192, y + 5.5, { align: 'right' });
    y += rowH;
    if (y > 220) break;
  }

  y += 8;

  // Totals Box
  const showBreakdown =
    typeof bill.subtotal === 'number' ||
    typeof bill.deliveryFee === 'number' ||
    typeof bill.vatAmount === 'number' ||
    typeof bill.discountAmount === 'number';

  const extraAdminRows =
    viewerRole === 'admin' && typeof bill.partnerEarningAmount === 'number' ? 14 : 0;
  const totalsBoxH = (showBreakdown ? 36 : 20) + extraAdminRows;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, 182, totalsBoxH, 2, 2, 'FD');

  let ty = y + 7;
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);

  if (showBreakdown) {
    if (typeof bill.subtotal === 'number') {
      doc.text('Subtotal', 18, ty);
      doc.text(formatMoney(bill.subtotal, cc), 192, ty, { align: 'right' });
      ty += 6;
    }
    if (typeof bill.deliveryFee === 'number' && bill.deliveryFee > 0) {
      doc.text('Delivery / Service Fee', 18, ty);
      doc.text(formatMoney(bill.deliveryFee, cc), 192, ty, { align: 'right' });
      ty += 6;
    }
    if (typeof bill.vatAmount === 'number' && bill.vatAmount > 0) {
      doc.text('VAT / Tax', 18, ty);
      doc.text(formatMoney(bill.vatAmount, cc), 192, ty, { align: 'right' });
      ty += 6;
    }
    if (typeof bill.discountAmount === 'number' && bill.discountAmount > 0) {
      doc.setTextColor(5, 150, 105);
      doc.text('Promo Discount', 18, ty);
      doc.text(`- ${formatMoney(bill.discountAmount, cc)}`, 192, ty, { align: 'right' });
      doc.setTextColor(51, 65, 85);
      ty += 6;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 107, 0);
  doc.text(`TOTAL BILL (${(bill.paymentMethod || 'PAID').toUpperCase()})`, 18, ty + 2);
  doc.text(formatMoney(bill.totalAmount, cc), 192, ty + 2, { align: 'right' });
  ty += 8;

  if (viewerRole === 'partner' && typeof bill.partnerEarningAmount === 'number') {
    const isCompletedBill =
      (bill.status || '').toLowerCase().includes('completed') ||
      bill.payoutStatus === 'Paid to Bank' ||
      bill.payoutStatus === 'In Partner Wallet' ||
      bill.payoutStatus === 'Cash Udhaar Recorded';
    const commAmt =
      bill.adminCommissionAmount ??
      Math.max(0, Math.round((bill.totalAmount - bill.partnerEarningAmount) * 100) / 100);
    const netAmt = Math.max(0, Math.round((bill.totalAmount - commAmt) * 100) / 100);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(
      isCompletedBill
        ? `Total Received: +${formatMoney(bill.totalAmount, cc)}  |  Company Commission: -${formatMoney(commAmt, cc)}  |  Your Net Earning: ${formatMoney(netAmt, cc)}`
        : `Collect from Customer: ${formatMoney(bill.totalAmount, cc)}`,
      18,
      ty + 2
    );
  } else if (viewerRole === 'admin' && typeof bill.partnerEarningAmount === 'number') {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Partner Payout: ${formatMoney(bill.partnerEarningAmount, cc)}  |  Admin Commission: ${formatMoney(
        bill.adminCommissionAmount ?? Math.max(0, bill.totalAmount - bill.partnerEarningAmount),
        cc
      )}`,
      18,
      ty + 2
    );
  }

  if (bill.payoutStatus) {
    y += totalsBoxH + 8;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`Settlement Status: ${bill.payoutStatus}`, 14, y);
  }

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 272, 196, 272);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 30, 54);
  doc.text(`${COMPANY_NAME} — ${serviceLabel}`, 105, 278, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Official Computer-Generated Invoice & Receipt • No Physical Signature Required',
    105,
    283,
    { align: 'center' }
  );

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const dataUri = doc.output('datauristring');
  return { blobUrl, fileName, dataUri };
}

export async function generateOrderInvoicePdf(
  order: OrderRecord,
  viewerRole: UserRole,
  countryCode: string
): Promise<GeneratedPdfResult> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const fileName = `${order.invoiceNo || `INV-${order.id}`}.pdf`;
  const logoDataUrl = await loadCompanyLogoDataUrl();

  drawPdfCompanyHeader(doc, logoDataUrl, {
    companyName: COMPANY_NAME,
    serviceLabel: 'SMART DRIVE Logistics',
    subtitle:
      viewerRole === 'admin'
        ? 'OFFICIAL TAX INVOICE & DISPATCH AUDIT'
        : 'VERIFIED RECEIPT & DELIVERY PROOF',
    invoiceNo: order.invoiceNo || `INV-${order.id}`,
    orderId: order.id,
    status: order.status,
  });

  let y = 48;

  // Trip Details Card
  doc.setTextColor(15, 30, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Trip & Vehicle Information', 14, y);
  y += 4;
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, 182, 42, 2, 2, 'S');

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  y += 7;
  doc.text(
    `Date & Time: ${new Date(order.createdAt).toLocaleDateString('en-GB')} (${order.startTime} - ${order.endTime})`,
    18,
    y
  );
  doc.text(`Distance: ${order.distanceKm} KM`, 140, y);
  y += 6.5;
  if (viewerRole !== 'driver') {
    doc.text(`Customer: ${order.customerName}`, 18, y);
  } else {
    doc.text(`Customer: ${order.customerName.split(' ')[0]} (Privacy Masked)`, 18, y);
  }
  doc.text(`Vehicle: ${order.vehicleLabel}`, 140, y);
  y += 6.5;
  doc.text(`Driver: ${order.driverName}`, 18, y);
  doc.text(`Plate: ${order.plateNumber}`, 140, y);
  y += 7;
  doc.setFont('helvetica', 'bold');
  doc.text('Pickup:', 18, y);
  doc.setFont('helvetica', 'normal');
  doc.text(order.pickup.slice(0, 78), 35, y);
  y += 6.5;
  doc.setFont('helvetica', 'bold');
  doc.text('Dropoff:', 18, y);
  doc.setFont('helvetica', 'normal');
  doc.text(order.dropoff.slice(0, 78), 35, y);

  y += 14;

  // Financial Breakdown (Strictly Scoped by viewerRole)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 30, 54);
  doc.text(
    viewerRole === 'driver'
      ? 'Driver Payout Statement'
      : viewerRole === 'admin'
        ? 'Super Admin Full Audit Breakdown'
        : 'Customer Payment Summary',
    14,
    y
  );
  y += 4;
  doc.setFillColor(248, 250, 252);
  const boxHeight = viewerRole === 'admin' ? 48 : viewerRole === 'customer' ? 32 : 28;
  doc.roundedRect(14, y, 182, boxHeight, 2, 2, 'FD');

  doc.setFontSize(10);
  y += 8;

  if (viewerRole === 'customer') {
    doc.setFont('helvetica', 'normal');
    doc.text('Base Fare', 18, y);
    doc.text(formatMoney(order.baseFare, countryCode), 190, y, { align: 'right' });
    y += 7;
    doc.text(`Distance Charge (${order.distanceKm} KM)`, 18, y);
    doc.text(formatMoney(order.distanceCharge, countryCode), 190, y, { align: 'right' });
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(255, 107, 0);
    doc.text(`Total Paid (${order.paymentLabel})`, 18, y);
    doc.text(formatMoney(order.totalAmount, countryCode), 190, y, { align: 'right' });
  } else if (viewerRole === 'driver') {
    if (order.status === 'completed') {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(16, 185, 129);
      doc.text('Total Received', 18, y);
      doc.text(`+ ${formatMoney(order.totalAmount, countryCode)}`, 190, y, { align: 'right' });
      y += 7;
      doc.setTextColor(225, 29, 72);
      doc.text('Company Commission', 18, y);
      doc.text(`- ${formatMoney(order.adminCommission, countryCode)}`, 190, y, { align: 'right' });
      y += 8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(15, 23, 42);
      doc.text('Your Net Earning', 18, y);
      doc.text(formatMoney(order.driverNet, countryCode), 190, y, { align: 'right' });
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(16, 185, 129);
      doc.text('Collect from Customer', 18, y);
      doc.text(formatMoney(order.totalAmount, countryCode), 190, y, { align: 'right' });
    }
  } else {
    const vatLabelPct = order.vatPct ?? 5;
    doc.setFont('helvetica', 'normal');
    doc.text(`Customer Gross Paid (incl. ${vatLabelPct}% VAT)`, 18, y);
    doc.text(formatMoney(order.totalAmount, countryCode), 190, y, { align: 'right' });
    y += 7;
    doc.text(`Platform Commission (${order.adminCommissionPct}%)`, 18, y);
    doc.text(formatMoney(order.adminCommission, countryCode), 190, y, { align: 'right' });
    y += 7;
    doc.text('Net Driver Payout', 18, y);
    doc.text(formatMoney(order.driverNet, countryCode), 190, y, { align: 'right' });
    y += 8;
    doc.setFont('helvetica', 'bold');
    doc.text('Payment Channel', 18, y);
    doc.text(order.paymentLabel, 190, y, { align: 'right' });
  }

  y += 18;

  // Delivery Proof & Signature Section
  doc.setTextColor(15, 30, 54);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Verification & Digital Signature', 14, y);
  y += 5;

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, 88, 34, 2, 2, 'S');
  doc.roundedRect(108, y, 88, 34, 2, 2, 'S');
  doc.setFontSize(8.5);
  doc.text('Pickup & Delivery Photo Proof', 18, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(order.pickupPhoto ? 'Pickup Photo: Verified ✓' : 'Pickup Photo: Pending', 18, y + 14);
  doc.text(order.deliveryPhoto ? 'Delivery Photo: Verified ✓' : 'Delivery Photo: Pending', 18, y + 21);

  doc.setFont('helvetica', 'bold');
  doc.text('Customer Digital Signature', 112, y + 6);
  if (order.customerSignature && order.customerSignature.startsWith('data:image/png')) {
    try {
      doc.addImage(order.customerSignature, 'PNG', 114, y + 9, 76, 20);
    } catch {
      doc.setFont('helvetica', 'normal');
      doc.text('Signed Digitally ✓', 112, y + 18);
    }
  } else {
    doc.setFont('helvetica', 'normal');
    doc.text(order.customerSignature ? 'Signed on Glass ✓' : 'Awaiting Signature', 112, y + 18);
  }

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    viewerRole === 'admin'
      ? `${COMPANY_NAME} • SMART DRIVE Tax Invoice • Generated Automatically`
      : `${COMPANY_NAME} • SMART DRIVE Verified Digital Receipt • Generated Automatically`,
    105,
    282,
    {
      align: 'center',
    }
  );

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const dataUri = doc.output('datauristring');
  return { blobUrl, fileName, dataUri };
}
