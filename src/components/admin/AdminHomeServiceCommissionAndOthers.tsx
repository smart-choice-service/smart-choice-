import { useMemo, useState } from 'react';
import {
  addCustomHomeService,
  deleteCustomHomeService,
  loadHomeServiceConfigState,
  type OthersRequestRecord,
  saveOthersCategorySettings,
  saveSingleHomeServiceRow,
  updateOthersServiceRequest,
  useHomeServiceConfig,
} from '../../utils/homeServiceConfigStore';
import {
  advanceFinanceOrderFlow,
  calculateCommissionSplit,
  getServiceFinanceState,
  recordServiceOrderToFinanceLedger,
} from '../../utils/serviceFinanceStore';
import { INITIAL_PARTNERS, TRADE_DEFAULT_PHOTOS } from '../homeservice/initialData';
import type { BookingItem, SmartPartner } from '../homeservice/types';
import { ResilientImage } from '../ResilientImage';
import {
  AdminPhotoUploadBox,
  FullScreenPhotoZoomModal,
  triggerHaptic,
} from '../ui/AdminPhotoUploadBox';

interface AdminHomeServiceCommissionAndOthersProps {
  mode?: 'both' | 'commission' | 'others';
  partners?: SmartPartner[];
  onNotify: (msg: string) => void;
  onApproveCreateBooking?: (req: OthersRequestRecord, finalPriceAed: number, partner: SmartPartner | null) => { bookingId: string; otpCode: string } | void;
  onCompleteOthersBooking?: (bookingId: string, otpCode?: string) => void;
}

function getAvailableHomeWorkers(passedPartners?: SmartPartner[]): { id: string; name: string; trade: string; phone: string; avatarUrl?: string }[] {
  const map = new Map<string, { id: string; name: string; trade: string; phone: string; avatarUrl?: string }>();
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('sc_admin_v3_partners');
      if (raw) {
        const stored = JSON.parse(raw) as SmartPartner[];
        for (const p of stored) {
          if (p.name) {
            map.set(p.id || p.name, {
              id: p.id,
              name: p.name,
              trade: p.trade || 'Home Service',
              phone: p.phone || '',
              avatarUrl: p.avatarUrl,
            });
          }
        }
      }
    } catch {
      // ignore
    }
  }
  const sourceList = passedPartners && passedPartners.length > 0 ? passedPartners : INITIAL_PARTNERS;
  for (const p of sourceList) {
    if (p.name && !map.has(p.id || p.name)) {
      map.set(p.id || p.name, {
        id: p.id,
        name: p.name,
        trade: p.trade || 'Home Service',
        phone: p.phone || '',
        avatarUrl: p.avatarUrl,
      });
    }
  }
  return Array.from(map.values());
}

function syncApprovedOthersToStorageAndFinance(
  req: OthersRequestRecord,
  finalPriceAed: number,
  worker: { id: string; name: string; phone: string; avatarUrl?: string } | null,
  othersCommissionPct: number,
): { bookingId: string; otpCode: string } {
  const existingBookingId = req.bookingId || `SC-OTH-${req.id.replace(/\D+/g, '').slice(-4) || Date.now().toString().slice(-4)}`;
  const otpCode = req.otpCode || String(Math.floor(1000 + Math.random() * 9000));

  const finRec = recordServiceOrderToFinanceLedger({
    id: existingBookingId,
    serviceId: 'homeservices',
    customerName: req.customerName,
    partnerId: worker?.id || 'partner-others',
    partnerName: worker?.name || 'Assigned Specialist',
    summary: `Others - ${req.serviceName} — ${req.details.slice(0, 60)}`,
    amount: finalPriceAed,
    paymentMethod: 'Card',
    countryCode: req.countryIso || 'AE',
    commissionPctOverride: othersCommissionPct,
  });

  const actualOtp = finRec.deliveryOtp || otpCode;

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem('sc_admin_v3_bookings');
      const prevBookings: BookingItem[] = raw ? JSON.parse(raw) : [];
      const newBooking: BookingItem = {
        id: existingBookingId,
        customerName: req.customerName,
        customerPhone: req.customerPhone,
        area: req.locationLabel,
        customerLat: req.lat,
        customerLng: req.lng,
        service: `Others - ${req.serviceName}`,
        subService: req.serviceName,
        description: req.details,
        issuePhotoUrl: req.photoUrl,
        partnerId: worker?.id ?? null,
        partnerName: worker?.name ?? null,
        partnerPhone: worker?.phone ?? null,
        partnerPhoto: worker?.avatarUrl ?? null,
        countryIso: req.countryIso || 'AE',
        amountAed: finalPriceAed,
        scheduledDate: req.preferredDate,
        scheduledTime: req.preferredTime,
        status: 'Scheduled',
        paymentMethod: 'visa',
        promoCode: '',
        deliveryOtp: actualOtp,
      };
      const nextBookings = [newBooking, ...prevBookings.filter((b) => b.id !== existingBookingId)];
      window.localStorage.setItem('sc_admin_v3_bookings', JSON.stringify(nextBookings));
    } catch {
      // ignore storage errors
    }
  }

  return { bookingId: existingBookingId, otpCode: actualOtp };
}

export function AdminHomeServiceCommissionAndOthers({
  mode = 'both',
  partners,
  onNotify,
  onApproveCreateBooking,
  onCompleteOthersBooking,
}: AdminHomeServiceCommissionAndOthersProps) {
  const config = useHomeServiceConfig();
  const workers = useMemo(() => getAvailableHomeWorkers(partners), [partners]);

  // Row drafts: serviceId -> { price, comm }
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [commDrafts, setCommDrafts] = useState<Record<string, string>>({});
  const [othersCommDraft, setOthersCommDraft] = useState<string | null>(null);

  // New Add Service (with details + photos)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('99');
  const [newComm, setNewComm] = useState('10');
  const [newDetails, setNewDetails] = useState('');
  const [newPhoto, setNewPhoto] = useState('');
  const [newPhotoErr, setNewPhotoErr] = useState<string | null>(null);

  // Modals for Others Request actions
  const [detailReq, setDetailReq] = useState<OthersRequestRecord | null>(null);
  const [setPriceReq, setSetPriceReq] = useState<OthersRequestRecord | null>(null);
  const [priceInput, setPriceInput] = useState('');
  const [workerIdInput, setWorkerIdInput] = useState('');
  const [rejectReq, setRejectReq] = useState<OthersRequestRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [zoomModal, setZoomModal] = useState<{ url: string; title: string } | null>(null);

  const effectiveOthersComm = Number(
    othersCommDraft !== null ? othersCommDraft : config.others.commissionPct,
  );
  const safeOthersComm = Number.isFinite(effectiveOthersComm)
    ? Math.min(100, Math.max(0, effectiveOthersComm))
    : 10;

  const parseCommissionInput = (
    raw: string,
  ): { ok: true; value: number } | { ok: false; error: string } => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      return { ok: false, error: 'Please Enter Commission % or 0' };
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      return { ok: false, error: '0 to 100 Only' };
    }
    return { ok: true, value: Math.round(parsed * 100) / 100 };
  };

  const handleSaveServiceRow = (serviceId: string, currentPrice: number, currentComm: number) => {
    const rawPrice = priceDrafts[serviceId];
    const rawComm = commDrafts[serviceId];

    let nextPrice = currentPrice;
    if (rawPrice !== undefined) {
      const pNum = Number(rawPrice);
      if (rawPrice.trim() === '' || !Number.isFinite(pNum) || pNum < 0) {
        triggerHaptic([35, 25, 35]);
        onNotify('Enter valid Price (AED).');
        return;
      }
      nextPrice = pNum;
    }

    let nextComm = currentComm;
    if (rawComm !== undefined) {
      const commRes = parseCommissionInput(rawComm);
      if (!commRes.ok) {
        triggerHaptic([35, 25, 35]);
        onNotify(commRes.error);
        return;
      }
      nextComm = commRes.value;
    }

    saveSingleHomeServiceRow(serviceId, { priceAed: nextPrice, commissionPct: nextComm });
    setCommDrafts((prev) => {
      const copy = { ...prev };
      delete copy[serviceId];
      return copy;
    });
    setPriceDrafts((prev) => {
      const copy = { ...prev };
      delete copy[serviceId];
      return copy;
    });
    triggerHaptic(30);
    onNotify(nextComm === 0 ? 'Saved · Commission 0% (No Commission)' : 'Saved');
  };

  const handleSaveOthersCommission = () => {
    const raw = othersCommDraft !== null ? othersCommDraft : String(config.others.commissionPct);
    const commRes = parseCommissionInput(raw);
    if (!commRes.ok) {
      triggerHaptic([35, 25, 35]);
      onNotify(commRes.error);
      return;
    }
    saveOthersCategorySettings({ commissionPct: commRes.value });
    setOthersCommDraft(null);
    triggerHaptic(30);
    onNotify(commRes.value === 0 ? 'Saved · Others Commission 0%' : 'Saved');
  };

  const handleAddNewService = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const priceNum = Number(newPrice);
    if (!cleanName || !Number.isFinite(priceNum) || priceNum <= 0) {
      triggerHaptic([35, 25, 35]);
      onNotify('Enter valid Service Name and Price (AED).');
      return;
    }
    const commRes = parseCommissionInput(newComm);
    if (!commRes.ok) {
      triggerHaptic([35, 25, 35]);
      onNotify(commRes.error);
      return;
    }
    if (!newPhoto.trim()) {
      setNewPhotoErr('Please Upload Photo First');
      triggerHaptic([35, 25, 35]);
      onNotify('Please Upload Photo First');
      return;
    }
    setNewPhotoErr(null);

    addCustomHomeService({
      name: cleanName,
      priceAed: priceNum,
      details: newDetails.trim() || `${cleanName} — Managed Home Service`,
      photoUrl: newPhoto.trim(),
      commissionPct: commRes.value,
    });
    setNewName('');
    setNewPrice('99');
    setNewComm('10');
    setNewDetails('');
    setNewPhoto('');
    setShowAddForm(false);
    triggerHaptic(35);
    onNotify(`Added "${cleanName}" above Others · Saved!`);
  };

  const openSetPriceModal = (req: OthersRequestRecord) => {
    setSetPriceReq(req);
    setPriceInput(String(req.finalPriceAed ?? req.budgetAed ?? ''));
    setWorkerIdInput(req.assignedPartnerId || workers[0]?.id || '');
  };

  const handleSaveSetPriceAndWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!setPriceReq) return;
    const priceNum = Number(priceInput);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      onNotify('Enter a valid Final Price in AED.');
      return;
    }
    const chosenWorker = workers.find((w) => w.id === workerIdInput) ?? workers[0] ?? null;
    updateOthersServiceRequest(setPriceReq.id, {
      finalPriceAed: priceNum,
      assignedPartnerId: chosenWorker?.id ?? null,
      assignedPartnerName: chosenWorker?.name ?? null,
      assignedPartnerPhone: chosenWorker?.phone ?? null,
      assignedPartnerPhoto: chosenWorker?.avatarUrl ?? null,
      status: setPriceReq.status === 'Pending' ? 'Priced' : setPriceReq.status,
    });
    setSetPriceReq(null);
    triggerHaptic(30);
    onNotify(`Price AED ${priceNum} & Worker ${chosenWorker?.name || 'Assigned'} Saved`);
  };

  const handleApproveRequest = (req: OthersRequestRecord) => {
    const finalPrice = req.finalPriceAed && req.finalPriceAed > 0 ? req.finalPriceAed : 0;
    if (finalPrice <= 0) {
      openSetPriceModal(req);
      onNotify('Please Set Final Price + Assign Worker first before approving.');
      return;
    }
    const chosenWorker =
      workers.find((w) => w.id === req.assignedPartnerId || w.name === req.assignedPartnerName) ??
      workers[0] ??
      null;

    const currentOthersPct = loadHomeServiceConfigState().others.commissionPct ?? 10;
    const syncInfo = onApproveCreateBooking
      ? onApproveCreateBooking(
          req,
          finalPrice,
          chosenWorker
            ? ({
                id: chosenWorker.id,
                name: chosenWorker.name,
                initials: chosenWorker.name.slice(0, 2).toUpperCase(),
                trade: chosenWorker.trade,
                phone: chosenWorker.phone,
                city: 'Sharjah',
                rating: 4.9,
                completedJobs: 10,
                availability: 'Online',
                walletBalanceAed: 0,
                avatarUrl: chosenWorker.avatarUrl,
              } as SmartPartner)
            : null,
        )
      : undefined;

    const synced = syncInfo || syncApprovedOthersToStorageAndFinance(req, finalPrice, chosenWorker, currentOthersPct);
    const notifMessage = `Your Request Approved - Price ${finalPrice} AED`;

    updateOthersServiceRequest(
      req.id,
      {
        status: 'Approved',
        finalPriceAed: finalPrice,
        assignedPartnerId: chosenWorker?.id ?? req.assignedPartnerId ?? null,
        assignedPartnerName: chosenWorker?.name ?? req.assignedPartnerName ?? null,
        assignedPartnerPhone: chosenWorker?.phone ?? req.assignedPartnerPhone ?? null,
        bookingId: synced.bookingId,
        otpCode: synced.otpCode,
        customerNotification: notifMessage,
      },
      {
        title: `Request #${req.id} Approved`,
        message: notifMessage,
        tone: 'success',
      },
    );

    triggerHaptic(35);
    onNotify(`Approved #${req.id} · Customer Notified: "${notifMessage}"`);
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReq) return;
    const reason = rejectReason.trim() || 'Service currently unavailable for this area.';
    updateOthersServiceRequest(
      rejectReq.id,
      {
        status: 'Rejected',
        rejectionReason: reason,
        customerNotification: `Request Rejected: ${reason}`,
      },
      {
        title: `Request #${rejectReq.id} Rejected`,
        message: `Reason: ${reason}`,
        tone: 'error',
      },
    );
    setRejectReq(null);
    setRejectReason('');
    triggerHaptic(30);
    onNotify(`Rejected #${rejectReq.id} with reason.`);
  };

  const handleCompleteAndSettleOthers = (req: OthersRequestRecord) => {
    const finalPrice = req.finalPriceAed || req.budgetAed || 100;
    const currentOthersPct = loadHomeServiceConfigState().others.commissionPct ?? 10;
    const bookingId = req.bookingId || `SC-OTH-${req.id.replace(/\D+/g, '').slice(-4) || Date.now().toString().slice(-4)}`;

    if (onCompleteOthersBooking && req.bookingId) {
      onCompleteOthersBooking(req.bookingId, req.otpCode);
    } else {
      const finState = getServiceFinanceState();
      if (!finState.orders.some((o) => o.id === bookingId)) {
        recordServiceOrderToFinanceLedger({
          id: bookingId,
          serviceId: 'homeservices',
          customerName: req.customerName,
          partnerId: req.assignedPartnerId || 'partner-others',
          partnerName: req.assignedPartnerName || 'Home Service Worker',
          summary: `Others - ${req.serviceName} — ${req.details.slice(0, 60)}`,
          amount: finalPrice,
          paymentMethod: 'Card',
          countryCode: req.countryIso || 'AE',
          commissionPctOverride: currentOthersPct,
        });
      }
      advanceFinanceOrderFlow(bookingId, { forceComplete: true, otpCode: req.otpCode });
    }

    updateOthersServiceRequest(req.id, {
      status: 'Completed',
      commissionSettled: true,
    });
    const split = calculateCommissionSplit(finalPrice, currentOthersPct);
    triggerHaptic(35);
    onNotify(
      `Settled #${req.id} · EATS Commission (${currentOthersPct}%): AED ${split.eatsCommissionAmount} added to MY COMMISSION EARNING`,
    );
  };

  return (
    <div className="space-y-5">
      {(mode === 'both' || mode === 'commission') && (
        <section className="rounded-xl bg-white border-2 border-blue-200 shadow-sm p-4 space-y-4">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-950">
                  HOME SERVICE COMMISSION - ONLY ADMIN
                </h3>
                <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wide">
                  Secret · Hidden From Customer &amp; Worker
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                All {config.services.length} Home Services + 1 Others (21+ Rows). Default Commission = 10%. Click Blue Save on any row.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="px-3.5 py-2 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer shadow-xs"
              >
                {showAddForm ? 'Close Add Form' : '+ Add New Service (Details & Photos)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextEnabled = !config.others.enabled;
                  saveOthersCategorySettings({ enabled: nextEnabled });
                  triggerHaptic(25);
                  onNotify(`"Others" Category turned ${nextEnabled ? 'ON' : 'OFF'}`);
                }}
                className={`px-3 py-2 rounded-lg text-xs font-extrabold border-2 cursor-pointer ${
                  config.others.enabled
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                    : 'bg-red-50 border-red-400 text-red-800'
                }`}
              >
                Others: {config.others.enabled ? 'ON · Live (Last Box)' : 'OFF (Hidden)'}
              </button>
            </div>
          </div>

          {/* Add New Service (with details + photo) — Always placed ABOVE "Others" */}
          {showAddForm && (
            <form
              onSubmit={handleAddNewService}
              className="rounded-xl bg-slate-50 border border-slate-300 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900">
                  Add New Home Service (with Details &amp; Photo)
                </h4>
                <span className="text-[11px] font-bold text-blue-700">
                  Added services appear before &quot;Others&quot; (Others always stays last)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-bold text-slate-800 block">Service Name *</span>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Solar Panel Cleaning"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-800 block">Price (AED) *</span>
                  <input
                    type="number"
                    min="1"
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-bold text-slate-800 block">EATS Commission % (0% Allowed)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]*\.?[0-9]*"
                    value={newComm}
                    onFocus={(e) => e.currentTarget.select()}
                    onClick={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '' || /^\d*\.?\d*$/.test(raw)) setNewComm(raw);
                    }}
                    className="w-full bg-white border-2 border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 focus:bg-emerald-50/40 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setNewComm('0');
                        triggerHaptic(25);
                        onNotify('Commission Set To 0%');
                      }}
                      className="px-2 py-0.5 rounded bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      0% - No Commission
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewComm('')}
                      className="px-2 py-0.5 rounded bg-slate-500 hover:bg-slate-600 active:scale-95 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewComm('25');
                        triggerHaptic(20);
                        onNotify('Commission Set To 25%');
                      }}
                      className="px-2 py-0.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer"
                    >
                      Reset 25%
                    </button>
                  </div>
                  {newComm.trim() === '0' && (
                    <p className="text-[10px] font-extrabold text-[#16A34A]">
                      Commission 0% - No Commission On This Item
                    </p>
                  )}
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                <div>
                  <AdminPhotoUploadBox
                    label="Service Photo *"
                    value={newPhoto}
                    onChange={(url) => {
                      setNewPhoto(url);
                      if (url) setNewPhotoErr(null);
                    }}
                    onZoom={(url) => setZoomModal({ url, title: newName || 'New Service Photo' })}
                  />
                  {newPhotoErr && (
                    <p className="mt-1 text-xs font-bold text-[#EF4444]">{newPhotoErr}</p>
                  )}
                </div>
                <label className="space-y-1 text-xs">
                  <span className="font-bold text-slate-800 block">Service Details *</span>
                  <textarea
                    rows={5}
                    value={newDetails}
                    onChange={(e) => setNewDetails(e.target.value)}
                    placeholder="Write service details, what is included, duration..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                >
                  + Add New Service
                </button>
              </div>
            </form>
          )}

          {/* Dedicated Highlighted Others Commission % Setting Box */}
          <div className="rounded-xl bg-amber-50 border-2 border-amber-300 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base" aria-hidden="true">❓</span>
                <span className="text-sm font-extrabold text-slate-950">
                  Others Commission % (Applied On Any Approved Custom Price)
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                  Delete Disabled · Always Last
                </span>
              </div>
              <p className="text-xs text-slate-700 mt-0.5">
                Example: Final Approved Price 200 AED @ {safeOthersComm}% → EATS Commission{' '}
                <span className="font-bold text-blue-700">
                  {Math.round(200 * (safeOthersComm / 100))} AED
                </span>{' '}
                · Worker Earning{' '}
                <span className="font-bold text-emerald-700">
                  {200 - Math.round(200 * (safeOthersComm / 100))} AED
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 bg-white border border-amber-400 rounded-lg px-2.5 py-1.5">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  aria-label="Others Commission Percentage"
                  value={othersCommDraft !== null ? othersCommDraft : String(config.others.commissionPct)}
                  onChange={(e) => setOthersCommDraft(e.target.value)}
                  className="w-16 text-sm font-extrabold text-slate-950 focus:outline-none tabular-nums"
                />
                <span className="text-xs font-bold text-slate-600">%</span>
              </div>
              <button
                type="button"
                onClick={handleSaveOthersCommission}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white text-xs font-extrabold cursor-pointer shadow-xs"
              >
                Save
              </button>
            </div>
          </div>

          {/* 21+ Rows Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                  <th className="py-2.5 px-3 font-extrabold">#</th>
                  <th className="py-2.5 px-3 font-extrabold">Service Name</th>
                  <th className="py-2.5 px-3 font-extrabold">Price (AED)</th>
                  <th className="py-2.5 px-3 font-extrabold">EATS Commission %</th>
                  <th className="py-2.5 px-3 font-extrabold">Worker Earning %</th>
                  <th className="py-2.5 px-3 font-extrabold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {config.services.map((srv, idx) => {
                  const priceVal =
                    priceDrafts[srv.id] !== undefined ? priceDrafts[srv.id] : String(srv.priceAed);
                  const commVal =
                    commDrafts[srv.id] !== undefined ? commDrafts[srv.id] : String(srv.commissionPct);
                  const parsedComm =
                    commVal.trim() === '' ? 10 : Math.min(100, Math.max(0, Number(commVal) || 0));
                  const workerPct = Math.round((100 - parsedComm) * 10) / 10;

                  return (
                    <tr key={srv.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-600">{idx + 1}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                            <ResilientImage
                              src={srv.imageUrl || TRADE_DEFAULT_PHOTOS[srv.serviceCategory] || ''}
                              alt={srv.name}
                              className="w-full h-full object-cover"
                              fallbackIcon="handyman"
                            />
                          </div>
                          <div>
                            <div className="font-bold text-slate-950">{srv.name}</div>
                            {srv.priceUnitLabel && (
                              <span className="text-[10px] font-semibold text-blue-700 block">
                                {srv.priceUnitLabel}
                              </span>
                            )}
                            {srv.isCustom && (
                              <span className="text-[10px] font-bold text-emerald-700">
                                Custom Added Service
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="inline-flex items-center gap-1">
                          <span className="font-mono text-[11px] font-bold text-slate-500">AED</span>
                          <input
                            type="number"
                            min="0"
                            value={priceVal}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({ ...prev, [srv.id]: e.target.value }))
                            }
                            className="w-20 bg-white border border-slate-300 rounded-md px-2 py-1 font-bold text-slate-900 tabular-nums"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            pattern="[0-9]*\.?[0-9]*"
                            value={commVal}
                            onFocus={(e) => e.currentTarget.select()}
                            onClick={(e) => e.currentTarget.select()}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '' || /^\d*\.?\d*$/.test(raw)) {
                                setCommDrafts((prev) => ({ ...prev, [srv.id]: raw }));
                              }
                            }}
                            className="w-20 bg-white border-2 border-blue-300 rounded-md px-2 py-1 font-extrabold text-blue-700 tabular-nums focus:border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/30 focus:bg-emerald-50/40 focus:outline-none"
                          />
                          <span className="font-bold text-slate-600">%</span>
                          <button
                            type="button"
                            onClick={() => {
                              setCommDrafts((prev) => ({ ...prev, [srv.id]: '0' }));
                              onNotify('Commission Set To 0%');
                            }}
                            className="px-1.5 py-0.5 rounded bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer"
                            title="Set 0% - No Commission"
                          >
                            0%
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCommDrafts((prev) => ({ ...prev, [srv.id]: '' }));
                            }}
                            className="px-1.5 py-0.5 rounded bg-slate-500 hover:bg-slate-600 active:scale-95 text-white text-[10px] font-bold cursor-pointer"
                            title="Clear"
                          >
                            Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCommDrafts((prev) => ({ ...prev, [srv.id]: '25' }));
                              onNotify('Commission Set To 25%');
                            }}
                            className="px-1.5 py-0.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white text-[10px] font-extrabold cursor-pointer"
                            title="Reset 25%"
                          >
                            25%
                          </button>
                        </div>
                        {commVal.trim() === '' ? (
                          <div className="text-[10px] font-bold text-[#EF4444] mt-0.5">
                            Please Enter Commission % or 0
                          </div>
                        ) : parsedComm === 0 ? (
                          <div className="text-[10px] font-bold text-[#16A34A] mt-0.5">
                            Commission 0% - No Commission On This Item
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-extrabold text-emerald-700 tabular-nums">
                          {workerPct}%
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSaveServiceRow(srv.id, srv.priceAed, srv.commissionPct)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white font-extrabold cursor-pointer shadow-xs"
                          >
                            Save
                          </button>
                          {srv.isCustom && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteCustomHomeService(srv.id);
                                onNotify(`Removed custom service "${srv.name}"`);
                              }}
                              className="px-2 py-1.5 rounded-lg bg-red-50 text-[#EF4444] border border-red-200 font-bold cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {/* 21st LAST ROW: OTHERS - Other Service (ALWAYS LAST, CANNOT DELETE) */}
                <tr className="bg-amber-50/70 border-t-2 border-amber-300">
                  <td className="py-3 px-3 font-mono font-extrabold text-amber-900">
                    {config.services.length + 1}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-amber-100 border border-amber-300 flex items-center justify-center text-base shrink-0">
                        ❓
                      </div>
                      <div>
                        <div className="font-extrabold text-slate-950">OTHERS - Other Service</div>
                        <span className="text-[10px] font-bold text-amber-800">
                          Always Last Position · Delete Locked
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-block rounded-md bg-white border border-amber-300 px-2.5 py-1 font-bold text-amber-900">
                      Price On Request
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="inline-flex items-center gap-1">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={
                          othersCommDraft !== null
                            ? othersCommDraft
                            : String(config.others.commissionPct)
                        }
                        onChange={(e) => setOthersCommDraft(e.target.value)}
                        className="w-20 bg-white border border-blue-400 rounded-md px-2 py-1 font-extrabold text-blue-700 tabular-nums"
                      />
                      <span className="font-bold text-slate-600">%</span>
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-extrabold text-emerald-700 tabular-nums">
                      {Math.round((100 - safeOthersComm) * 10) / 10}%
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSaveOthersCommission}
                        className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-95 text-white font-extrabold cursor-pointer shadow-xs"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          saveOthersCategorySettings({ enabled: !config.others.enabled });
                          onNotify(`Others turned ${!config.others.enabled ? 'ON' : 'OFF'}`);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg font-extrabold border cursor-pointer ${
                          config.others.enabled
                            ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                            : 'bg-slate-200 border-slate-400 text-slate-700'
                        }`}
                      >
                        {config.others.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(mode === 'both' || mode === 'others') && (
        <section className="rounded-xl bg-white border-2 border-teal-200 shadow-sm p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-slate-950">OTHERS REQUEST</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-900 text-xs font-extrabold tabular-nums">
                  {config.othersRequests.length} Total
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Customer custom service requests from &quot;OTHERS&quot; category. Set Final Price, assign Worker, Approve or Reject.
              </p>
            </div>
            <div className="text-xs font-bold text-slate-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
              Others Rate: <span className="text-blue-700">EATS {config.others.commissionPct}%</span> ·{' '}
              <span className="text-emerald-700">Worker {100 - config.others.commissionPct}%</span>
            </div>
          </div>

          {config.othersRequests.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-8 text-center space-y-1.5">
              <p className="text-sm font-bold text-slate-800">No &quot;OTHERS&quot; requests yet</p>
              <p className="text-xs text-slate-600">
                When a customer submits a request from the &quot;OTHERS - Other Service&quot; card on Home Service, it appears here immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {config.othersRequests.map((req) => {
                const displayPrice = req.finalPriceAed ?? req.budgetAed;
                const adminSplit = calculateCommissionSplit(
                  displayPrice,
                  config.others.commissionPct,
                );
                return (
                  <div
                    key={req.id}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-3 min-w-0">
                        {req.photoUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomModal({ url: req.photoUrl!, title: req.serviceName })
                            }
                            className="w-16 h-16 rounded-lg overflow-hidden border border-slate-300 shrink-0 cursor-zoom-in"
                          >
                            <img
                              src={req.photoUrl}
                              alt={req.serviceName}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ) : (
                          <div className="w-16 h-16 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center text-2xl shrink-0">
                            ❓
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-blue-700">
                              {req.id}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                req.status === 'Approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : req.status === 'Completed'
                                    ? 'bg-blue-100 text-blue-800'
                                    : req.status === 'Rejected'
                                      ? 'bg-red-100 text-red-800'
                                      : req.status === 'Priced'
                                        ? 'bg-teal-100 text-teal-800'
                                        : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {req.status}
                            </span>
                            <span className="text-[11px] text-slate-500">{req.createdAt}</span>
                          </div>
                          <h4 className="text-sm font-extrabold text-slate-950">
                            {req.serviceName}
                          </h4>
                          <p className="text-xs text-slate-700 line-clamp-2">{req.details}</p>
                          <div className="text-[11px] text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>Customer: {req.customerName} ({req.customerPhone})</span>
                            <span>Budget: AED {req.budgetAed}</span>
                            <span>
                              {req.preferredDate} {req.preferredTime} · {req.locationLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Admin-Only Split Box */}
                      <div className="rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs space-y-0.5 shrink-0">
                        <div className="font-bold text-slate-900">
                          {req.finalPriceAed ? 'Final Price' : 'Budget Est.'}:{' '}
                          <span className="text-slate-950 font-extrabold">AED {displayPrice}</span>
                        </div>
                        <div className="font-bold text-blue-700">
                          EATS ({config.others.commissionPct}%): AED {adminSplit.eatsCommissionAmount}
                        </div>
                        <div className="font-bold text-emerald-700">
                          Worker Earning: AED {adminSplit.partnerEarningAmount}
                        </div>
                        {req.assignedPartnerName && (
                          <div className="text-[11px] font-bold text-teal-700 pt-0.5 border-t border-slate-100">
                            Worker: {req.assignedPartnerName}
                          </div>
                        )}
                      </div>
                    </div>

                    {req.rejectionReason && req.status === 'Rejected' && (
                      <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700">
                        Rejection Reason: {req.rejectionReason}
                      </div>
                    )}

                    {/* 4 Action Buttons: View Detail (GREY), Set Price + Assign Worker (TEAL), Approve (GREEN), Reject (RED) */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setDetailReq(req)}
                        className="px-3 py-1.5 rounded-lg bg-slate-600 hover:bg-slate-700 active:scale-95 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                      >
                        View Detail
                      </button>
                      <button
                        type="button"
                        onClick={() => openSetPriceModal(req)}
                        className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 active:scale-95 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                      >
                        Set Price + Assign Worker
                      </button>
                      {req.status !== 'Approved' && req.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => handleApproveRequest(req)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                        >
                          Approve
                        </button>
                      )}
                      {req.status !== 'Rejected' && req.status !== 'Completed' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRejectReq(req);
                            setRejectReason('');
                          }}
                          className="px-3.5 py-1.5 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white text-xs font-extrabold cursor-pointer shadow-xs"
                        >
                          Reject
                        </button>
                      )}
                      {req.status === 'Approved' && (
                        <button
                          type="button"
                          onClick={() => handleCompleteAndSettleOthers(req)}
                          className="ml-auto px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                        >
                          Mark Completed &amp; Settle ({config.others.commissionPct}% EATS Cut)
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Modal: View Detail */}
      {detailReq && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-extrabold text-slate-950">
                Request Detail · {detailReq.id}
              </h4>
              <button
                type="button"
                onClick={() => setDetailReq(null)}
                className="px-2.5 py-1 rounded bg-slate-100 font-bold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="space-y-2">
              <div>
                <span className="font-bold text-slate-500 block">Service Name:</span>
                <span className="text-sm font-extrabold text-slate-950">{detailReq.serviceName}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 block">Work Details:</span>
                <p className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-800 whitespace-pre-wrap">
                  {detailReq.details}
                </p>
              </div>
              {detailReq.photoUrl && (
                <div>
                  <span className="font-bold text-slate-500 block mb-1">Uploaded Photo:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setZoomModal({ url: detailReq.photoUrl!, title: detailReq.serviceName })
                    }
                    className="w-full h-44 rounded-lg overflow-hidden border border-slate-300 cursor-zoom-in"
                  >
                    <img
                      src={detailReq.photoUrl}
                      alt={detailReq.serviceName}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="bg-slate-50 rounded-lg p-2 border border-slate-200">
                  <span className="text-slate-500 block">Customer Budget</span>
                  <span className="font-extrabold text-slate-950">AED {detailReq.budgetAed}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-2 border border-slate-200">
                  <span className="text-slate-500 block">Final Approved Price</span>
                  <span className="font-extrabold text-blue-700">
                    {detailReq.finalPriceAed ? `AED ${detailReq.finalPriceAed}` : 'Not set yet'}
                  </span>
                </div>
              </div>
              <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200 space-y-1">
                <div>
                  <span className="font-bold text-slate-600">Customer:</span> {detailReq.customerName} ({detailReq.customerPhone})
                </div>
                <div>
                  <span className="font-bold text-slate-600">Schedule:</span> {detailReq.preferredDate} · {detailReq.preferredTime}
                </div>
                <div>
                  <span className="font-bold text-slate-600">Location:</span> {detailReq.locationLabel}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Set Price + Assign Worker (TEAL) */}
      {setPriceReq && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSetPriceAndWorker}
            className="w-full max-w-md rounded-2xl bg-white border-2 border-teal-500 shadow-xl p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-extrabold text-slate-950">
                Set Price + Assign Worker · {setPriceReq.id}
              </h4>
              <button
                type="button"
                onClick={() => setSetPriceReq(null)}
                className="px-2.5 py-1 rounded bg-slate-100 font-bold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
              <div className="font-bold text-slate-900">{setPriceReq.serviceName}</div>
              <div className="text-slate-600">Customer Budget: AED {setPriceReq.budgetAed}</div>
            </div>

            <label className="block space-y-1">
              <span className="font-bold text-slate-800 block">Final Price (AED) *</span>
              <input
                type="number"
                min="1"
                required
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-extrabold text-slate-950"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-bold text-slate-800 block">Assign Worker *</span>
              <select
                value={workerIdInput}
                onChange={(e) => setWorkerIdInput(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-950"
              >
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} · {w.trade}
                  </option>
                ))}
              </select>
            </label>

            {Number(priceInput) > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 space-y-1">
                <div className="text-[10px] font-extrabold uppercase text-amber-900">
                  Admin-Only Commission Preview ({config.others.commissionPct}%)
                </div>
                {(() => {
                  const split = calculateCommissionSplit(
                    Number(priceInput) || 0,
                    config.others.commissionPct,
                  );
                  return (
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-slate-900">Total: AED {split.totalAmount}</span>
                      <span className="text-blue-700">EATS: AED {split.eatsCommissionAmount}</span>
                      <span className="text-emerald-700">
                        Worker: AED {split.partnerEarningAmount}
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSetPriceReq(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-extrabold cursor-pointer"
              >
                Save Price &amp; Worker
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Reject with Reason (RED) */}
      {rejectReq && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md rounded-2xl bg-white border-2 border-red-400 shadow-xl p-5 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h4 className="text-sm font-extrabold text-red-700">
                Reject Request · {rejectReq.id}
              </h4>
              <button
                type="button"
                onClick={() => setRejectReq(null)}
                className="px-2.5 py-1 rounded bg-slate-100 font-bold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
            <label className="block space-y-1">
              <span className="font-bold text-slate-800 block">Rejection Reason *</span>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Write why this request is rejected..."
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectReq(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white font-extrabold cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {zoomModal && (
        <FullScreenPhotoZoomModal
          photoUrl={zoomModal.url}
          title={zoomModal.title}
          onClose={() => setZoomModal(null)}
        />
      )}
    </div>
  );
}
