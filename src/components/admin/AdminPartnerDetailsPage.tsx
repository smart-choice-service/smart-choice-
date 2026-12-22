import React, { useEffect, useMemo, useState } from 'react';
import { ALL_COUNTRIES, findCountryByCode, getCurrencyMeta } from '../../data/countriesData';
import {
  type AdminProviderRecord,
  type AdminStaffAccount,
  type PartnerCommissionConfig,
  savePartnerCommissionFromAdmin,
  type SuperAdminPanelState,
  updateSuperAdminState,
} from '../../utils/adminPanelStore';
import {
  formatAmountForCountry,
  formatPhoneWithCountryCode,
  resolveCountryMeta,
} from '../../utils/countryMatching';
import {
  type PartnerAccount,
  type PartnerRegistrationProfile,
  updatePartnerAccountFromAdmin,
} from '../../utils/authStorage';
import { createSevenDayWindow } from '../../utils/newBusinessPromo';
import {
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
  normalizeDocPhotoUrl,
} from '../../utils/partnerDocumentsFirebase';
import { patchPartnerApprovalOnServer, syncPartnerAccountToServer } from '../../utils/realtimeOrderSync';
import {
  markCompanyCommissionPaid,
  type ServiceFinanceOrderRecord,
  type ServiceFinanceState,
} from '../../utils/serviceFinanceStore';
import { getDeliveryBoyStoreState } from '../../utils/deliveryBoyStore';
import { buildAdminPartnerCompanyCommissionSummary } from '../../utils/companyCommissionLedger';
import type { TaxiRideRecord } from '../../utils/taxiAdminStore';
import { AdminPartnerCompanyCommissionSection } from '../CompanyCommissionDueSection';
import { CountryFlagBadge } from '../CountryFlagBadge';
import {
  LocationPinCard,
  resolveEntityCoords,
  useGoogleMapsClientConfig,
} from '../GoogleMapsWidgets';
import {
  type FullSizePhotoPayload,
  PartnerDocumentsSection,
} from './PartnerDocumentsSection';
import { resolvePartnerIdAccountInfo } from '../../utils/partnerIdAccount';
import { PartnerIdAccountCard } from '../PartnerIdAccountCard';

export type PartnerServiceCategoryKey =
  | 'eats'
  | 'mart'
  | 'marketplace'
  | 'drive'
  | 'homeservices'
  | 'spa'
  | 'taxi'
  | 'delivery';

export const PARTNER_MANAGEMENT_SERVICE_META: Array<{
  key: PartnerServiceCategoryKey;
  label: string;
  shortLabel: string;
  icon: string;
}> = [
  { key: 'eats', label: 'EATS', shortLabel: 'EATS', icon: 'restaurant' },
  { key: 'mart', label: 'MART', shortLabel: 'MART', icon: 'shopping_cart' },
  { key: 'spa', label: 'SPA CENTER', shortLabel: 'SPA CENTER', icon: 'spa' },
  { key: 'marketplace', label: 'MARKETPLACE', shortLabel: 'MARKETPLACE', icon: 'storefront' },
  { key: 'taxi', label: 'TAXI SERVICE', shortLabel: 'TAXI SERVICE', icon: 'local_taxi' },
  { key: 'delivery', label: 'DELIVERY BOY', shortLabel: 'DELIVERY BOY', icon: 'two_wheeler' },
  { key: 'homeservices', label: 'HOME SERVICE', shortLabel: 'HOME SERVICE', icon: 'home_repair_service' },
  { key: 'drive', label: 'SMART DRIVE', shortLabel: 'SMART DRIVE', icon: 'directions_car' },
];

export function classifyPartnerServiceKey(prov: AdminProviderRecord): PartnerServiceCategoryKey {
  if (prov.originalServiceId === 'taxi' || Boolean(prov.registrationProfile?.taxiDetails)) {
    return 'taxi';
  }
  if (
    prov.originalServiceId === 'delivery' ||
    prov.serviceId === 'delivery' ||
    Boolean(prov.registrationProfile?.deliveryDetails)
  ) {
    return 'delivery';
  }
  const sid = (prov.serviceId || '').toLowerCase();
  if (
    sid === 'eats' ||
    sid === 'mart' ||
    sid === 'marketplace' ||
    sid === 'drive' ||
    sid === 'homeservices' ||
    sid === 'spa'
  ) {
    return sid;
  }
  return 'eats';
}

export function getPartnerServiceDisplayLabel(key: PartnerServiceCategoryKey): string {
  return PARTNER_MANAGEMENT_SERVICE_META.find((m) => m.key === key)?.label || key.toUpperCase();
}

export interface PartnerDeliverySummary {
  total: number;
  active: number;
  completed: number;
  cancelled: number;
  matchedOrders: Array<{
    id: string;
    customerName: string;
    summary: string;
    amount: number;
    status: 'active' | 'completed' | 'cancelled';
    statusLabel: string;
    paymentMethod: string;
    createdAt: string;
  }>;
}

export function computePartnerDeliverySummary(
  prov: AdminProviderRecord,
  serviceKey: PartnerServiceCategoryKey,
  finance: ServiceFinanceState,
  panel: SuperAdminPanelState,
  taxiRides: TaxiRideRecord[]
): PartnerDeliverySummary {
  const norm = (v?: string) => (v || '').trim().toLowerCase();
  const targetName = norm(prov.name);
  const matchedOrders: PartnerDeliverySummary['matchedOrders'] = [];
  const seenIds = new Set<string>();

  if (serviceKey === 'taxi') {
    for (const r of taxiRides) {
      const samePartner =
        (targetName && norm(r.captainName) === targetName) ||
        (prov.plateNumber && norm(r.plateNumber) === norm(prov.plateNumber)) ||
        (prov.contactNumber &&
          norm(r.captainPhone).replace(/\D/g, '') &&
          norm(r.captainPhone).replace(/\D/g, '') === norm(prov.contactNumber).replace(/\D/g, ''));
      if (!samePartner) continue;
      seenIds.add(r.id);
      const status: 'active' | 'completed' | 'cancelled' =
        r.status === 'completed'
          ? 'completed'
          : r.status === 'cancelled'
            ? 'cancelled'
            : 'active';
      matchedOrders.push({
        id: r.id,
        customerName: r.riderName || 'Passenger',
        summary: `${r.pickup} -> ${r.dropoff}`,
        amount: Number(r.totalAed ?? 0),
        status,
        statusLabel: r.status.replace(/_/g, ' ').toUpperCase(),
        paymentMethod: r.paymentMethod || 'Cash',
        createdAt: r.createdAt || '—',
      });
    }
  }

  if (serviceKey === 'delivery') {
    const dState = getDeliveryBoyStoreState();
    for (const dOrd of Object.values(dState.dispatchOrders || {})) {
      if (seenIds.has(dOrd.id)) continue;
      const matchesRider =
        dOrd.assignedRiderId === prov.id ||
        (targetName && norm(dOrd.assignedRiderName) === targetName);
      if (!matchesRider) continue;
      seenIds.add(dOrd.id);
      const isCancelled = dOrd.stage === 'cancelled';
      const isCompleted = dOrd.stage === 'delivered';
      matchedOrders.push({
        id: dOrd.id,
        customerName: dOrd.customerName || 'Customer',
        summary: `${dOrd.storeName || dOrd.sourceServiceId.toUpperCase()} -> ${dOrd.customerAddress || 'Dropoff'}`,
        amount: Number(dOrd.riderEarningAmount ?? dOrd.deliveryCharge ?? dOrd.orderTotal ?? 0),
        status: isCancelled ? 'cancelled' : isCompleted ? 'completed' : 'active',
        statusLabel: (dOrd.stage || 'active').replace(/_/g, ' ').toUpperCase(),
        paymentMethod: dOrd.paymentMethod || 'Cash',
        createdAt: dOrd.createdAt || '—',
      });
    }
  }

  for (const ord of finance.orders as ServiceFinanceOrderRecord[]) {
    if (seenIds.has(ord.id)) continue;
    const isOrderTaxi =
      ord.rawServiceId === 'taxi' || ord.serviceId === 'drive';
    const isOrderDelivery =
      ord.rawServiceId === 'delivery' || Boolean(ord.assignedRiderId);
    const matchesService =
      serviceKey === 'taxi'
        ? isOrderTaxi
        : serviceKey === 'delivery'
          ? isOrderDelivery
          : ord.serviceId === serviceKey && ord.rawServiceId !== 'taxi';
    const matchesPartner =
      ord.partnerId === prov.id ||
      ord.assignedRiderId === prov.id ||
      ord.sellerCustomerId === prov.id ||
      (matchesService && targetName && norm(ord.partnerName) === targetName);
    if (!matchesPartner) continue;
    seenIds.add(ord.id);

    const isCancelled =
      ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded';
    const isCompleted =
      !isCancelled &&
      (ord.bookingStatus === 'completed' || (ord.flowStageIndex ?? 0) >= 5);
    const status: 'active' | 'completed' | 'cancelled' = isCancelled
      ? 'cancelled'
      : isCompleted
        ? 'completed'
        : 'active';

    matchedOrders.push({
      id: ord.id,
      customerName: ord.customerName || 'Customer',
      summary: ord.summary || ord.category || 'Order',
      amount: Number(ord.amount ?? 0),
      status,
      statusLabel: isCancelled
        ? 'Cancelled'
        : isCompleted
          ? 'Completed'
          : ord.flowStageLabel || ord.bookingStatus || 'Active',
      paymentMethod: ord.paymentMethod || 'Card',
      createdAt: ord.createdAt || '—',
    });
  }

  if (serviceKey === 'drive') {
    for (const dr of panel.driveRides || []) {
      if (seenIds.has(dr.id)) continue;
      if (targetName && norm(dr.driverName) !== targetName) continue;
      seenIds.add(dr.id);
      const status: 'active' | 'completed' | 'cancelled' =
        dr.status === 'Completed'
          ? 'completed'
          : dr.status === 'Cancelled'
            ? 'cancelled'
            : 'active';
      matchedOrders.push({
        id: dr.id,
        customerName: dr.userName || 'Passenger',
        summary: `${dr.category}: ${dr.pickup} -> ${dr.drop}`,
        amount: Number(dr.fare ?? 0),
        status,
        statusLabel: dr.status,
        paymentMethod: dr.paymentMethod || 'Card',
        createdAt: 'Smart Drive',
      });
    }
  }

  if (matchedOrders.length > 0) {
    const active = matchedOrders.filter((o) => o.status === 'active').length;
    const completed = matchedOrders.filter((o) => o.status === 'completed').length;
    const cancelled = matchedOrders.filter((o) => o.status === 'cancelled').length;
    return {
      total: matchedOrders.length,
      active,
      completed,
      cancelled,
      matchedOrders,
    };
  }

  const fallbackTotal = Math.max(0, Number(prov.totalJobs ?? 0));
  const fallbackCancelled = Math.round(
    (fallbackTotal * Math.min(100, Math.max(0, Number(prov.cancelRatePct ?? 0)))) / 100
  );
  const fallbackActive = prov.onActiveJob ? 1 : 0;
  const fallbackCompleted = Math.max(0, fallbackTotal - fallbackCancelled - fallbackActive);

  return {
    total: fallbackTotal,
    active: fallbackActive,
    completed: fallbackCompleted,
    cancelled: fallbackCancelled,
    matchedOrders: [],
  };
}

export interface PartnerPaymentSummary {
  totalEarnings: number;
  pendingPayment: number;
  paidAmount: number;
  history: Array<{
    id: string;
    date: string;
    reference: string;
    method: string;
    paidAmount: number;
    remainingAmount: number;
    status: string;
    note: string;
  }>;
}

export function computePartnerPaymentSummary(
  prov: AdminProviderRecord,
  finance: ServiceFinanceState
): PartnerPaymentSummary {
  const norm = (v?: string) => (v || '').trim().toLowerCase();
  const targetName = norm(prov.name);

  const history: PartnerPaymentSummary['history'] = [];
  const seenIds = new Set<string>();

  for (const h of prov.payoutHistory || []) {
    seenIds.add(h.id);
    history.push({
      id: h.id,
      date: h.date || '—',
      reference: h.id,
      method: 'Admin Payout',
      paidAmount: Number(h.paidAmount ?? 0),
      remainingAmount: Number(h.remainingAmount ?? 0),
      status: Number(h.remainingAmount ?? 0) <= 0 ? 'Paid' : 'Partial',
      note: h.note || 'Partner payout record',
    });
  }

  for (const w of finance.withdrawals || []) {
    const samePartner =
      w.partnerId === prov.id ||
      (targetName && norm(w.partnerName) === targetName);
    if (!samePartner) continue;
    if (Array.isArray(w.paymentHistory) && w.paymentHistory.length > 0) {
      for (const ph of w.paymentHistory) {
        if (seenIds.has(ph.id)) continue;
        seenIds.add(ph.id);
        history.push({
          id: ph.id,
          date: ph.date || w.createdAt || '—',
          reference: w.id,
          method: `${w.destinationType} (${w.providerName})`,
          paidAmount: Number(ph.paidAmount ?? 0),
          remainingAmount: Number(ph.remainingAmount ?? 0),
          status: w.status,
          note: ph.note || w.accountDetail || 'Withdrawal settlement',
        });
      }
    } else if (!seenIds.has(w.id)) {
      seenIds.add(w.id);
      const paidVal =
        w.status === 'Paid to Bank'
          ? Number(w.paidAmount ?? w.amount ?? 0)
          : Number(w.paidAmount ?? 0);
      const remVal = Number(
        w.remainingAmount ?? Math.max(0, Number(w.amount ?? 0) - paidVal)
      );
      history.push({
        id: w.id,
        date: w.paidAt || w.createdAt || '—',
        reference: w.id,
        method: `${w.destinationType} (${w.providerName})`,
        paidAmount: paidVal,
        remainingAmount: remVal,
        status: w.status,
        note: w.accountDetail || 'Partner withdrawal request',
      });
    }
  }

  const matchedOrders = (finance.orders || []).filter(
    (ord) =>
      ord.partnerId === prov.id ||
      ord.sellerCustomerId === prov.id ||
      (targetName && norm(ord.partnerName) === targetName)
  );

  let orderTotalEarning = 0;
  let orderPaidAmount = 0;
  let orderPendingAmount = 0;

  for (const ord of matchedOrders) {
    if (ord.bookingStatus === 'cancelled' || ord.payoutStatus === 'Refunded') continue;
    const share = Number(ord.partnerEarningAmount ?? 0);
    const paidOnOrder =
      ord.payoutStatus === 'Paid to Bank'
        ? Number(ord.partnerPaidAmount ?? share)
        : Number(ord.partnerPaidAmount ?? 0);
    const pendingOnOrder = Math.max(
      0,
      Number(ord.partnerRemainingAmount ?? share - paidOnOrder)
    );
    orderTotalEarning += share;
    orderPaidAmount += paidOnOrder;
    orderPendingAmount += pendingOnOrder;

    for (const ph of ord.payoutPaymentHistory || []) {
      if (seenIds.has(ph.id)) continue;
      seenIds.add(ph.id);
      history.push({
        id: ph.id,
        date: ph.date || ord.createdAt || '—',
        reference: ord.id,
        method: ord.paymentMethod || 'Bank Transfer',
        paidAmount: Number(ph.paidAmount ?? 0),
        remainingAmount: Number(ph.remainingAmount ?? 0),
        status: ord.payoutStatus,
        note: ph.note || ord.summary || 'Order payout',
      });
    }
  }

  const provPaid = Number(prov.payoutPaidTotal ?? 0);
  const provPending = Number(prov.pendingPayout ?? 0);
  const provTotal = Number(prov.totalEarning ?? 0);

  const paidAmount = Math.max(provPaid, orderPaidAmount);
  const pendingPayment = Math.max(provPending, orderPendingAmount);
  const totalEarnings = Math.max(provTotal, orderTotalEarning, paidAmount + pendingPayment);

  return {
    totalEarnings,
    pendingPayment,
    paidAmount,
    history,
  };
}

const REJECT_REASON_PRESETS = [
  'Blurry or unreadable ID / CNIC photo',
  'Trade / Shop License missing or expired',
  'Food Safety Certificate is mandatory in UAE',
  'Shop Outside / Inside photos do not match address',
  'Driving License or Vehicle Mulkiya is unclear',
  'Mobile number or account details could not be verified',
];

interface AdminPartnerDetailsPageProps {
  partner: AdminProviderRecord;
  partnerAccount?: PartnerAccount;
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  finance: ServiceFinanceState;
  taxiRides: TaxiRideRecord[];
  commissionConfig: PartnerCommissionConfig | null;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export const AdminPartnerDetailsPage: React.FC<AdminPartnerDetailsPageProps> = ({
  partner,
  partnerAccount,
  panel,
  activeStaff,
  finance,
  taxiRides,
  commissionConfig,
  onBack,
  onNotify,
}) => {
  const { apiKey, quotaExceeded } = useGoogleMapsClientConfig();

  const serviceKey = classifyPartnerServiceKey(partner);
  const serviceLabel = getPartnerServiceDisplayLabel(serviceKey);
  const [hydratedRp, setHydratedRp] = useState<PartnerRegistrationProfile | undefined>(undefined);
  useEffect(() => {
    setHydratedRp(undefined);
  }, [partner.id]);
  const rp = hydratedRp ?? partner.registrationProfile ?? partnerAccount?.registrationProfile;

  const resolvedMeta = resolveCountryMeta({
    countryCode: partner.countryCode || rp?.countryCode || partnerAccount?.countryCode,
    currency: partnerAccount?.currency,
    mobile: partner.contactNumber || partnerAccount?.mobile,
    city: partner.city || rp?.city,
    area: partner.area || rp?.area,
  });
  const partnerCountryCode = resolvedMeta.code;
  const countryMeta = findCountryByCode(partnerCountryCode);
  const currencyMeta = getCurrencyMeta(resolvedMeta.currency);
  const formatPartnerMoney = (amt: number) => formatAmountForCountry(amt, resolvedMeta.currency);

  // Lightbox state for gallery photos & avatar
  const [lightbox, setLightbox] = useState<FullSizePhotoPayload | null>(null);
  const [zoomScale, setZoomScale] = useState(1);

  // Approve / Reject / Block / More Docs state
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReasonInput, setRejectReasonInput] = useState(partner.rejectReason || '');
  const [showMoreDocsBox, setShowMoreDocsBox] = useState(false);
  const [moreDocsNoteInput, setMoreDocsNoteInput] = useState(partner.moreDocsRequestNote || '');

  // Commission state (separated % and Fixed Amount)
  const currentPct = Number(
    commissionConfig?.commissionPct ?? partner.commissionPct ?? 0
  );
  const currentFixed = Number(
    commissionConfig?.commissionFixedAmount ?? partner.commissionFixedAmount ?? 0
  );
  const commissionHistory =
    commissionConfig?.history || partner.commissionHistory || [];

  const [commPctInput, setCommPctInput] = useState<string>(String(currentPct));
  const [commFixedInput, setCommFixedInput] = useState<string>(String(currentFixed));
  const [commNoteInput, setCommNoteInput] = useState<string>('');

  // Edit Partner Data state
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(partner.name);
  const [editMobile, setEditMobile] = useState(partner.contactNumber || partnerAccount?.mobile || '');
  const [editEmail, setEditEmail] = useState(partner.email || rp?.email || partnerAccount?.email || '');
  const [editCountryCode, setEditCountryCode] = useState(partnerCountryCode);
  const [editCity, setEditCity] = useState(partner.city || rp?.city || '');
  const [editArea, setEditArea] = useState(partner.area || rp?.area || '');
  const [editFullAddress, setEditFullAddress] = useState(
    rp?.fullAddress ||
      rp?.shopAddress ||
      rp?.eatsDetails?.address ||
      rp?.martDetails?.address ||
      rp?.spaDetails?.address ||
      rp?.marketplaceDetails?.shopAddress ||
      ''
  );
  const [editIdNumber, setEditIdNumber] = useState(
    rp?.idNumber || partnerAccount?.vehicleDetails?.idNumber || ''
  );
  const [editIdExpiry, setEditIdExpiry] = useState(rp?.idExpiryDate || '');
  const [editNationality, setEditNationality] = useState(rp?.nationality || '');
  const [editBusinessName, setEditBusinessName] = useState(
    rp?.businessName ||
      rp?.eatsDetails?.restaurantName ||
      rp?.martDetails?.storeName ||
      rp?.spaDetails?.spaName ||
      rp?.marketplaceDetails?.shopName ||
      ''
  );
  const [editOpenTime, setEditOpenTime] = useState(
    rp?.eatsDetails?.openTime ||
      rp?.martDetails?.openTime ||
      rp?.spaDetails?.openTime ||
      rp?.workingHours?.openTime ||
      '09:00 AM'
  );
  const [editCloseTime, setEditCloseTime] = useState(
    rp?.eatsDetails?.closeTime ||
      rp?.martDetails?.closeTime ||
      rp?.spaDetails?.closeTime ||
      rp?.workingHours?.closeTime ||
      '11:00 PM'
  );
  const [editRadiusKm, setEditRadiusKm] = useState(
    String(partner.deliveryRadiusKm ?? rp?.eatsDetails?.deliveryRadiusKm ?? 10)
  );
  const [editTradeLicenseNumber, setEditTradeLicenseNumber] = useState(
    rp?.tradeLicenseNumber ||
      rp?.eatsDetails?.tradeLicenseNumber ||
      rp?.martDetails?.tradeLicenseNumber ||
      rp?.spaDetails?.tradeLicenseNumber ||
      rp?.marketplaceDetails?.tradeLicenseNumber ||
      ''
  );
  const [editTradeLicenseExpiry, setEditTradeLicenseExpiry] = useState(
    rp?.tradeLicenseExpiryDate ||
      rp?.eatsDetails?.tradeLicenseExpiryDate ||
      rp?.martDetails?.tradeLicenseExpiryDate ||
      rp?.spaDetails?.tradeLicenseExpiryDate ||
      rp?.marketplaceDetails?.tradeLicenseExpiryDate ||
      ''
  );
  // Vehicle & Driving fields (Smart Drive / Taxi Service)
  const [editVehicleType, setEditVehicleType] = useState(
    rp?.driveDetails?.vehicleType || partnerAccount?.vehicleDetails?.vehicleType || ''
  );
  const [editCarCompany, setEditCarCompany] = useState(
    rp?.driveDetails?.carCompany || rp?.taxiDetails?.carCompany || ''
  );
  const [editVehicleModel, setEditVehicleModel] = useState(
    partner.vehicleModel || rp?.driveDetails?.carModel || rp?.taxiDetails?.carModel || ''
  );
  const [editVehicleColor, setEditVehicleColor] = useState(
    partner.vehicleColor || rp?.driveDetails?.carColor || rp?.taxiDetails?.carColor || ''
  );
  const [editCarYear, setEditCarYear] = useState(
    rp?.driveDetails?.carYear || rp?.taxiDetails?.carYear || ''
  );
  const [editPlateNumber, setEditPlateNumber] = useState(
    partner.plateNumber ||
      rp?.driveDetails?.plateNumber ||
      rp?.taxiDetails?.plateNumber ||
      partnerAccount?.vehicleDetails?.vehicleNumberPlate ||
      ''
  );
  const [editDrivingLicenseNumber, setEditDrivingLicenseNumber] = useState(
    partner.licenseNumber ||
      rp?.driveDetails?.drivingLicenseNumber ||
      rp?.taxiDetails?.drivingLicenseNumber ||
      ''
  );
  const [editDrivingLicenseExpiry, setEditDrivingLicenseExpiry] = useState(
    rp?.driveDetails?.drivingLicenseExpiryDate || rp?.taxiDetails?.drivingLicenseExpiryDate || ''
  );
  const [editTaxiMeterNumber, setEditTaxiMeterNumber] = useState(
    rp?.taxiDetails?.taxiMeterDetails?.meterNumber || ''
  );
  // Home service / Spa fields
  const [editSkills, setEditSkills] = useState(
    partner.skill || rp?.homeServiceDetails?.skills?.join(', ') || ''
  );
  const [editExperienceYears, setEditExperienceYears] = useState(
    rp?.homeServiceDetails?.experienceYears || ''
  );
  const [editVisitCharge, setEditVisitCharge] = useState(
    String(rp?.homeServiceDetails?.visitCharge ?? '')
  );
  const [editPerHourCharge, setEditPerHourCharge] = useState(
    String(rp?.homeServiceDetails?.perHourCharge ?? '')
  );
  const [editSpaGenderType, setEditSpaGenderType] = useState<
    'Ladies Only' | 'Gents Only' | 'Both'
  >(rp?.spaDetails?.genderType || 'Both');
  // Bank & Mobile Pay
  const [editBankName, setEditBankName] = useState(rp?.bankDetails?.bankName || '');
  const [editAccountHolder, setEditAccountHolder] = useState(
    rp?.bankDetails?.accountHolderName || ''
  );
  const [editAccountNumber, setEditAccountNumber] = useState(rp?.bankDetails?.accountNumber || '');
  const [editIban, setEditIban] = useState(rp?.bankDetails?.iban || '');
  const [editMobilePayMethod, setEditMobilePayMethod] = useState(rp?.mobilePaymentMethod || '');
  const [editMobilePayNumber, setEditMobilePayNumber] = useState(rp?.mobilePaymentNumber || '');

  // Reset form values whenever partner ID changes
  useEffect(() => {
    setIsEditing(false);
    setShowRejectBox(false);
    setShowMoreDocsBox(false);
    setRejectReasonInput(partner.rejectReason || '');
    setMoreDocsNoteInput(partner.moreDocsRequestNote || '');
    setCommPctInput(String(Number(commissionConfig?.commissionPct ?? partner.commissionPct ?? 0)));
    setCommFixedInput(
      String(Number(commissionConfig?.commissionFixedAmount ?? partner.commissionFixedAmount ?? 0))
    );
    setCommNoteInput('');

    const curRp = partner.registrationProfile ?? partnerAccount?.registrationProfile;
    setEditName(partner.name);
    setEditMobile(partner.contactNumber || partnerAccount?.mobile || '');
    setEditEmail(partner.email || curRp?.email || partnerAccount?.email || '');
    setEditCountryCode(
      (partner.countryCode || curRp?.countryCode || partnerAccount?.countryCode || 'AE').toUpperCase()
    );
    setEditCity(partner.city || curRp?.city || '');
    setEditArea(partner.area || curRp?.area || '');
    setEditFullAddress(
      curRp?.fullAddress ||
        curRp?.shopAddress ||
        curRp?.eatsDetails?.address ||
        curRp?.martDetails?.address ||
        curRp?.spaDetails?.address ||
        curRp?.marketplaceDetails?.shopAddress ||
        ''
    );
    setEditIdNumber(curRp?.idNumber || partnerAccount?.vehicleDetails?.idNumber || '');
    setEditIdExpiry(curRp?.idExpiryDate || '');
    setEditNationality(curRp?.nationality || '');
    setEditBusinessName(
      curRp?.businessName ||
        curRp?.eatsDetails?.restaurantName ||
        curRp?.martDetails?.storeName ||
        curRp?.spaDetails?.spaName ||
        curRp?.marketplaceDetails?.shopName ||
        ''
    );
    setEditOpenTime(
      curRp?.eatsDetails?.openTime ||
        curRp?.martDetails?.openTime ||
        curRp?.spaDetails?.openTime ||
        curRp?.workingHours?.openTime ||
        '09:00 AM'
    );
    setEditCloseTime(
      curRp?.eatsDetails?.closeTime ||
        curRp?.martDetails?.closeTime ||
        curRp?.spaDetails?.closeTime ||
        curRp?.workingHours?.closeTime ||
        '11:00 PM'
    );
    setEditRadiusKm(String(partner.deliveryRadiusKm ?? curRp?.eatsDetails?.deliveryRadiusKm ?? 10));
    setEditTradeLicenseNumber(
      curRp?.tradeLicenseNumber ||
        curRp?.eatsDetails?.tradeLicenseNumber ||
        curRp?.martDetails?.tradeLicenseNumber ||
        curRp?.spaDetails?.tradeLicenseNumber ||
        curRp?.marketplaceDetails?.tradeLicenseNumber ||
        ''
    );
    setEditTradeLicenseExpiry(
      curRp?.tradeLicenseExpiryDate ||
        curRp?.eatsDetails?.tradeLicenseExpiryDate ||
        curRp?.martDetails?.tradeLicenseExpiryDate ||
        curRp?.spaDetails?.tradeLicenseExpiryDate ||
        curRp?.marketplaceDetails?.tradeLicenseExpiryDate ||
        ''
    );
    setEditVehicleType(
      curRp?.driveDetails?.vehicleType || partnerAccount?.vehicleDetails?.vehicleType || ''
    );
    setEditCarCompany(curRp?.driveDetails?.carCompany || curRp?.taxiDetails?.carCompany || '');
    setEditVehicleModel(
      partner.vehicleModel || curRp?.driveDetails?.carModel || curRp?.taxiDetails?.carModel || ''
    );
    setEditVehicleColor(
      partner.vehicleColor || curRp?.driveDetails?.carColor || curRp?.taxiDetails?.carColor || ''
    );
    setEditCarYear(curRp?.driveDetails?.carYear || curRp?.taxiDetails?.carYear || '');
    setEditPlateNumber(
      partner.plateNumber ||
        curRp?.driveDetails?.plateNumber ||
        curRp?.taxiDetails?.plateNumber ||
        partnerAccount?.vehicleDetails?.vehicleNumberPlate ||
        ''
    );
    setEditDrivingLicenseNumber(
      partner.licenseNumber ||
        curRp?.driveDetails?.drivingLicenseNumber ||
        curRp?.taxiDetails?.drivingLicenseNumber ||
        ''
    );
    setEditDrivingLicenseExpiry(
      curRp?.driveDetails?.drivingLicenseExpiryDate ||
        curRp?.taxiDetails?.drivingLicenseExpiryDate ||
        ''
    );
    setEditTaxiMeterNumber(curRp?.taxiDetails?.taxiMeterDetails?.meterNumber || '');
    setEditSkills(partner.skill || curRp?.homeServiceDetails?.skills?.join(', ') || '');
    setEditExperienceYears(curRp?.homeServiceDetails?.experienceYears || '');
    setEditVisitCharge(String(curRp?.homeServiceDetails?.visitCharge ?? ''));
    setEditPerHourCharge(String(curRp?.homeServiceDetails?.perHourCharge ?? ''));
    setEditSpaGenderType(curRp?.spaDetails?.genderType || 'Both');
    setEditBankName(curRp?.bankDetails?.bankName || '');
    setEditAccountHolder(curRp?.bankDetails?.accountHolderName || '');
    setEditAccountNumber(curRp?.bankDetails?.accountNumber || '');
    setEditIban(curRp?.bankDetails?.iban || '');
    setEditMobilePayMethod(curRp?.mobilePaymentMethod || '');
    setEditMobilePayNumber(curRp?.mobilePaymentNumber || '');
  }, [partner.id]);

  useEffect(() => {
    if (isEditing) return;
    setEditBankName(rp?.bankDetails?.bankName || '');
    setEditAccountHolder(rp?.bankDetails?.accountHolderName || '');
    setEditAccountNumber(rp?.bankDetails?.accountNumber || '');
    setEditIban(rp?.bankDetails?.iban || '');
    setEditMobilePayMethod(rp?.mobilePaymentMethod || '');
    setEditMobilePayNumber(rp?.mobilePaymentNumber || '');
  }, [
    isEditing,
    rp?.bankDetails?.bankName,
    rp?.bankDetails?.accountHolderName,
    rp?.bankDetails?.accountNumber,
    rp?.bankDetails?.iban,
    rp?.mobilePaymentMethod,
    rp?.mobilePaymentNumber,
  ]);

  const deliveryStats = useMemo(
    () => computePartnerDeliverySummary(partner, serviceKey, finance, panel, taxiRides),
    [partner, serviceKey, finance, panel, taxiRides]
  );

  const paymentStats = useMemo(
    () => computePartnerPaymentSummary(partner, finance),
    [partner, finance]
  );

  // Collect ALL uploaded photos across every service photo field & gallery
  const uploadedGalleryPhotos = useMemo(() => {
    const list: Array<{ key: string; title: string; category: string; src: string; path?: string }> = [];
    const seenUrls = new Set<string>();
    const addPhoto = (key: string, title: string, category: string, url?: string, path?: string) => {
      const clean = normalizeDocPhotoUrl(url, serviceKey);
      if (!clean || isDummyOrMissingPhotoUrl(clean) || seenUrls.has(clean)) return;
      seenUrls.add(clean);
      list.push({ key, title, category, src: clean, path });
    };

    addPhoto('avatar', 'Profile / Live Selfie', 'Identity', rp?.selfiePhoto?.firebaseUrl || rp?.selfiePhoto?.url || partner.photoUrl, rp?.selfiePhoto?.storagePath || rp?.selfiePhoto?.filePath);
    addPhoto('passport', 'Passport Photo', 'Identity', rp?.passportPhoto?.firebaseUrl || rp?.passportPhoto?.url, rp?.passportPhoto?.storagePath || rp?.passportPhoto?.filePath);
    addPhoto('id-front', 'ID / CNIC Front', 'Identity', rp?.idFrontPhoto?.firebaseUrl || rp?.idFrontPhoto?.url, rp?.idFrontPhoto?.filePath);
    addPhoto('id-back', 'ID / CNIC Back', 'Identity', rp?.idBackPhoto?.firebaseUrl || rp?.idBackPhoto?.url, rp?.idBackPhoto?.filePath);
    addPhoto('trade-common', 'Trade / Business License', 'License', rp?.tradeLicensePhoto?.firebaseUrl || rp?.tradeLicensePhoto?.url, rp?.tradeLicensePhoto?.filePath);

    if (rp?.eatsDetails) {
      const e = rp.eatsDetails;
      addPhoto('eats-logo', 'Restaurant Logo', 'Shop Photo', e.logo?.firebaseUrl || e.logo?.url, e.logo?.filePath);
      addPhoto('eats-front', 'Shop Outside / Front', 'Shop Photo', e.frontPhoto?.firebaseUrl || e.frontPhoto?.url, e.frontPhoto?.filePath);
      addPhoto('eats-kitchen', 'Shop Inside / Kitchen', 'Shop Photo', e.kitchenPhoto?.firebaseUrl || e.kitchenPhoto?.url, e.kitchenPhoto?.filePath);
      (e.shopOutsidePhotos || []).forEach((p, idx) => addPhoto(`eats-out-${idx}`, `Shop Outside Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
      (e.shopInsidePhotos || []).forEach((p, idx) => addPhoto(`eats-in-${idx}`, `Shop Inside Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
      (e.photos || []).forEach((p, idx) => addPhoto(`eats-gal-${idx}`, `Shop Gallery Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
      addPhoto('eats-trade', 'Shop Trade License', 'License', e.tradeLicensePhoto?.firebaseUrl || e.tradeLicensePhoto?.url, e.tradeLicensePhoto?.filePath);
      addPhoto('eats-food', 'Food Safety Certificate', 'Food Safety', e.foodLicensePhoto?.firebaseUrl || e.foodLicensePhoto?.url, e.foodLicensePhoto?.filePath);
      addPhoto('eats-rider-dl', 'Rider / Driving License', 'Delivery Doc', e.riderLicensePhoto?.firebaseUrl || e.riderLicensePhoto?.url, e.riderLicensePhoto?.filePath);
      addPhoto('eats-bike', 'Bike Papers / Registration', 'Delivery Doc', e.bikePapersPhoto?.firebaseUrl || e.bikePapersPhoto?.url, e.bikePapersPhoto?.filePath);
    }

    if (rp?.martDetails) {
      const m = rp.martDetails;
      addPhoto('mart-logo', 'Store Logo', 'Shop Photo', m.logo?.firebaseUrl || m.logo?.url, m.logo?.filePath);
      addPhoto('mart-front', 'Store Outside / Front', 'Shop Photo', m.storeFrontPhoto?.firebaseUrl || m.storeFrontPhoto?.url, m.storeFrontPhoto?.filePath);
      addPhoto('mart-inside', 'Store Inside', 'Shop Photo', m.storeInsidePhoto?.firebaseUrl || m.storeInsidePhoto?.url, m.storeInsidePhoto?.filePath);
      (m.photos || []).forEach((p, idx) => addPhoto(`mart-gal-${idx}`, `Store Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
      addPhoto('mart-trade', 'Store Trade License', 'License', m.tradeLicensePhoto?.firebaseUrl || m.tradeLicensePhoto?.url, m.tradeLicensePhoto?.filePath);
      addPhoto('mart-food', 'Food Safety Certificate', 'Food Safety', m.foodLicensePhoto?.firebaseUrl || m.foodLicensePhoto?.url, m.foodLicensePhoto?.filePath);
      addPhoto('mart-rider-dl', 'Rider / Driving License', 'Delivery Doc', m.riderLicensePhoto?.firebaseUrl || m.riderLicensePhoto?.url, m.riderLicensePhoto?.filePath);
      addPhoto('mart-bike', 'Bike Papers / Registration', 'Delivery Doc', m.bikePapersPhoto?.firebaseUrl || m.bikePapersPhoto?.url, m.bikePapersPhoto?.filePath);
    }

    if (rp?.marketplaceDetails) {
      const mk = rp.marketplaceDetails;
      addPhoto('mkt-logo', 'Shop Logo', 'Shop Photo', mk.logo?.firebaseUrl || mk.logo?.url, mk.logo?.filePath);
      (mk.photos || []).forEach((p, idx) => addPhoto(`mkt-gal-${idx}`, `Shop / Warehouse Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
      addPhoto('mkt-trade', 'Marketplace Trade License', 'License', mk.tradeLicensePhoto?.firebaseUrl || mk.tradeLicensePhoto?.url, mk.tradeLicensePhoto?.filePath);
    }

    if (rp?.spaDetails) {
      const sp = rp.spaDetails;
      addPhoto('spa-trade', 'Spa / Salon Trade License', 'License', sp.tradeLicensePhoto?.firebaseUrl || sp.tradeLicensePhoto?.url, sp.tradeLicensePhoto?.filePath);
      (sp.outsidePhotos || []).forEach((p, idx) => addPhoto(`spa-out-${idx}`, `Spa Outside Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
      (sp.insidePhotos || []).forEach((p, idx) => addPhoto(`spa-in-${idx}`, `Spa Inside Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
      (sp.photos || []).forEach((p, idx) => addPhoto(`spa-gal-${idx}`, `Spa Gallery Photo ${idx + 1}`, 'Shop Photo', p?.firebaseUrl || p?.url, p?.filePath));
    }

    if (rp?.homeServiceDetails) {
      const hs = rp.homeServiceDetails;
      addPhoto('hs-personal', 'Technician Personal Photo', 'Identity', hs.personalPhoto?.firebaseUrl || hs.personalPhoto?.url, hs.personalPhoto?.filePath);
      addPhoto('hs-tools', 'Tools Kit Photo', 'Work & Tools', hs.toolsPhoto?.firebaseUrl || hs.toolsPhoto?.url, hs.toolsPhoto?.filePath);
      (hs.workPhotos || []).forEach((p, idx) => addPhoto(`hs-work-${idx}`, `Previous Work Photo ${idx + 1}`, 'Work & Tools', p?.firebaseUrl || p?.url, p?.filePath));
    }

    if (rp?.driveDetails) {
      const d = rp.driveDetails;
      addPhoto('drv-dl-f', 'Driving License Front', 'Rider / Driving', d.drivingLicenseFrontPhoto?.firebaseUrl || d.drivingLicenseFrontPhoto?.url, d.drivingLicenseFrontPhoto?.filePath);
      addPhoto('drv-dl-b', 'Driving License Back', 'Rider / Driving', d.drivingLicenseBackPhoto?.firebaseUrl || d.drivingLicenseBackPhoto?.url, d.drivingLicenseBackPhoto?.filePath);
      addPhoto('drv-mul-f', 'Mulkiya / Registration Front', 'Vehicle Doc', d.mulkiyaFrontPhoto?.firebaseUrl || d.mulkiyaFrontPhoto?.url, d.mulkiyaFrontPhoto?.filePath);
      addPhoto('drv-mul-b', 'Mulkiya / Registration Back', 'Vehicle Doc', d.mulkiyaBackPhoto?.firebaseUrl || d.mulkiyaBackPhoto?.url, d.mulkiyaBackPhoto?.filePath);
      addPhoto('drv-selfie-car', 'Selfie With Vehicle', 'Identity', d.selfieWithCarPhoto?.firebaseUrl || d.selfieWithCarPhoto?.url, d.selfieWithCarPhoto?.filePath);
      addPhoto('drv-veh-f', 'Vehicle Front', 'Vehicle Photo', d.vehiclePhotos?.front?.firebaseUrl || d.vehiclePhotos?.front?.url, d.vehiclePhotos?.front?.filePath);
      addPhoto('drv-veh-b', 'Vehicle Back', 'Vehicle Photo', d.vehiclePhotos?.back?.firebaseUrl || d.vehiclePhotos?.back?.url, d.vehiclePhotos?.back?.filePath);
      addPhoto('drv-veh-l', 'Vehicle Left Side', 'Vehicle Photo', d.vehiclePhotos?.left?.firebaseUrl || d.vehiclePhotos?.left?.url, d.vehiclePhotos?.left?.filePath);
      addPhoto('drv-veh-r', 'Vehicle Right Side', 'Vehicle Photo', d.vehiclePhotos?.right?.firebaseUrl || d.vehiclePhotos?.right?.url, d.vehiclePhotos?.right?.filePath);
      addPhoto('drv-veh-i', 'Vehicle Inside', 'Vehicle Photo', d.vehiclePhotos?.inside?.firebaseUrl || d.vehiclePhotos?.inside?.url, d.vehiclePhotos?.inside?.filePath);
    }

    if (rp?.taxiDetails) {
      const tx = rp.taxiDetails;
      addPhoto('tx-dl-f', 'Taxi Driving License Front', 'Rider / Driving', tx.drivingLicenseFrontPhoto?.firebaseUrl || tx.drivingLicenseFrontPhoto?.url, tx.drivingLicenseFrontPhoto?.filePath);
      addPhoto('tx-dl-b', 'Taxi Driving License Back', 'Rider / Driving', tx.drivingLicenseBackPhoto?.firebaseUrl || tx.drivingLicenseBackPhoto?.url, tx.drivingLicenseBackPhoto?.filePath);
      addPhoto('tx-mul-f', 'Taxi Mulkiya Front', 'Vehicle Doc', tx.mulkiyaFrontPhoto?.firebaseUrl || tx.mulkiyaFrontPhoto?.url, tx.mulkiyaFrontPhoto?.filePath);
      addPhoto('tx-mul-b', 'Taxi Mulkiya Back', 'Vehicle Doc', tx.mulkiyaBackPhoto?.firebaseUrl || tx.mulkiyaBackPhoto?.url, tx.mulkiyaBackPhoto?.filePath);
      addPhoto('tx-veh-f', 'Taxi Front Photo', 'Vehicle Photo', tx.vehiclePhotos?.front?.firebaseUrl || tx.vehiclePhotos?.front?.url, tx.vehiclePhotos?.front?.filePath);
      addPhoto('tx-veh-b', 'Taxi Back Photo', 'Vehicle Photo', tx.vehiclePhotos?.back?.firebaseUrl || tx.vehiclePhotos?.back?.url, tx.vehiclePhotos?.back?.filePath);
      addPhoto('tx-veh-l', 'Taxi Left Photo', 'Vehicle Photo', tx.vehiclePhotos?.left?.firebaseUrl || tx.vehiclePhotos?.left?.url, tx.vehiclePhotos?.left?.filePath);
      addPhoto('tx-veh-r', 'Taxi Right Photo', 'Vehicle Photo', tx.vehiclePhotos?.right?.firebaseUrl || tx.vehiclePhotos?.right?.url, tx.vehiclePhotos?.right?.filePath);
      addPhoto('tx-veh-i', 'Taxi Inside Photo', 'Vehicle Photo', tx.vehiclePhotos?.inside?.firebaseUrl || tx.vehiclePhotos?.inside?.url, tx.vehiclePhotos?.inside?.filePath);
    }

    if (partner.carPhotoUrl) {
      addPhoto('prov-car', 'Vehicle Photo', 'Vehicle Photo', partner.carPhotoUrl);
    }
    (partner.documents || []).forEach((d, idx) => {
      addPhoto(`prov-doc-f-${idx}`, d.type, 'Document', d.frontImageUrl || d.imageUrl, d.frontFilePath);
      addPhoto(`prov-doc-b-${idx}`, `${d.type} (Back)`, 'Document', d.backImageUrl, d.backFilePath);
    });

    return list;
  }, [partner, rp]);

  const mapCoords = resolveEntityCoords({
    lat: partner.lat,
    lng: partner.lng,
    liveLocation: rp?.liveLocation,
    mapPin: rp?.mapPin,
    countryCode: partnerCountryCode,
    countryName: countryMeta?.name || rp?.countryName,
    city: partner.city || rp?.city,
    area: partner.area || rp?.area,
  });

  const avatarSrc = normalizeDocPhotoUrl(
    rp?.selfiePhoto?.firebaseUrl ||
      rp?.selfiePhoto?.url ||
      partner.photoUrl ||
      partnerAccount?.photoUrl ||
      '',
    serviceKey
  );

  const displayBusinessName =
    rp?.businessName ||
    rp?.eatsDetails?.restaurantName ||
    rp?.martDetails?.storeName ||
    rp?.spaDetails?.spaName ||
    rp?.marketplaceDetails?.shopName ||
    partner.name;

  const companyCommissionSummary = useMemo(
    () =>
      buildAdminPartnerCompanyCommissionSummary({
        partner,
        partnerAccountId: partnerAccount?.id,
        shopName: displayBusinessName,
        serviceKey,
        partnerCountryCode,
        partnerCity: partner.city || rp?.city,
        finance,
        panel,
        taxiRides,
      }),
    [
      partner,
      partnerAccount?.id,
      displayBusinessName,
      serviceKey,
      partnerCountryCode,
      rp?.city,
      finance,
      panel,
      taxiRides,
    ]
  );

  const statusText = partner.status.replace(/_/g, ' ').toUpperCase();
  const statusClass =
    partner.status === 'approved'
      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
      : partner.status === 'rejected' || partner.status === 'blocked' || partner.status === 'suspended'
        ? 'bg-red-100 text-red-900 border-red-300'
        : 'bg-amber-100 text-amber-950 border-amber-300';

  const applyPartnerStatusChange = (
    nextStatus: AdminProviderRecord['status'],
    reason?: string,
    moreDocsNote?: string
  ) => {
    const promoWindow = createSevenDayWindow();
    const shouldStampPromo =
      nextStatus === 'approved' &&
      (partner.status !== 'approved' || !partner.approvedAt || !partner.featuredUntil);
    const promoPatch = shouldStampPromo
      ? {
          createdAt: partner.createdAt || promoWindow.createdAt,
          approvedAt: promoWindow.approvedAt,
          featuredUntil: promoWindow.featuredUntil,
        }
      : {};

    const cleanReason = (reason || '').trim();
    const cleanDocsNote = (moreDocsNote || '').trim();
    const storedRejectReason =
      nextStatus === 'rejected'
        ? cleanReason || 'Rejected by Admin'
        : nextStatus === 'blocked'
          ? cleanReason || partner.rejectReason || 'Blocked by Admin'
          : undefined;

    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === partner.id);
      const patch: Partial<AdminProviderRecord> = {
        status: nextStatus,
        autoVerified: false,
        rejectReason: storedRejectReason,
        moreDocsRequestNote:
          nextStatus === 'more_docs_requested' ? cleanDocsNote : undefined,
        requestedDocs:
          nextStatus === 'more_docs_requested' && cleanDocsNote ? [cleanDocsNote] : undefined,
        online: nextStatus === 'approved' ? partner.online : false,
        ...promoPatch,
      };
      const nextList = exists
        ? prev.providers.map((p) => (p.id === partner.id ? { ...p, ...patch } : p))
        : [...prev.providers, { ...partner, ...patch }];
      return { ...prev, providers: nextList };
    });

    updatePartnerAccountFromAdmin(partner.id, {
      approvalStatus: nextStatus,
      autoVerified: false,
      rejectReason: storedRejectReason || '',
      ...(nextStatus === 'more_docs_requested' && cleanDocsNote
        ? { moreDocsRequestNote: cleanDocsNote, requestedDocs: [cleanDocsNote] }
        : nextStatus === 'approved'
          ? { moreDocsRequestNote: '', requestedDocs: [] }
          : {}),
      ...(shouldStampPromo
        ? {
            approvedAt: promoWindow.approvedAt,
            featuredUntil: promoWindow.featuredUntil,
          }
        : {}),
    });

    void patchPartnerApprovalOnServer({
      partnerId: partner.id,
      approvalStatus: nextStatus,
      rejectReason: storedRejectReason,
      moreDocsRequestNote: nextStatus === 'more_docs_requested' ? cleanDocsNote : undefined,
      requestedDocs:
        nextStatus === 'more_docs_requested' && cleanDocsNote ? [cleanDocsNote] : undefined,
    });

    setShowRejectBox(false);
    setShowMoreDocsBox(false);

    if (nextStatus === 'approved') {
      onNotify(`Partner "${partner.name}" Accepted & Approved`);
    } else if (nextStatus === 'rejected') {
      onNotify(`Partner "${partner.name}" Rejected (${storedRejectReason})`);
    } else if (nextStatus === 'blocked') {
      onNotify(`Partner "${partner.name}" Blocked`);
    } else if (nextStatus === 'more_docs_requested') {
      onNotify(`Requested additional documents from "${partner.name}"`);
    }
  };

  const handleConfirmReject = () => {
    const clean = rejectReasonInput.trim();
    if (!clean) {
      onNotify('Please write or select a rejection reason first.');
      return;
    }
    applyPartnerStatusChange('rejected', clean);
  };

  const handleConfirmMoreDocs = () => {
    const clean = moreDocsNoteInput.trim();
    if (!clean) {
      onNotify('Please enter which documents are needed.');
      return;
    }
    applyPartnerStatusChange('more_docs_requested', undefined, clean);
  };

  const handleSavePartnerEdits = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = editName.trim();
    const cleanMobile = editMobile.trim();
    if (!cleanName) {
      onNotify('Partner name is required.');
      return;
    }
    if (!cleanMobile) {
      onNotify('Mobile number is required.');
      return;
    }

    const nextCountry = findCountryByCode(editCountryCode) ?? countryMeta;
    const cleanCountryIso = (nextCountry?.code || editCountryCode || 'AE').toUpperCase();
    const cleanCountryName = nextCountry?.name || cleanCountryIso;
    const cleanEmail = editEmail.trim();
    const cleanCity = editCity.trim();
    const cleanArea = editArea.trim();
    const cleanAddr = editFullAddress.trim();
    const cleanId = editIdNumber.trim();
    const cleanIdExp = editIdExpiry.trim();
    const cleanBusiness = editBusinessName.trim();
    const cleanRadius = Math.max(1, Number(editRadiusKm) || 10);
    const cleanVisit = Math.max(0, Number(editVisitCharge) || 0);
    const cleanHourly = Math.max(0, Number(editPerHourCharge) || 0);
    const skillsArray = editSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const existingRp = rp ?? ({} as PartnerRegistrationProfile);
    const nextRp: PartnerRegistrationProfile = {
      ...existingRp,
      ...(cleanBusiness ? { businessName: cleanBusiness } : {}),
      email: cleanEmail,
      countryCode: cleanCountryIso,
      countryName: cleanCountryName,
      city: cleanCity,
      area: cleanArea,
      fullAddress: cleanAddr,
      shopAddress: cleanAddr,
      idNumber: cleanId,
      idExpiryDate: cleanIdExp,
      nationality: editNationality.trim(),
      tradeLicenseNumber: editTradeLicenseNumber.trim() || existingRp.tradeLicenseNumber,
      tradeLicenseExpiryDate: editTradeLicenseExpiry.trim() || existingRp.tradeLicenseExpiryDate,
      mobilePaymentMethod: editMobilePayMethod.trim() || existingRp.mobilePaymentMethod,
      mobilePaymentNumber: editMobilePayNumber.trim() || existingRp.mobilePaymentNumber,
      workingHours: {
        openTime: editOpenTime.trim() || '09:00 AM',
        closeTime: editCloseTime.trim() || '11:00 PM',
      },
      bankDetails: {
        ...(existingRp.bankDetails ?? {
          bankName: '',
          accountHolderName: '',
          accountNumber: '',
          iban: '',
        }),
        bankName: editBankName.trim(),
        accountHolderName: editAccountHolder.trim(),
        accountNumber: editAccountNumber.trim(),
        iban: editIban.trim(),
      },
      ...(serviceKey === 'eats' && (existingRp.eatsDetails || cleanBusiness)
        ? {
            eatsDetails: {
              ...(existingRp.eatsDetails ?? ({} as NonNullable<PartnerRegistrationProfile['eatsDetails']>)),
              restaurantName: cleanBusiness || existingRp.eatsDetails?.restaurantName || cleanName,
              openTime: editOpenTime.trim(),
              closeTime: editCloseTime.trim(),
              deliveryRadiusKm: cleanRadius,
              address: cleanAddr,
              tradeLicenseNumber: editTradeLicenseNumber.trim(),
              tradeLicenseExpiryDate: editTradeLicenseExpiry.trim(),
            },
          }
        : {}),
      ...(serviceKey === 'mart' && (existingRp.martDetails || cleanBusiness)
        ? {
            martDetails: {
              ...(existingRp.martDetails ?? ({} as NonNullable<PartnerRegistrationProfile['martDetails']>)),
              storeName: cleanBusiness || existingRp.martDetails?.storeName || cleanName,
              openTime: editOpenTime.trim(),
              closeTime: editCloseTime.trim(),
              address: cleanAddr,
              tradeLicenseNumber: editTradeLicenseNumber.trim(),
              tradeLicenseExpiryDate: editTradeLicenseExpiry.trim(),
            },
          }
        : {}),
      ...(serviceKey === 'marketplace' && (existingRp.marketplaceDetails || cleanBusiness)
        ? {
            marketplaceDetails: {
              ...(existingRp.marketplaceDetails ??
                ({} as NonNullable<PartnerRegistrationProfile['marketplaceDetails']>)),
              shopName: cleanBusiness || existingRp.marketplaceDetails?.shopName || cleanName,
              shopAddress: cleanAddr,
              homeAddress: cleanAddr,
              tradeLicenseNumber: editTradeLicenseNumber.trim(),
              tradeLicenseExpiryDate: editTradeLicenseExpiry.trim(),
            },
          }
        : {}),
      ...(serviceKey === 'spa' && (existingRp.spaDetails || cleanBusiness)
        ? {
            spaDetails: {
              ...(existingRp.spaDetails ?? ({} as NonNullable<PartnerRegistrationProfile['spaDetails']>)),
              spaName: cleanBusiness || existingRp.spaDetails?.spaName || cleanName,
              address: cleanAddr,
              openTime: editOpenTime.trim(),
              closeTime: editCloseTime.trim(),
              genderType: editSpaGenderType,
              tradeLicenseNumber: editTradeLicenseNumber.trim(),
              tradeLicenseExpiryDate: editTradeLicenseExpiry.trim(),
            },
          }
        : {}),
      ...(serviceKey === 'homeservices'
        ? {
            homeServiceDetails: {
              ...(existingRp.homeServiceDetails ??
                ({
                  skills: [],
                  experienceYears: '1 year',
                  workPhotos: [],
                  toolsPhoto: { url: '', filePath: '' },
                  workingAreas: [],
                  visitCharge: 50,
                  perHourCharge: 80,
                } as NonNullable<PartnerRegistrationProfile['homeServiceDetails']>)),
              skills: skillsArray.length > 0 ? skillsArray : existingRp.homeServiceDetails?.skills || [],
              experienceYears: editExperienceYears.trim() || existingRp.homeServiceDetails?.experienceYears || '',
              visitCharge: cleanVisit,
              perHourCharge: cleanHourly,
              serviceAreaCity: cleanCity,
            },
          }
        : {}),
      ...(serviceKey === 'drive'
        ? {
            driveDetails: {
              ...(existingRp.driveDetails ??
                ({} as NonNullable<PartnerRegistrationProfile['driveDetails']>)),
              vehicleType: editVehicleType.trim() || existingRp.driveDetails?.vehicleType || '',
              carCompany: editCarCompany.trim(),
              carModel: editVehicleModel.trim(),
              carColor: editVehicleColor.trim(),
              carYear: editCarYear.trim(),
              plateNumber: editPlateNumber.trim(),
              drivingLicenseNumber: editDrivingLicenseNumber.trim(),
              drivingLicenseExpiryDate: editDrivingLicenseExpiry.trim(),
              drivingCityArea: `${cleanCity}${cleanArea ? ` · ${cleanArea}` : ''}`,
            },
          }
        : {}),
      ...(serviceKey === 'taxi'
        ? {
            taxiDetails: {
              ...(existingRp.taxiDetails ??
                ({} as NonNullable<PartnerRegistrationProfile['taxiDetails']>)),
              carCompany: editCarCompany.trim(),
              carModel: editVehicleModel.trim(),
              carColor: editVehicleColor.trim(),
              carYear: editCarYear.trim(),
              plateNumber: editPlateNumber.trim(),
              drivingLicenseNumber: editDrivingLicenseNumber.trim(),
              drivingLicenseExpiryDate: editDrivingLicenseExpiry.trim(),
              taxiMeterDetails: {
                ...(existingRp.taxiDetails?.taxiMeterDetails ?? {
                  meterNumber: '',
                  meterType: 'Digital RTA Meter',
                  calibrated: true,
                }),
                meterNumber: editTaxiMeterNumber.trim(),
              },
            },
          }
        : {}),
    };

    const providerPatch: Partial<AdminProviderRecord> = {
      name: cleanName,
      contactNumber: cleanMobile,
      email: cleanEmail,
      countryCode: cleanCountryIso,
      city: cleanCity,
      area: cleanArea,
      skill: skillsArray.join(', ') || partner.skill,
      vehicleModel: editVehicleModel.trim() || partner.vehicleModel,
      vehicleColor: editVehicleColor.trim() || partner.vehicleColor,
      plateNumber: editPlateNumber.trim() || partner.plateNumber,
      licenseNumber: editDrivingLicenseNumber.trim() || partner.licenseNumber,
      timing: `${editOpenTime.trim()} - ${editCloseTime.trim()}`,
      deliveryRadiusKm: cleanRadius,
      registrationProfile: nextRp,
    };

    updateSuperAdminState((prev) => {
      const exists = prev.providers.some((p) => p.id === partner.id);
      const nextProviders = exists
        ? prev.providers.map((p) => (p.id === partner.id ? { ...p, ...providerPatch } : p))
        : [...prev.providers, { ...partner, ...providerPatch }];
      return { ...prev, providers: nextProviders };
    });

    updatePartnerAccountFromAdmin(partner.id, {
      name: cleanName,
      email: cleanEmail,
      mobile: cleanMobile,
      countryCode: cleanCountryIso,
      currency: (nextCountry?.currency || currencyMeta.code).toUpperCase(),
      partnerCountry: cleanCountryName,
      partnerCity: cleanCity,
      ...(editPlateNumber.trim() || editVehicleModel.trim() || cleanId
        ? {
            vehicleDetails: {
              vehicleType:
                editVehicleType.trim() ||
                editVehicleModel.trim() ||
                partnerAccount?.vehicleDetails?.vehicleType ||
                'Sedan',
              vehicleNumberPlate:
                editPlateNumber.trim() || partnerAccount?.vehicleDetails?.vehicleNumberPlate || '',
              vehiclePhotoUrl:
                partner.carPhotoUrl || partnerAccount?.vehicleDetails?.vehiclePhotoUrl || '',
              idNumber: cleanId || partnerAccount?.vehicleDetails?.idNumber || '',
            },
          }
        : {}),
      registrationProfilePatch: nextRp,
    });

    if (serviceKey !== 'marketplace') {
      syncPartnerAccountToServer({
        id: partner.id,
        serviceId: serviceKey,
        name: cleanName,
        mobile: cleanMobile,
        email: cleanEmail,
        photoUrl: partner.photoUrl,
        countryCode: cleanCountryIso,
        vehicleType: editVehicleType.trim() || partner.vehicleModel,
        plateNumber: editPlateNumber.trim(),
        city: cleanCity,
        address: cleanAddr || cleanArea,
        approvalStatus: partner.status,
        isOnline: partner.online,
        registrationProfile: nextRp,
      });
    }

    setIsEditing(false);
    onNotify(`Saved updated registration profile for "${cleanName}"`);
  };

  const handleSaveCommission = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPct = Number(commPctInput);
    const parsedFixed = Number(commFixedInput);
    if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
      onNotify('Commission % must be between 0 and 100.');
      return;
    }
    if (!Number.isFinite(parsedFixed) || parsedFixed < 0) {
      onNotify('Fixed Commission amount cannot be negative.');
      return;
    }
    savePartnerCommissionFromAdmin({
      partnerId: partner.id,
      commissionPct: parsedPct,
      commissionFixedAmount: parsedFixed,
      note: commNoteInput.trim() || undefined,
      updatedBy: activeStaff.name || 'Super Admin',
      baseProvider: partner,
    });
    setCommNoteInput('');
    onNotify(
      `Commission updated for "${partner.name}": ${parsedPct}% + ${currencyMeta.symbol} ${parsedFixed.toFixed(2)} fixed`
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Breadcrumb Navigation Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>Back to Partner Management</span>
          </button>
          <div className="min-w-0 text-xs text-slate-600 font-semibold truncate">
            <span>Partner Management</span>
            <span className="mx-1.5 text-slate-400">/</span>
            <span className="text-slate-950 font-extrabold">{serviceLabel}</span>
            <span className="mx-1.5 text-slate-400">/</span>
            <span className="font-mono text-slate-700">{partner.id}</span>
            <span className="mx-1.5 text-slate-400">·</span>
            <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono font-black">
              {
                resolvePartnerIdAccountInfo({
                  partnerId: partner.id,
                  idAccountNumber: partner.idAccountNumber || partnerAccount?.idAccountNumber,
                  idNumber: rp?.idNumber || partnerAccount?.vehicleDetails?.idNumber,
                  serviceId: serviceKey,
                  countryCode: partnerCountryCode,
                }).idAccountNumber
              }
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {partner.status === 'approved' && partner.autoVerified && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">verified</span>
              <span>Auto Verified</span>
            </span>
          )}
          <span
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold tracking-wide uppercase ${statusClass}`}
          >
            {statusText}
          </span>
        </div>
      </div>

      {/* Partner Header + Admin Controls (Approve / Reject with Reason / Block / Edit) */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                const resolvedAvatar =
                  avatarSrc && !isDummyOrMissingPhotoUrl(avatarSrc)
                    ? avatarSrc
                    : getServiceDefaultFallbackPhoto(partner.serviceId, 'profile_photo');
                setZoomScale(1);
                setLightbox({
                  title: `${partner.name} · Profile Photo`,
                  subtitle: `${serviceLabel} · ${partner.id}`,
                  src: resolvedAvatar,
                });
              }}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center cursor-pointer hover:border-slate-400"
              title="Click to view full photo"
            >
              <img
                src={
                  avatarSrc && !isDummyOrMissingPhotoUrl(avatarSrc)
                    ? avatarSrc
                    : getServiceDefaultFallbackPhoto(partner.serviceId, 'profile_photo')
                }
                alt={partner.name}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  const fallback = getServiceDefaultFallbackPhoto(partner.serviceId, 'profile_photo');
                  if (!e.currentTarget.src.endsWith(fallback)) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className="w-full h-full object-cover"
              />
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 leading-tight">
                  {partner.name}
                </h2>
                <span className="text-xs font-extrabold text-orange-700 uppercase">
                  · {serviceLabel}
                </span>
              </div>
              {displayBusinessName !== partner.name && (
                <p className="text-sm font-bold text-slate-800">{displayBusinessName}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 font-medium">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <CountryFlagBadge
                    code={partnerCountryCode}
                    flag={resolvedMeta.flag}
                    name={resolvedMeta.name}
                    size={16}
                  />
                  <span>{resolvedMeta.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-800">
                    {resolvedMeta.code} ({resolvedMeta.dialCode}) · {resolvedMeta.currency}
                  </span>
                </span>
                <span>·</span>
                <span>{partner.city || rp?.city || 'City N/A'}</span>
                {(partner.area || rp?.area) && (
                  <>
                    <span>·</span>
                    <span>{partner.area || rp?.area}</span>
                  </>
                )}
                <span>·</span>
                <span className="font-mono tabular-nums text-slate-800">
                  {formatPhoneWithCountryCode(
                    partner.contactNumber || partnerAccount?.mobile,
                    partnerCountryCode
                  )}
                </span>
                <span>·</span>
                <span className="tabular-nums">
                  Rating: {Number(partner.rating ?? 5).toFixed(1)}
                </span>
              </div>
              {partner.rejectReason && partner.status === 'rejected' && (
                <p className="text-xs font-bold text-red-700 pt-1">
                  Rejection Reason: {partner.rejectReason}
                </p>
              )}
              {partner.moreDocsRequestNote && partner.status === 'more_docs_requested' && (
                <p className="text-xs font-bold text-amber-800 pt-1">
                  Requested Documents Note: {partner.moreDocsRequestNote}
                </p>
              )}
            </div>
          </div>

          {/* Primary Admin Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsEditing((v) => !v)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                isEditing
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-300'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">edit</span>
              <span>{isEditing ? 'Close Edit Form' : 'Edit Partner Data'}</span>
            </button>

            <button
              type="button"
              onClick={() => applyPartnerStatusChange('approved')}
              disabled={partner.status === 'approved'}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              <span>Accept / Approve</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMoreDocsBox(false);
                setShowRejectBox((v) => !v);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">cancel</span>
              <span>Reject (Reason)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowRejectBox(false);
                setShowMoreDocsBox((v) => !v);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">upload_file</span>
              <span>Ask More Docs</span>
            </button>

            {partner.status === 'blocked' || partner.status === 'suspended' ? (
              <button
                type="button"
                onClick={() => applyPartnerStatusChange('approved')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">lock_open</span>
                <span>Unblock Partner</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  applyPartnerStatusChange('blocked', 'Blocked by Admin from Partner Details')
                }
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">block</span>
                <span>Block Partner</span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Reject With Reason Panel */}
        {showRejectBox && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-red-950 uppercase tracking-wide">
                Reject Partner Application — Enter Reason
              </h4>
              <button
                type="button"
                onClick={() => setShowRejectBox(false)}
                className="text-xs font-bold text-red-800 hover:underline cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {REJECT_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRejectReasonInput(preset)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                    rejectReasonInput === preset
                      ? 'bg-red-600 text-white border-red-700'
                      : 'bg-white text-red-900 border-red-200 hover:bg-red-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="Write custom rejection reason (required)..."
                className="flex-1 bg-white border border-red-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-500"
              />
              <button
                type="button"
                onClick={handleConfirmReject}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        )}

        {/* Inline Request More Docs Panel */}
        {showMoreDocsBox && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                Request Additional Documents from Partner
              </h4>
              <button
                type="button"
                onClick={() => setShowMoreDocsBox(false)}
                className="text-xs font-bold text-amber-900 hover:underline cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={moreDocsNoteInput}
                onChange={(e) => setMoreDocsNoteInput(e.target.value)}
                placeholder="Specify missing or unclear documents (e.g. Food Safety Certificate, clear ID Back)..."
                className="flex-1 bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-600"
              />
              <button
                type="button"
                onClick={handleConfirmMoreDocs}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
              >
                Send Docs Request
              </button>
            </div>
          </div>
        )}

        {/* Inline Admin Edit Partner Data Form */}
        {isEditing && (
          <form
            onSubmit={handleSavePartnerEdits}
            className="rounded-2xl bg-slate-50 border border-slate-300 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <div>
                <h4 className="text-sm font-extrabold text-slate-950">
                  Edit Partner Registration Data
                </h4>
                <p className="text-xs text-slate-600">
                  Changes sync directly to Admin Directory, Partner Account, and active sessions.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer"
                >
                  Save Partner Changes
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Partner Full Name *</span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Mobile Number *</span>
                <input
                  type="text"
                  value={editMobile}
                  onChange={(e) => setEditMobile(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Email Address</span>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">ID / CNIC No.</span>
                <input
                  type="text"
                  value={editIdNumber}
                  onChange={(e) => setEditIdNumber(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">ID Expiry Date</span>
                <input
                  type="text"
                  value={editIdExpiry}
                  onChange={(e) => setEditIdExpiry(e.target.value)}
                  placeholder="YYYY-MM-DD"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Nationality</span>
                <input
                  type="text"
                  value={editNationality}
                  onChange={(e) => setEditNationality(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Country</span>
                <select
                  value={editCountryCode}
                  onChange={(e) => setEditCountryCode(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                >
                  {ALL_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">City</span>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Area / Zone</span>
                <input
                  type="text"
                  value={editArea}
                  onChange={(e) => setEditArea(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              <label className="space-y-1 sm:col-span-2 lg:col-span-3">
                <span className="font-bold text-slate-800 block">Full Street / Shop Address</span>
                <input
                  type="text"
                  value={editFullAddress}
                  onChange={(e) => setEditFullAddress(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              {(serviceKey === 'eats' ||
                serviceKey === 'mart' ||
                serviceKey === 'marketplace' ||
                serviceKey === 'spa') && (
                <>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">
                      {serviceKey === 'eats'
                        ? 'Restaurant Name'
                        : serviceKey === 'mart'
                          ? 'Store Name'
                          : serviceKey === 'spa'
                            ? 'Spa / Salon Name'
                            : 'Shop Name'}
                    </span>
                    <input
                      type="text"
                      value={editBusinessName}
                      onChange={(e) => setEditBusinessName(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Trade / Shop License No.</span>
                    <input
                      type="text"
                      value={editTradeLicenseNumber}
                      onChange={(e) => setEditTradeLicenseNumber(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">License Expiry</span>
                    <input
                      type="text"
                      value={editTradeLicenseExpiry}
                      onChange={(e) => setEditTradeLicenseExpiry(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                    />
                  </label>
                  {serviceKey !== 'marketplace' && (
                    <>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-800 block">Opening Time</span>
                        <input
                          type="text"
                          value={editOpenTime}
                          onChange={(e) => setEditOpenTime(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold text-slate-800 block">Closing Time</span>
                        <input
                          type="text"
                          value={editCloseTime}
                          onChange={(e) => setEditCloseTime(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                        />
                      </label>
                    </>
                  )}
                  {serviceKey === 'eats' && (
                    <label className="space-y-1">
                      <span className="font-bold text-slate-800 block">Delivery Radius (KM)</span>
                      <input
                        type="number"
                        min={1}
                        value={editRadiusKm}
                        onChange={(e) => setEditRadiusKm(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 tabular-nums"
                      />
                    </label>
                  )}
                  {serviceKey === 'spa' && (
                    <label className="space-y-1">
                      <span className="font-bold text-slate-800 block">Gender Category</span>
                      <select
                        value={editSpaGenderType}
                        onChange={(e) =>
                          setEditSpaGenderType(e.target.value as 'Ladies Only' | 'Gents Only' | 'Both')
                        }
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                      >
                        <option value="Ladies Only">Ladies Only</option>
                        <option value="Gents Only">Gents Only</option>
                        <option value="Both">Both</option>
                      </select>
                    </label>
                  )}
                </>
              )}

              {(serviceKey === 'drive' || serviceKey === 'taxi') && (
                <>
                  {serviceKey === 'drive' && (
                    <label className="space-y-1">
                      <span className="font-bold text-slate-800 block">Vehicle Type</span>
                      <input
                        type="text"
                        value={editVehicleType}
                        onChange={(e) => setEditVehicleType(e.target.value)}
                        placeholder="Bike / Car / 1-Ton / 3-Ton"
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                      />
                    </label>
                  )}
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Vehicle Company / Make</span>
                    <input
                      type="text"
                      value={editCarCompany}
                      onChange={(e) => setEditCarCompany(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Vehicle Model</span>
                    <input
                      type="text"
                      value={editVehicleModel}
                      onChange={(e) => setEditVehicleModel(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Vehicle Color</span>
                    <input
                      type="text"
                      value={editVehicleColor}
                      onChange={(e) => setEditVehicleColor(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Model Year</span>
                    <input
                      type="text"
                      value={editCarYear}
                      onChange={(e) => setEditCarYear(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Plate Number</span>
                    <input
                      type="text"
                      value={editPlateNumber}
                      onChange={(e) => setEditPlateNumber(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Driving License Number</span>
                    <input
                      type="text"
                      value={editDrivingLicenseNumber}
                      onChange={(e) => setEditDrivingLicenseNumber(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">License Expiry Date</span>
                    <input
                      type="text"
                      value={editDrivingLicenseExpiry}
                      onChange={(e) => setEditDrivingLicenseExpiry(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                    />
                  </label>
                  {serviceKey === 'taxi' && (
                    <label className="space-y-1">
                      <span className="font-bold text-slate-800 block">Taxi Meter Number</span>
                      <input
                        type="text"
                        value={editTaxiMeterNumber}
                        onChange={(e) => setEditTaxiMeterNumber(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                      />
                    </label>
                  )}
                </>
              )}

              {serviceKey === 'homeservices' && (
                <>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="font-bold text-slate-800 block">Skills (comma separated)</span>
                    <input
                      type="text"
                      value={editSkills}
                      onChange={(e) => setEditSkills(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Experience</span>
                    <input
                      type="text"
                      value={editExperienceYears}
                      onChange={(e) => setEditExperienceYears(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Visit Charge</span>
                    <input
                      type="number"
                      min={0}
                      value={editVisitCharge}
                      onChange={(e) => setEditVisitCharge(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-800 block">Per Hour Charge</span>
                    <input
                      type="number"
                      min={0}
                      value={editPerHourCharge}
                      onChange={(e) => setEditPerHourCharge(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 tabular-nums"
                    />
                  </label>
                </>
              )}

              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Bank Name</span>
                <input
                  type="text"
                  value={editBankName}
                  onChange={(e) => setEditBankName(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Account Holder Name</span>
                <input
                  type="text"
                  value={editAccountHolder}
                  onChange={(e) => setEditAccountHolder(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Bank Account / IBAN</span>
                <input
                  type="text"
                  value={editIban || editAccountNumber}
                  onChange={(e) => {
                    setEditIban(e.target.value);
                    setEditAccountNumber(e.target.value);
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Mobile Pay Provider</span>
                <input
                  type="text"
                  value={editMobilePayMethod}
                  onChange={(e) => setEditMobilePayMethod(e.target.value)}
                  placeholder="JazzCash / EasyPaisa / PayPal / Apple Pay"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-800 block">Mobile Pay Number</span>
                <input
                  type="text"
                  value={editMobilePayNumber}
                  onChange={(e) => setEditMobilePayNumber(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                />
              </label>
            </div>
          </form>
        )}
      </section>

      {/* 3) Delivery Status & 4) Payment Status Summary Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 3) Delivery Status */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">Delivery Status</h3>
              <p className="text-xs text-slate-600">
                Live deliveries, rides, and service jobs matched to this partner
              </p>
            </div>
            <span className="text-xs font-bold text-slate-500 tabular-nums">
              Cancel Rate: {Number(partner.cancelRatePct ?? 0)}%
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-bold text-slate-600 uppercase">Total Deliveries</div>
              <div className="text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
                {deliveryStats.total}
              </div>
            </div>
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
              <div className="text-[11px] font-bold text-blue-800 uppercase">Active</div>
              <div className="text-2xl font-extrabold text-blue-950 tabular-nums mt-1">
                {deliveryStats.active}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
              <div className="text-[11px] font-bold text-emerald-800 uppercase">Completed</div>
              <div className="text-2xl font-extrabold text-emerald-950 tabular-nums mt-1">
                {deliveryStats.completed}
              </div>
            </div>
            <div className="rounded-xl bg-red-50 border border-red-200 p-3">
              <div className="text-[11px] font-bold text-red-800 uppercase">Cancelled</div>
              <div className="text-2xl font-extrabold text-red-950 tabular-nums mt-1">
                {deliveryStats.cancelled}
              </div>
            </div>
          </div>

          {deliveryStats.matchedOrders.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="px-3 py-2">Order / Ride</th>
                    <th className="px-3 py-2">Customer</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {deliveryStats.matchedOrders.slice(0, 6).map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2">
                        <div className="font-mono font-bold text-slate-900">{ord.id}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                          {ord.summary}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-800 font-semibold">
                        {ord.customerName}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`text-[11px] font-extrabold uppercase ${
                            ord.status === 'completed'
                              ? 'text-emerald-700'
                              : ord.status === 'cancelled'
                                ? 'text-red-700'
                                : 'text-blue-700'
                          }`}
                        >
                          {ord.statusLabel}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-slate-900 tabular-nums">
                        {formatPartnerMoney(ord.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No live order records matched yet; summary figures reflect baseline partner job counts.
            </p>
          )}
        </section>

        {/* 4) Payment Status */}
        <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">Payment Status</h3>
              <p className="text-xs text-slate-600">
                Total earnings, pending balance, paid payouts, and settlement history
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600">
              {partner.payoutHeld ? 'Payout Held' : 'Payout Active'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-bold text-slate-600 uppercase">Total Earnings</div>
              <div className="text-xl font-extrabold text-slate-950 tabular-nums mt-1">
                {formatPartnerMoney(paymentStats.totalEarnings)}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
              <div className="text-[11px] font-bold text-amber-900 uppercase">Pending Payment</div>
              <div className="text-xl font-extrabold text-amber-950 tabular-nums mt-1">
                {formatPartnerMoney(paymentStats.pendingPayment)}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
              <div className="text-[11px] font-bold text-emerald-800 uppercase">Paid Amount</div>
              <div className="text-xl font-extrabold text-emerald-950 tabular-nums mt-1">
                {formatPartnerMoney(paymentStats.paidAmount)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
              Payment History ({paymentStats.history.length})
            </h4>
            {paymentStats.history.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Method / Ref</th>
                      <th className="px-3 py-2 text-right">Paid</th>
                      <th className="px-3 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paymentStats.history.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2 text-slate-700 whitespace-nowrap">{h.date}</td>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">{h.method}</div>
                          <div className="text-[11px] text-slate-500">
                            {h.reference} {h.note ? `· ${h.note}` : ''}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-extrabold text-emerald-700 tabular-nums">
                          {formatPartnerMoney(h.paidAmount)}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-slate-800">
                          {h.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500 text-center">
                No payouts recorded for this partner yet.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Company Commission Settlement Ledger (Company Ko Lena Hai) */}
      <AdminPartnerCompanyCommissionSection
        partnerName={partner.name}
        shopName={displayBusinessName}
        countryName={countryMeta?.name || partnerCountryCode}
        cityName={partner.city || rp?.city || '—'}
        summary={companyCommissionSummary}
        formatMoney={formatPartnerMoney}
        onMarkAsPaid={(row) => {
          markCompanyCommissionPaid({
            orderId: row.orderId,
            paid: true,
            paidBy: activeStaff?.name || 'Super Admin',
          });
          onNotify(
            `Order #${row.orderId} Company Commission (${formatPartnerMoney(row.companyCommission)}) marked as Paid.`
          );
        }}
      />

      {/* Admin Commission Controls (% + Fixed Amount) + Commission History Log */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-950">
              Partner Commission Settings &amp; Commission History
            </h3>
            <p className="text-xs text-slate-600">
              Set and edit custom commission separately for this partner in Percentage (%) and Fixed Amount ({currencyMeta.code}).
            </p>
          </div>
          <div className="text-right text-xs">
            <div className="text-slate-500 font-semibold">Active Partner Commission</div>
            <div className="text-sm font-extrabold text-slate-950 tabular-nums">
              {currentPct}% + {currencyMeta.symbol} {currentFixed.toFixed(2)} Fixed
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveCommission} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-800 block">Commission in %</span>
            <div className="relative">
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={commPctInput}
                onChange={(e) => setCommPctInput(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 pr-8 text-sm font-bold text-slate-950 tabular-nums focus:outline-none focus:border-blue-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-500">
                %
              </span>
            </div>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-800 block">
              Commission in Fixed Amount ({currencyMeta.code})
            </span>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                min={0}
                value={commFixedInput}
                onChange={(e) => setCommFixedInput(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 pr-12 text-sm font-bold text-slate-950 tabular-nums focus:outline-none focus:border-blue-500"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-500">
                {currencyMeta.code}
              </span>
            </div>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-800 block">Reason / Note (Optional)</span>
            <input
              type="text"
              value={commNoteInput}
              onChange={(e) => setCommNoteInput(e.target.value)}
              placeholder="e.g. Launch agreement / High volume discount"
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
            />
          </label>

          <button
            type="submit"
            className="min-h-[42px] px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap transition-colors"
          >
            Save Partner Commission
          </button>
        </form>

        <div className="space-y-2">
          <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
            Commission History Log ({commissionHistory.length})
          </h4>
          {commissionHistory.length > 0 ? (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <tr>
                    <th className="px-3 py-2">Date &amp; Time</th>
                    <th className="px-3 py-2">Commission %</th>
                    <th className="px-3 py-2">Fixed Amount ({currencyMeta.code})</th>
                    <th className="px-3 py-2">Note / Reason</th>
                    <th className="px-3 py-2">Updated By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {commissionHistory.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2 text-slate-700 whitespace-nowrap font-mono text-[11px]">
                        {log.updatedAt}
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900 tabular-nums">
                        {log.previousPct}% → <span className="text-blue-700">{log.commissionPct}%</span>
                      </td>
                      <td className="px-3 py-2 font-bold text-slate-900 tabular-nums">
                        {currencyMeta.symbol} {log.previousFixedAmount.toFixed(2)} →{' '}
                        <span className="text-emerald-700">
                          {currencyMeta.symbol} {log.commissionFixedAmount.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700">{log.note || '—'}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{log.updatedBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500">
              No commission changes logged for this partner yet. Set Commission % or Fixed Amount above to create the first entry.
            </div>
          )}
        </div>
      </section>

      {/* 1) Complete Registration Data */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="border-b border-slate-100 pb-2.5">
          <h3 className="text-base font-extrabold text-slate-950">
            Complete Registration Data
          </h3>
          <p className="text-xs text-slate-600">
            Full identity, ID / CNIC, shop or vehicle details, bank details, and registered address
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Personal & Identity */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5">
              Identity, Mobile &amp; ID / CNIC
            </h4>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              <div>
                <dt className="text-slate-500 font-semibold">Full Name</dt>
                <dd className="font-bold text-slate-950">{partner.name}</dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Mobile Number</dt>
                <dd className="font-mono font-bold text-slate-950">
                  {partner.contactNumber || partnerAccount?.mobile || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Email</dt>
                <dd className="font-semibold text-slate-900 break-all">
                  {partner.email || rp?.email || partnerAccount?.email || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">ID / CNIC Number</dt>
                <dd className="font-mono font-bold text-slate-950">
                  {rp?.idNumber || partnerAccount?.vehicleDetails?.idNumber || 'Not Provided'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">ID Expiry Date</dt>
                <dd className="font-mono font-semibold text-slate-900">
                  {rp?.idExpiryDate || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Nationality</dt>
                <dd className="font-semibold text-slate-900">{rp?.nationality || '—'}</dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Registered Date</dt>
                <dd className="font-mono text-slate-800">
                  {partner.createdAt || partnerAccount?.createdAt
                    ? new Date(partner.createdAt || partnerAccount?.createdAt || '').toLocaleDateString()
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Partner ID</dt>
                <dd className="font-mono text-slate-800 break-all">{partner.id}</dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Partner ID Account</dt>
                <dd className="font-mono font-black text-amber-800 break-all">
                  {
                    resolvePartnerIdAccountInfo({
                      partnerId: partner.id,
                      idAccountNumber: partner.idAccountNumber || partnerAccount?.idAccountNumber,
                      idNumber: rp?.idNumber || partnerAccount?.vehicleDetails?.idNumber,
                      serviceId: serviceKey,
                      countryCode: partnerCountryCode,
                    }).idAccountNumber
                  }
                </dd>
              </div>
            </dl>
            <div className="pt-1">
              <PartnerIdAccountCard
                compact
                account={{
                  partnerId: partner.id,
                  idAccountNumber: partner.idAccountNumber || partnerAccount?.idAccountNumber,
                  idNumber: rp?.idNumber || partnerAccount?.vehicleDetails?.idNumber,
                  serviceId: serviceKey,
                  countryCode: partnerCountryCode,
                  partnerName: partner.name,
                  mobile: partner.contactNumber || partnerAccount?.mobile,
                  email: partner.email || rp?.email || partnerAccount?.email,
                }}
                onNotify={onNotify}
              />
            </div>
          </div>

          {/* Shop / Vehicle Details tailored by Service Type */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5">
              {serviceKey === 'drive' || serviceKey === 'taxi'
                ? 'Vehicle & License Details'
                : serviceKey === 'homeservices'
                  ? 'Technician Skills & Rates'
                  : 'Shop / Business Details'}
            </h4>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              {serviceKey === 'eats' && (
                <>
                  <div>
                    <dt className="text-slate-500 font-semibold">Restaurant Name</dt>
                    <dd className="font-bold text-slate-950">
                      {rp?.eatsDetails?.restaurantName || displayBusinessName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Trade License No.</dt>
                    <dd className="font-mono font-bold text-slate-900">
                      {rp?.eatsDetails?.tradeLicenseNumber || rp?.tradeLicenseNumber || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Working Hours</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.eatsDetails?.openTime || partner.timing || '09:00 AM'} –{' '}
                      {rp?.eatsDetails?.closeTime || '11:00 PM'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Delivery Radius</dt>
                    <dd className="font-bold text-slate-900 tabular-nums">
                      {rp?.eatsDetails?.deliveryRadiusKm ?? partner.deliveryRadiusKm ?? 10} KM
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Self Delivery / Prep</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.eatsDetails?.deliveryAvailable || 'Yes'} ·{' '}
                      {rp?.eatsDetails?.preparationTime || '25-35 mins'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Menu Items Added</dt>
                    <dd className="font-bold text-slate-900 tabular-nums">
                      {rp?.eatsDetails?.menuList?.length ?? 0} Items
                    </dd>
                  </div>
                </>
              )}

              {serviceKey === 'mart' && (
                <>
                  <div>
                    <dt className="text-slate-500 font-semibold">Store Name</dt>
                    <dd className="font-bold text-slate-950">
                      {rp?.martDetails?.storeName || displayBusinessName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Trade License No.</dt>
                    <dd className="font-mono font-bold text-slate-900">
                      {rp?.martDetails?.tradeLicenseNumber || rp?.tradeLicenseNumber || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Store Timing</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.martDetails?.openTime || '08:00 AM'} –{' '}
                      {rp?.martDetails?.closeTime || '11:59 PM'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Delivery Mode</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.martDetails?.deliveryType || 'Delivery Available'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500 font-semibold">Store Categories</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.martDetails?.categories?.join(', ') || 'Grocery & Daily Needs'}
                    </dd>
                  </div>
                </>
              )}

              {serviceKey === 'marketplace' && (
                <>
                  <div>
                    <dt className="text-slate-500 font-semibold">Shop Name</dt>
                    <dd className="font-bold text-slate-950">
                      {rp?.marketplaceDetails?.shopName || displayBusinessName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Trade License No.</dt>
                    <dd className="font-mono font-bold text-slate-900">
                      {rp?.marketplaceDetails?.tradeLicenseNumber || rp?.tradeLicenseNumber || 'Optional'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Return Policy</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.marketplaceDetails?.returnAccepted
                        ? `Yes (${rp.marketplaceDetails.returnDays} Days)`
                        : 'No Returns'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Listed Products</dt>
                    <dd className="font-bold text-slate-900 tabular-nums">
                      {rp?.marketplaceDetails?.initialProducts?.length ?? 0} Products
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-500 font-semibold">Categories</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.marketplaceDetails?.categories?.join(', ') || 'General Marketplace'}
                    </dd>
                  </div>
                </>
              )}

              {serviceKey === 'spa' && (
                <>
                  <div>
                    <dt className="text-slate-500 font-semibold">Spa / Salon Name</dt>
                    <dd className="font-bold text-slate-950">
                      {rp?.spaDetails?.spaName || displayBusinessName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Gender Category</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.spaDetails?.genderType || 'Both'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Trade License No.</dt>
                    <dd className="font-mono font-bold text-slate-900">
                      {rp?.spaDetails?.tradeLicenseNumber || rp?.tradeLicenseNumber || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Timing</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.spaDetails?.openTime || '10:00 AM'} –{' '}
                      {rp?.spaDetails?.closeTime || '11:00 PM'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Staff Members</dt>
                    <dd className="font-bold text-slate-900 tabular-nums">
                      {rp?.spaDetails?.staffList?.length ?? 0} Staff
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Services Offered</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.spaDetails?.servicesOffered?.join(', ') || 'Spa & Salon Services'}
                    </dd>
                  </div>
                </>
              )}

              {serviceKey === 'homeservices' && (
                <>
                  <div className="col-span-2">
                    <dt className="text-slate-500 font-semibold">Technician Skills</dt>
                    <dd className="font-bold text-slate-950">
                      {rp?.homeServiceDetails?.skills?.join(', ') || partner.skill || 'General Technician'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Experience</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.homeServiceDetails?.experienceYears || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Visit Charge</dt>
                    <dd className="font-bold text-slate-900 tabular-nums">
                      {rp?.homeServiceDetails?.visitCharge !== undefined
                        ? formatPartnerMoney(rp.homeServiceDetails.visitCharge)
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Per Hour Charge</dt>
                    <dd className="font-bold text-slate-900 tabular-nums">
                      {rp?.homeServiceDetails?.perHourCharge !== undefined
                        ? formatPartnerMoney(rp.homeServiceDetails.perHourCharge)
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Service City</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.homeServiceDetails?.serviceAreaCity || partner.city || '—'}
                    </dd>
                  </div>
                </>
              )}

              {(serviceKey === 'drive' || serviceKey === 'taxi') && (
                <>
                  <div>
                    <dt className="text-slate-500 font-semibold">Vehicle Type / Category</dt>
                    <dd className="font-bold text-slate-950">
                      {serviceKey === 'taxi'
                        ? 'Licensed Taxi'
                        : rp?.driveDetails?.vehicleType ||
                          partnerAccount?.vehicleDetails?.vehicleType ||
                          partner.roleLabel}
                      {rp?.driveDetails?.vehicleCategory
                        ? ` (${rp.driveDetails.vehicleCategory})`
                        : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Plate Number</dt>
                    <dd className="font-mono font-bold text-slate-950">
                      {partner.plateNumber ||
                        rp?.driveDetails?.plateNumber ||
                        rp?.taxiDetails?.plateNumber ||
                        partnerAccount?.vehicleDetails?.vehicleNumberPlate ||
                        '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Make &amp; Model</dt>
                    <dd className="font-semibold text-slate-900">
                      {[
                        rp?.driveDetails?.carCompany || rp?.taxiDetails?.carCompany,
                        partner.vehicleModel ||
                          rp?.driveDetails?.carModel ||
                          rp?.taxiDetails?.carModel,
                        rp?.driveDetails?.carYear || rp?.taxiDetails?.carYear,
                      ]
                        .filter(Boolean)
                        .join(' ') || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Color</dt>
                    <dd className="font-semibold text-slate-900">
                      {partner.vehicleColor ||
                        rp?.driveDetails?.carColor ||
                        rp?.taxiDetails?.carColor ||
                        '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Driving License No.</dt>
                    <dd className="font-mono font-bold text-slate-900">
                      {partner.licenseNumber ||
                        rp?.driveDetails?.drivingLicenseNumber ||
                        rp?.taxiDetails?.drivingLicenseNumber ||
                        '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">License Expiry</dt>
                    <dd className="font-mono text-slate-800">
                      {rp?.driveDetails?.drivingLicenseExpiryDate ||
                        rp?.taxiDetails?.drivingLicenseExpiryDate ||
                        '—'}
                    </dd>
                  </div>
                  {serviceKey === 'taxi' && rp?.taxiDetails?.taxiMeterDetails && (
                    <div className="col-span-2">
                      <dt className="text-slate-500 font-semibold">Taxi Meter Details</dt>
                      <dd className="font-semibold text-slate-900">
                        Meter #{rp.taxiDetails.taxiMeterDetails.meterNumber || '—'} ·{' '}
                        {rp.taxiDetails.taxiMeterDetails.meterType} ·{' '}
                        {rp.taxiDetails.taxiMeterDetails.calibrated ? 'Calibrated' : 'Not Calibrated'}
                      </dd>
                    </div>
                  )}
                </>
              )}
            </dl>
          </div>

          {/* Address & Map */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide border-b border-slate-200 pb-1.5">
              Registered Address &amp; Live GPS Pin
            </h4>
            <div className="space-y-1">
              <div className="text-slate-500 font-semibold">Full Address</div>
              <div className="font-bold text-slate-950">
                {rp?.fullAddress ||
                  rp?.shopAddress ||
                  rp?.eatsDetails?.address ||
                  rp?.martDetails?.address ||
                  rp?.spaDetails?.address ||
                  rp?.marketplaceDetails?.shopAddress ||
                  [partner.area || rp?.area, partner.city || rp?.city, countryMeta?.name]
                    .filter(Boolean)
                    .join(', ') ||
                  'Address not specified'}
              </div>
              <div className="text-slate-600">
                Area: <strong>{partner.area || rp?.area || '—'}</strong> · City:{' '}
                <strong>{partner.city || rp?.city || '—'}</strong> · Country:{' '}
                <strong>{countryMeta?.name || partnerCountryCode}</strong>
              </div>
            </div>
            <LocationPinCard
              apiKey={apiKey}
              quotaExceeded={quotaExceeded}
              lat={mapCoords.lat}
              lng={mapCoords.lng}
              title={displayBusinessName}
              address={
                [partner.area || rp?.area, partner.city || rp?.city, countryMeta?.name]
                  .filter(Boolean)
                  .join(', ') || `${mapCoords.lat.toFixed(4)}, ${mapCoords.lng.toFixed(4)}`
              }
              region={partnerCountryCode}
              heightClass="h-44"
            />
          </div>

          {/* Bank & Mobile Payout Accounts */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
              <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                Payout &amp; Bank Details (For Withdrawal)
              </h4>
              {(rp?.bankDetails?.iban || rp?.bankDetails?.accountNumber || (rp?.savedPayoutAccounts && rp.savedPayoutAccounts.length > 0)) && (
                <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold">
                  Bank Linked
                </span>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              <div>
                <dt className="text-slate-500 font-semibold">Bank Name</dt>
                <dd className="font-bold text-slate-950">
                  {rp?.hasBankAccount === false
                    ? 'No Bank Account (Cash)'
                    : rp?.bankDetails?.bankName || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Account Title</dt>
                <dd className="font-semibold text-slate-900">
                  {rp?.bankDetails?.accountHolderName || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Account Number</dt>
                <dd className="font-mono text-slate-900">
                  {rp?.bankDetails?.accountNumber || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">IBAN / Routing</dt>
                <dd className="font-mono text-slate-900 break-all">
                  {rp?.bankDetails?.iban || '—'}
                </dd>
              </div>
              {(rp?.bankDetails?.branchName || rp?.bankDetails?.swiftCode) && (
                <>
                  <div>
                    <dt className="text-slate-500 font-semibold">Branch Name</dt>
                    <dd className="font-semibold text-slate-900">
                      {rp?.bankDetails?.branchName || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">SWIFT / BIC</dt>
                    <dd className="font-mono text-slate-900">
                      {rp?.bankDetails?.swiftCode || '—'}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt className="text-slate-500 font-semibold">Mobile Pay Method</dt>
                <dd className="font-semibold text-slate-900">
                  {rp?.mobilePaymentMethod || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500 font-semibold">Mobile Pay Number</dt>
                <dd className="font-mono text-slate-900">
                  {rp?.mobilePaymentNumber || rp?.applePayAccount || '—'}
                </dd>
              </div>
            </dl>
            {Array.isArray(rp?.savedPayoutAccounts) && rp.savedPayoutAccounts.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase text-slate-600">
                  Saved Withdraw Accounts Added by Partner ({rp.savedPayoutAccounts.length})
                </div>
                {rp.savedPayoutAccounts.map((sa) => (
                  <div
                    key={sa.id}
                    className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-extrabold text-slate-950">{sa.bankName}</span>{' '}
                      <span className="text-slate-500">({sa.type})</span> ·{' '}
                      <span className="font-semibold text-slate-800">{sa.holderName}</span> ·{' '}
                      <span className="font-mono font-bold text-blue-800 break-all">
                        {sa.accountNumber || sa.mobileNumber || '—'}
                      </span>
                    </div>
                    {sa.isDefault && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black uppercase shrink-0">
                        Default
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2) Complete Documents — Verification Cards + All Uploaded Photos Gallery */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="text-base font-extrabold text-slate-950">
              Complete Documents &amp; Uploaded Photos
            </h3>
            <p className="text-xs text-slate-600">
              All uploaded photos including Shop Photos, Food Safety Certificate, Rider / Driving License, Bike Papers, and ID / CNIC
            </p>
          </div>
          <span className="text-xs font-bold text-slate-700 tabular-nums">
            {uploadedGalleryPhotos.length} Uploaded Photos Found
          </span>
        </div>

        <PartnerDocumentsSection
          partnerId={partner.id}
          partnerName={partner.name}
          serviceId={serviceKey}
          registrationProfile={rp}
          providerDocuments={partner.documents}
          fallbackPhotoUrl={partner.photoUrl}
          canVerify={activeStaff.permissions?.canVerifyDocuments !== false}
          onNotify={onNotify}
          onRegistrationProfileHydrated={(fullRp) => setHydratedRp(fullRp)}
        />

        {uploadedGalleryPhotos.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
              Full Partner Photo Gallery ({uploadedGalleryPhotos.length})
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {uploadedGalleryPhotos.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setZoomScale(1);
                    setLightbox({
                      title: `${partner.name} · ${item.title}`,
                      subtitle: `${serviceLabel} · ${item.category}`,
                      src: item.src,
                      storagePath: item.path,
                    });
                  }}
                  className="rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-500 p-2 text-left flex flex-col gap-1.5 cursor-pointer group transition-colors"
                >
                  <div className="w-full h-28 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                    <img
                      src={
                        item.src && !isDummyOrMissingPhotoUrl(item.src)
                          ? normalizeDocPhotoUrl(item.src, serviceKey)
                          : getServiceDefaultFallbackPhoto(partner.serviceId, item.key)
                      }
                      alt={item.title}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const fallback = getServiceDefaultFallbackPhoto(partner.serviceId, item.key);
                        if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                          e.currentTarget.src = fallback;
                        }
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-slate-900 truncate">
                      {item.title}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 truncate">
                      {item.category}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Full-Size Gallery Photo Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[220] bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-slate-950 truncate">
                  {lightbox.title}
                </h4>
                {lightbox.subtitle && (
                  <p className="text-xs text-slate-600 truncate">{lightbox.subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-900 font-bold cursor-pointer"
                >
                  −
                </button>
                <span className="text-xs font-extrabold text-slate-800 min-w-[44px] text-center tabular-nums">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-900 font-bold cursor-pointer"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center cursor-pointer ml-1"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-950 flex items-center justify-center p-4 min-h-[320px]">
              <img
                src={
                  lightbox.src && !isDummyOrMissingPhotoUrl(lightbox.src)
                    ? normalizeDocPhotoUrl(lightbox.src, serviceKey)
                    : getServiceDefaultFallbackPhoto(partner.serviceId)
                }
                alt={lightbox.title}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const fallback = getServiceDefaultFallbackPhoto(partner.serviceId);
                  if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                    e.currentTarget.src = fallback;
                  }
                }}
                style={{ transform: `scale(${zoomScale})` }}
                className="max-h-[72vh] max-w-full object-contain rounded-lg shadow-2xl transition-transform"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
