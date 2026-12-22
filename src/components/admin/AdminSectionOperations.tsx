import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { useGlobalCurrency } from '../../context/CurrencyContext';
import { getCitiesForCountry, getDefaultCoordsForCountry } from '../../data/countryCityAreasData';
import {
  type AdSlide,
  clampBannerDisplaySeconds,
  DEFAULT_BANNER_DISPLAY_SECONDS,
  MAX_BANNER_DISPLAY_SECONDS,
  MIN_BANNER_DISPLAY_SECONDS,
} from '../../data/servicesData';
import {
  AdminStoredServiceOrder,
  getManagedDeliveryService,
  getManagedTaxiService,
  ManagedServiceItem,
  saveManagedAdSlides,
} from '../../utils/adminServicesStore';
import {
  AdminStaffAccount,
  CouponRule,
  downloadCsvReport,
  EIGHT_SERVICES_CATALOG,
  getCountryCurrencyCode,
  getEffectiveAdminCountryFilter,
  getCompanyWhatsAppNumber,
  getServiceControlModes,
  hasAdminPermission,
  matchesAdminCountryFilter,
  resolveRecordCountryCode,
  runSixHourAutoApproveSweepNow,
  setAdminCountryFilterMode,
  setAllServicesControlMode,
  setAutoApproveDocs6HoursEnabled,
  setAutoVerifyDocumentsEnabled,
  setServiceControlMode,
  SuperAdminPanelState,
  syncCouponToOffers,
  updateCompanyWhatsAppNumber,
  updateAdminReferralAmounts,
  updateSuperAdminState,
  useAdminReferralAmounts,
  useAutoApproveDocs6Hours,
  useCompanyWhatsApp,
} from '../../utils/adminPanelStore';
import { formatAmountForCountry, resolveCountryMeta } from '../../utils/countryMatching';
import { CountryFlagBadge } from '../CountryFlagBadge';
import { ResilientImage } from '../ResilientImage';
import { ActionButton, ConfirmActionModal } from '../ui/ActionButton';
import { AdminPhotoVideoBannerBox } from '../ui/AdminPhotoVideoBannerBox';
import { matchesAdminDateFilter, useAdminDateFilter } from '../../utils/adminDateFilter';
import { useServiceFinance } from '../../utils/serviceFinanceStore';
import { AdminSectionFinance } from './AdminSectionFinance';
import { AdminSectionMapZones } from './AdminSectionMapZones';
import { AdminSectionUdharReportsAlert } from './AdminSectionUdharReportsAlert';
import { AdminServiceBannersPanel } from './AdminServiceBannersPanel';
import { AdminSplashPhotoPanel } from './AdminSplashPhotoPanel';
import { AdminTwaAssetLinksPanel } from './AdminTwaAssetLinksPanel';

type ReviewCategoryFilter =
  | 'ALL'
  | 'eats'
  | 'spa'
  | 'mart'
  | 'marketplace'
  | 'homeservices'
  | 'drive';

const REVIEW_CATEGORY_FILTER_OPTIONS: Array<{
  id: ReviewCategoryFilter;
  label: string;
}> = [
  { id: 'ALL', label: 'ALL' },
  { id: 'eats', label: 'EATS' },
  { id: 'spa', label: 'SPA' },
  { id: 'mart', label: 'GROCERY' },
  { id: 'marketplace', label: 'MARKETPLACE' },
  { id: 'homeservices', label: 'SERVICES' },
  { id: 'drive', label: 'RIDES' },
];

const REVIEW_CATEGORY_DISPLAY_NAMES: Record<string, string> = {
  eats: 'EATS',
  spa: 'SPA Center',
  mart: 'MART',
  marketplace: 'MARKETPLACE',
  homeservices: 'HOME SERVICES',
  drive: 'SMART DRIVE',
};

function normalizeReviewServiceId(serviceId: string): string {
  const s = (serviceId || '').trim().toLowerCase();
  if (s === 'grocery' || s === 'eats_grocery') return 'mart';
  if (s === 'services' || s === 'home_services' || s === 'home-services') return 'homeservices';
  if (s === 'rides' || s === 'smart_drive' || s === 'smart-drive') return 'drive';
  if (s === 'spa_center' || s === 'spa-center') return 'spa';
  return s;
}

function getReviewCategoryLabel(serviceId: string): string {
  const normalized = normalizeReviewServiceId(serviceId);
  return REVIEW_CATEGORY_DISPLAY_NAMES[normalized] || serviceId.toUpperCase();
}

interface AdminSectionOperationsProps {
  section:
    | 'payments'
    | 'payouts'
    | 'promos'
    | 'notifications'
    | 'support'
    | 'reviews'
    | 'city-settings'
    | 'reports';
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  services: ManagedServiceItem[];
  adSlides: AdSlide[];
  orders: AdminStoredServiceOrder[];
  totalCustomers: number;
  onNotify: (msg: string) => void;
}

export function AdminSectionOperations({
  section,
  panel,
  activeStaff,
  services,
  adSlides,
  orders,
  totalCustomers,
  onNotify,
}: AdminSectionOperationsProps) {
  const { formatPrice } = useGlobalCurrency();
  const auto6hEnabled = useAutoApproveDocs6Hours();

  const canBlock = hasAdminPermission(activeStaff, 'canBlockUnblock');
  const canManageArea = hasAdminPermission(activeStaff, 'canManageAreaMap');
  const canManagePhotos = hasAdminPermission(activeStaff, 'canManagePhotos');
  const isSuperAdmin = activeStaff.role === 'super_admin';
  const isSupportOnly = activeStaff.role === 'support_admin';

  const [manualOpCountry, setManualOpCountry] = useState<string>(
    panel.selectedMasterCountry || 'ALL'
  );
  const effectiveOpCountry = getEffectiveAdminCountryFilter(panel, manualOpCountry);
  const defaultSingleCountry = effectiveOpCountry === 'ALL' ? 'AE' : effectiveOpCountry;
  const activeOpCurrency = getCountryCurrencyCode(defaultSingleCountry);
  const liveCompanyWhatsApp = useCompanyWhatsApp();
  const [waDraft, setWaDraft] = useState<string>(() => getCompanyWhatsAppNumber());

  useEffect(() => {
    setWaDraft(liveCompanyWhatsApp);
  }, [liveCompanyWhatsApp]);

  const handleSaveCompanyWhatsApp = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = waDraft.trim();
    if (!cleaned) {
      onNotify('Please enter a valid Company WhatsApp Number.');
      return;
    }
    const saved = updateCompanyWhatsAppNumber(cleaned);
    setWaDraft(saved);
    onNotify(`Company WhatsApp Number updated to ${saved} (Live for Customers & Partners)`);
  };

  // Section 13: Coupon form
  const [cpCountry, setCpCountry] = useState<string>(defaultSingleCountry);
  const [cpCode, setCpCode] = useState('');
  const [cpTitle, setCpTitle] = useState('');
  const [cpPct, setCpPct] = useState('20');
  const [cpMax, setCpMax] = useState('50');
  const [cpMin, setCpMin] = useState('60');
  const [cpStart, setCpStart] = useState('2026-11-24');
  const [cpEnd, setCpEnd] = useState('2026-12-31');
  const [cpServices, setCpServices] = useState<string[]>(['spa', 'eats']);
  const [cpCities, setCpCities] = useState<string[]>(() =>
    getCitiesForCountry(defaultSingleCountry).slice(0, 2).map((c) => c.name)
  );
  const [cpFirstOrder, setCpFirstOrder] = useState(false);
  const [cpFestival, setCpFestival] = useState('');

  const referralAmounts = useAdminReferralAmounts();
  const [customerRefDraft, setCustomerRefDraft] = useState(() =>
    String(referralAmounts.customerAmount)
  );
  const [partnerRefDraft, setPartnerRefDraft] = useState(() =>
    String(referralAmounts.partnerAmount)
  );
  const [welcomeRefDraft, setWelcomeRefDraft] = useState(() =>
    String(referralAmounts.customerWelcomeAmount)
  );

  useEffect(() => {
    setCustomerRefDraft(String(referralAmounts.customerAmount));
    setPartnerRefDraft(String(referralAmounts.partnerAmount));
    setWelcomeRefDraft(String(referralAmounts.customerWelcomeAmount));
  }, [
    referralAmounts.customerAmount,
    referralAmounts.partnerAmount,
    referralAmounts.customerWelcomeAmount,
  ]);

  // Section 13: Push, App Update Card & Banners
  const [pushTitle, setPushTitle] = useState('');
  const [pushMsg, setPushMsg] = useState('');
  const [pushTargetType, setPushTargetType] = useState<'All' | 'Service' | 'CityArea'>('All');
  const [pushTargetVal, setPushTargetVal] = useState('All Users');
  const [appUpdTitle, setAppUpdTitle] = useState('New App Update Available');
  const [appUpdVersion, setAppUpdVersion] = useState('1.1.0');
  const [appUpdMessage, setAppUpdMessage] = useState(
    'A newer version of Smart Choice is ready. Tap Update Now for the latest features & fixes.'
  );
  const [appUpdTargetRole, setAppUpdTargetRole] = useState<'all' | 'customer' | 'partner'>('all');
  const [appUpdBusy, setAppUpdBusy] = useState(false);
  const [activeReleaseSummary, setActiveReleaseSummary] = useState<string | null>(null);

  useEffect(() => {
    if (section !== 'notifications') return;
    let active = true;
    void fetch('/api/app-version', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            release?: { versionLabel?: string; targetRole?: string; title?: string; message?: string } | null;
          } | null
        ) => {
          if (!active || !data?.release) return;
          const r = data.release;
          const roleTxt =
            r.targetRole === 'customer'
              ? 'Customers'
              : r.targetRole === 'partner'
                ? 'Partners'
                : 'Customers & Partners';
          setActiveReleaseSummary(
            `Active: Version ${r.versionLabel || 'Latest'} for ${roleTxt}`
          );
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [section]);

  const [newAdLabel, setNewAdLabel] = useState('');
  const [newAdSvc, setNewAdSvc] = useState('eats');
  const [newAdType, setNewAdType] = useState<'photo' | 'video'>('photo');
  const [newAdDisplaySeconds, setNewAdDisplaySeconds] = useState<string>(
    String(DEFAULT_BANNER_DISPLAY_SECONDS)
  );
  const [editingTimeAdId, setEditingTimeAdId] = useState<string | null>(null);
  const [editingTimeDraft, setEditingTimeDraft] = useState<string>(
    String(DEFAULT_BANNER_DISPLAY_SECONDS)
  );
  const [editingMediaAdId, setEditingMediaAdId] = useState<string | null>(null);
  const [newAdUrl, setNewAdUrl] = useState('');
  const [newAdVideoUrl, setNewAdVideoUrl] = useState('');
  const adGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedAdPreview, setUploadedAdPreview] = useState('');
  const [uploadedAdUrl, setUploadedAdUrl] = useState('');
  const [uploadedAdFileName, setUploadedAdFileName] = useState('');
  const [isUploadingAdMedia, setIsUploadingAdMedia] = useState(false);

  const clearUploadedAdMedia = () => {
    if (uploadedAdPreview.startsWith('blob:')) {
      URL.revokeObjectURL(uploadedAdPreview);
    }
    setUploadedAdPreview('');
    setUploadedAdUrl('');
    setUploadedAdFileName('');
    if (adGalleryInputRef.current) {
      adGalleryInputRef.current.value = '';
    }
  };

  const handleBannerGalleryChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideoFile =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg|3gp)$/i.test(file.name);
    const isImageFile =
      file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);

    if (!isVideoFile && !isImageFile) {
      onNotify('Please select a photo or video file from gallery.');
      e.target.value = '';
      return;
    }

    const detectedType: 'photo' | 'video' = isVideoFile ? 'video' : 'photo';
    setNewAdType(detectedType);

    if (uploadedAdPreview.startsWith('blob:')) {
      URL.revokeObjectURL(uploadedAdPreview);
    }
    const localPreviewUrl = URL.createObjectURL(file);
    setUploadedAdPreview(localPreviewUrl);
    setUploadedAdFileName(file.name);
    setUploadedAdUrl('');
    setIsUploadingAdMedia(true);

    try {
      const res = await fetch('/api/admin/upload-ad-media', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || (detectedType === 'video' ? 'video/mp4' : 'image/jpeg'),
          'X-File-Name': encodeURIComponent(
            file.name || (detectedType === 'video' ? 'banner_video.mp4' : 'banner_photo.jpg')
          ),
        },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        setUploadedAdUrl(data.url);
        onNotify(`${detectedType === 'video' ? 'Video' : 'Photo'} loaded from gallery.`);
        return;
      }
      if (detectedType === 'photo' && file.size <= 4 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setUploadedAdUrl(reader.result);
            setUploadedAdPreview(reader.result);
          }
        };
        reader.readAsDataURL(file);
      } else {
        onNotify(data.error || 'Could not upload media file.');
      }
    } catch {
      if (newAdType === 'photo' && file.size <= 4 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setUploadedAdUrl(reader.result);
            setUploadedAdPreview(reader.result);
          }
        };
        reader.readAsDataURL(file);
      } else {
        onNotify('Upload error while reading gallery media.');
      }
    } finally {
      setIsUploadingAdMedia(false);
      e.target.value = '';
    }
  };

  // Section 14: Support Ticket reply & penalty
  const [activeTicketId, setActiveTicketId] = useState<string>(panel.tickets[0]?.id ?? '');
  const [replyText, setReplyText] = useState('');

  // Section 16: New City/Area
  const [newCity, setNewCity] = useState(() => getCitiesForCountry(defaultSingleCountry)[0]?.name || 'Dubai');
  const [newAreaName, setNewAreaName] = useState('');
  const [newLat, setNewLat] = useState(() => String(getDefaultCoordsForCountry(defaultSingleCountry).lat));
  const [newLng, setNewLng] = useState(() => String(getDefaultCoordsForCountry(defaultSingleCountry).lng));

  useEffect(() => {
    const target = effectiveOpCountry === 'ALL' ? 'AE' : effectiveOpCountry;
    setCpCountry(target);
    const cities = getCitiesForCountry(target);
    setCpCities(cities.slice(0, 2).map((c) => c.name));
    if (cities[0]) {
      setNewCity(cities[0].name);
      setNewLat(String(cities[0].lat));
      setNewLng(String(cities[0].lng));
    }
  }, [effectiveOpCountry]);

  // Section 16: Ratings & Reviews category filter
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<ReviewCategoryFilter>('ALL');

  // Section 17: Report period + global Admin Date Filter
  const [reportPeriod, setReportPeriod] = useState<'Daily' | 'Weekly' | 'Monthly'>('Weekly');
  const { dateRange } = useAdminDateFilter();
  const financeForReports = useServiceFinance();

  // Custom React Delete / Block confirmation state (never window.confirm)
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    variant: 'delete' | 'block';
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  // ==================== 11 & 12. 6-SERVICE PAYMENT, COMMISSION & PAYOUTS ====================
  if (section === 'payments') {
    return (
      <AdminSectionFinance
        mode="commission-payments"
        panel={panel}
        activeStaff={activeStaff}
        onNotify={onNotify}
      />
    );
  }

  if (section === 'payouts') {
    return (
      <AdminSectionFinance
        mode="payouts"
        panel={panel}
        activeStaff={activeStaff}
        onNotify={onNotify}
      />
    );
  }

  // ==================== 12. PROMO, COUPON & OFFER ====================
  if (section === 'promos') {
    const toggleCouponService = (id: string) => {
      setCpServices((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };
    const toggleCouponCity = (city: string) => {
      setCpCities((prev) => (prev.includes(city) ? prev.filter((x) => x !== city) : [...prev, city]));
    };
    const availableCouponCities = getCitiesForCountry(cpCountry);
    const filteredCoupons = panel.coupons.filter((cp) =>
      matchesAdminCountryFilter(
        { countryCode: cp.countryCode, city: cp.cities[0] },
        effectiveOpCountry
      )
    );
    const cpCountryMeta = panel.masterCountries.find(
      (c) => c.code.toUpperCase() === cpCountry.toUpperCase()
    );

    return (
      <div className="space-y-5">
        {/* Country Filter Toggle Bar */}
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-bold text-slate-900">
            Country Isolation:{' '}
            <span className="text-orange-700">
              {effectiveOpCountry === 'ALL' ? 'ALL COUNTRIES' : `${cpCountryMeta?.flag || ''} ${cpCountryMeta?.name || effectiveOpCountry}`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('automatic');
                onNotify('Automatic Country Mode Activated');
              }}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer border ${
                panel.adminCountryFilterMode !== 'manual'
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-50 text-slate-800 border-slate-300'
              }`}
            >
              Automatic
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminCountryFilterMode('manual');
                onNotify('Manual Country Mode Activated');
              }}
              className={`px-2.5 py-1 rounded-lg font-extrabold cursor-pointer border ${
                panel.adminCountryFilterMode === 'manual'
                  ? 'bg-blue-600 text-white border-blue-700'
                  : 'bg-slate-50 text-slate-800 border-slate-300'
              }`}
            >
              Manual
            </button>
            {panel.adminCountryFilterMode === 'manual' &&
              [
                { code: 'ALL', label: 'ALL' },
                { code: 'AE', label: '🇦🇪 UAE' },
                { code: 'PK', label: '🇵🇰 Pakistan' },
                { code: 'IR', label: '🇮🇷 Iran' },
                { code: 'US', label: '🇺🇸 USA' },
              ].map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setManualOpCountry(c.code)}
                  className={`px-2 py-1 rounded-lg font-bold border cursor-pointer ${
                    effectiveOpCountry === c.code
                      ? 'bg-orange-500 text-white border-orange-600'
                      : 'bg-white text-slate-800 border-slate-300'
                  }`}
                >
                  {c.label}
                </button>
              ))}
          </div>
        </section>

        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">
              Create Promo Coupon (Country, Service &amp; City Targeted)
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-900">
              <span>Country:</span>
              <select
                value={cpCountry}
                onChange={(e) => {
                  const next = e.target.value;
                  setCpCountry(next);
                  setCpCities(getCitiesForCountry(next).slice(0, 2).map((c) => c.name));
                }}
                className="bg-emerald-50 border border-emerald-400 rounded-lg px-2.5 py-1 font-bold text-emerald-950"
              >
                {panel.masterCountries.map((mc) => (
                  <option key={mc.code} value={mc.code}>
                    {mc.flag} {mc.name} ({mc.currency})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!cpCode.trim() || !cpTitle.trim()) {
                onNotify('Enter coupon code and offer title.');
                return;
              }
              const defaultCity = availableCouponCities[0]?.name || 'Dubai';
              const newCoupon: CouponRule = {
                id: `cp-${Date.now()}`,
                countryCode: cpCountry,
                code: cpCode.trim().toUpperCase(),
                title: cpTitle.trim(),
                discountPct: Number(cpPct) || 15,
                maxDiscount: Number(cpMax) || 50,
                minOrder: Number(cpMin) || 0,
                startDate: cpStart,
                endDate: cpEnd,
                services: cpServices.length > 0 ? cpServices : ['eats'],
                cities: cpCities.length > 0 ? cpCities : [defaultCity],
                firstOrderOnly: cpFirstOrder,
                festivalName: cpFestival.trim() || undefined,
              };
              updateSuperAdminState((prev) => ({
                ...prev,
                coupons: [newCoupon, ...prev.coupons],
              }));
              syncCouponToOffers(newCoupon);
              setCpCode('');
              setCpTitle('');
              onNotify(
                `Coupon ${newCoupon.code} Saved For ${cpCountryMeta?.name || cpCountry} Only!`
              );
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={cpCode}
                onChange={(e) => setCpCode(e.target.value)}
                placeholder="Coupon Code (e.g. DUBAI25) *"
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 uppercase"
              />
              <input
                type="text"
                value={cpTitle}
                onChange={(e) => setCpTitle(e.target.value)}
                placeholder="Offer Title (e.g. Festival 25% Off) *"
                className="sm:col-span-2 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
              />
              <input
                type="number"
                value={cpPct}
                onChange={(e) => setCpPct(e.target.value)}
                placeholder="Discount %"
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
              />
              <input
                type="number"
                value={cpMax}
                onChange={(e) => setCpMax(e.target.value)}
                placeholder="Max Discount"
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
              />
              <input
                type="number"
                value={cpMin}
                onChange={(e) => setCpMin(e.target.value)}
                placeholder="Minimum Order"
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
              />
              <input
                type="date"
                value={cpStart}
                onChange={(e) => setCpStart(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
              <input
                type="date"
                value={cpEnd}
                onChange={(e) => setCpEnd(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
              <input
                type="text"
                value={cpFestival}
                onChange={(e) => setCpFestival(e.target.value)}
                placeholder="Festival Tag (Optional)"
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3 space-y-1.5">
                <div className="text-slate-900 font-bold">Select Applicable Services:</div>
                <div className="flex flex-wrap gap-2">
                  {services.map((s) => (
                    <label key={s.id} className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cpServices.includes(s.id)}
                        onChange={() => toggleCouponService(s.id)}
                        className="accent-orange-500"
                      />
                      <span className="text-slate-900 font-medium">{s.title}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3 space-y-1.5">
                <div className="text-slate-900 font-bold">
                  Select Cities ({cpCountryMeta?.flag || ''} {cpCountryMeta?.name || cpCountry}):
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableCouponCities.map((c) => (
                    <label key={c.name} className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cpCities.includes(c.name)}
                        onChange={() => toggleCouponCity(c.name)}
                        className="accent-orange-500"
                      />
                      <span className="text-slate-900 font-medium">{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-900 font-semibold">
                <input
                  type="checkbox"
                  checked={cpFirstOrder}
                  onChange={(e) => setCpFirstOrder(e.target.checked)}
                  className="accent-orange-500"
                />
                <span>First Order Offer Only</span>
              </label>
              <ActionButton
                type="submit"
                variant="add"
                size="sm"
                onClick={() => {
                  if (!cpCode.trim() || !cpTitle.trim()) {
                    onNotify('Enter coupon code and offer title.');
                    return false;
                  }
                  return true;
                }}
              >
                Publish Coupon &amp; Sync Offer
              </ActionButton>
            </div>
          </form>
        </section>

        {/* Active Coupons List */}
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-950">
            Active Coupons ({filteredCoupons.length}) · {effectiveOpCountry}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filteredCoupons.map((cp) => {
              const cc = resolveRecordCountryCode({ countryCode: cp.countryCode, city: cp.cities[0] });
              const mc = panel.masterCountries.find((m) => m.code.toUpperCase() === cc);
              return (
              <div
                key={cp.id}
                className="rounded-lg bg-orange-50 border border-orange-200 p-3 flex items-start justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-extrabold text-orange-700">
                    {mc ? `${mc.flag} ${mc.name} · ` : `${cc} · `}
                    {cp.code} · {cp.discountPct}% OFF (Max {formatPrice(cp.maxDiscount)})
                  </div>
                  <div className="text-slate-950 font-bold mt-0.5">{cp.title}</div>
                  <div className="text-slate-700 mt-0.5">
                    Services: {cp.services.join(', ').toUpperCase()} · Cities: {cp.cities.join(', ')}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {cp.startDate} to {cp.endDate}
                    {cp.firstOrderOnly && ' · First Order Only'}
                    {cp.festivalName && ` · ${cp.festivalName}`}
                  </div>
                </div>
                <ActionButton
                  variant="delete"
                  size="xs"
                  flashSuccess={false}
                  onClick={() =>
                    setPendingConfirm({
                      title: 'Delete Promo Coupon?',
                      message: `Are you sure you want to delete coupon "${cp.code}"?`,
                      variant: 'delete',
                      confirmLabel: 'Yes, Delete',
                      onConfirm: () => {
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          coupons: prev.coupons.filter((c) => c.id !== cp.id),
                        }));
                        onNotify(`Deleted coupon ${cp.code} ✅`);
                        setPendingConfirm(null);
                      },
                    })
                  }
                >
                  Delete
                </ActionButton>
              </div>
              );
            })}
          </div>
          <ConfirmActionModal
            isOpen={Boolean(pendingConfirm)}
            title={pendingConfirm?.title}
            message={pendingConfirm?.message || ''}
            confirmVariant={pendingConfirm?.variant || 'delete'}
            confirmLabel={pendingConfirm?.confirmLabel || 'Yes, Confirm'}
            onCancel={() => setPendingConfirm(null)}
            onConfirm={() => pendingConfirm?.onConfirm()}
          />
        </section>

        {/* Refer & Earn (Customer & Partner Custom Referral Amounts) */}
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-950">
              Refer &amp; Earn Rewards (Customer &amp; Partner)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Admin apni marzi se Customer aur Partner ki alag alag referral amount set kar sakta hai.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">
                Customer Referral Amount ({activeOpCurrency})
              </span>
              <input
                type="number"
                min={0}
                step="any"
                value={customerRefDraft}
                onChange={(e) => setCustomerRefDraft(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">
                Partner Referral Amount ({activeOpCurrency})
              </span>
              <input
                type="number"
                min={0}
                step="any"
                value={partnerRefDraft}
                onChange={(e) => setPartnerRefDraft(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">
                Invited Friend Bonus ({activeOpCurrency})
              </span>
              <input
                type="number"
                min={0}
                step="any"
                value={welcomeRefDraft}
                onChange={(e) => setWelcomeRefDraft(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold tabular-nums"
              />
            </label>
            <ActionButton
              variant="save"
              size="sm"
              onClick={() => {
                const saved = updateAdminReferralAmounts({
                  customerAmount: Math.max(0, Number(customerRefDraft) || 0),
                  partnerAmount: Math.max(0, Number(partnerRefDraft) || 0),
                  customerWelcomeAmount: Math.max(0, Number(welcomeRefDraft) || 0),
                });
                onNotify(
                  `Referral amounts saved: Customer ${activeOpCurrency} ${saved.customerAmount} · Partner ${activeOpCurrency} ${saved.partnerAmount} ✅`
                );
              }}
            >
              Save Referral Amounts
            </ActionButton>
          </div>
        </section>
      </div>
    );
  }

  // ==================== 13. NOTIFICATION & BANNER ====================
  if (section === 'notifications') {
    const handlePublishAppUpdate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (appUpdBusy) return;
      setAppUpdBusy(true);
      try {
        const res = await fetch('/api/app-release/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: appUpdTitle.trim() || 'New App Update Available',
            versionLabel: appUpdVersion.trim() || 'Latest',
            message: appUpdMessage.trim(),
            targetRole: appUpdTargetRole,
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          release?: { versionLabel?: string; targetRole?: string; title?: string } | null;
        } | null;
        if (!res.ok || !data?.ok) {
          onNotify('Could not publish app update notification.');
          return;
        }
        const roleTxt =
          appUpdTargetRole === 'all'
            ? 'Customers & Partners'
            : appUpdTargetRole === 'customer'
              ? 'Customers'
              : 'Partners';
        setActiveReleaseSummary(
          `Active: Version ${data.release?.versionLabel || appUpdVersion} for ${roleTxt}`
        );
        onNotify(`App Update notification published inside cards for ${roleTxt}.`);
      } catch {
        onNotify('Network error while publishing app update.');
      } finally {
        setAppUpdBusy(false);
      }
    };

    const handleClearAppUpdate = async () => {
      if (appUpdBusy) return;
      setAppUpdBusy(true);
      try {
        const res = await fetch('/api/app-release/clear', { method: 'POST' });
        if (res.ok) {
          setActiveReleaseSummary(null);
          onNotify('Active app update card notification cleared.');
        } else {
          onNotify('Could not clear app update notification.');
        }
      } catch {
        onNotify('Network error clearing app update notification.');
      } finally {
        setAppUpdBusy(false);
      }
    };

    return (
      <div className="space-y-5">
        {/* App Splash Screen Photo (2s Full-Screen Intro) */}
        <AdminSplashPhotoPanel canEdit={canManagePhotos} onNotify={onNotify} />

        {/* Live In-Card App Update Notification (Customer & Partner) */}
        <section className="rounded-xl bg-white border border-orange-200 shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950">
                App Update Notification Card (Customer &amp; Partner)
              </h3>
              <p className="text-[11px] text-slate-500">
                Shows an update notification card with an Update Now button inside the app cards.
              </p>
            </div>
            {activeReleaseSummary && (
              <span className="text-[11px] font-semibold text-emerald-700">
                {activeReleaseSummary}
              </span>
            )}
          </div>
          <form onSubmit={handlePublishAppUpdate} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <input
              type="text"
              value={appUpdTitle}
              onChange={(e) => setAppUpdTitle(e.target.value)}
              placeholder="Update Title *"
              className="sm:col-span-2 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
            <input
              type="text"
              value={appUpdVersion}
              onChange={(e) => setAppUpdVersion(e.target.value)}
              placeholder="Version (e.g. 1.1.0)"
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
            <select
              value={appUpdTargetRole}
              onChange={(e) => setAppUpdTargetRole(e.target.value as 'all' | 'customer' | 'partner')}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
            >
              <option value="all">Customer &amp; Partner (Both)</option>
              <option value="customer">Customer Only</option>
              <option value="partner">Partner Only</option>
            </select>
            <input
              type="text"
              value={appUpdMessage}
              onChange={(e) => setAppUpdMessage(e.target.value)}
              placeholder="Update Message *"
              className="sm:col-span-2 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
            <div className="sm:col-span-3 flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={appUpdBusy}
                className="flex-1 min-w-[180px] min-h-[40px] px-4 py-2 rounded-lg bg-[#ff6b35] hover:bg-[#ea580c] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {appUpdBusy ? 'Publishing...' : 'Publish App Update Card'}
              </button>
              <button
                type="button"
                disabled={appUpdBusy}
                onClick={() => {
                  void handleClearAppUpdate();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Clear Active Notice
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-950">Send Targeted Push Notification</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!pushTitle.trim() || !pushMsg.trim()) return;
              updateSuperAdminState((prev) => ({
                ...prev,
                notifications: [
                  {
                    id: `push-${Date.now()}`,
                    countryCode: effectiveOpCountry,
                    title: pushTitle.trim(),
                    message: pushMsg.trim(),
                    targetType: pushTargetType,
                    targetValue: pushTargetVal,
                    sentAt: 'Just now',
                  },
                  ...prev.notifications,
                ],
              }));
              setPushTitle('');
              setPushMsg('');
              onNotify(`Push notification sent to ${pushTargetVal}.`);
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
          >
            <input
              type="text"
              value={pushTitle}
              onChange={(e) => setPushTitle(e.target.value)}
              placeholder="Notification Title *"
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
            <div className="flex gap-2">
              <select
                value={pushTargetType}
                onChange={(e) => {
                  const t = e.target.value as 'All' | 'Service' | 'CityArea';
                  setPushTargetType(t);
                  setPushTargetVal(t === 'All' ? 'All Users' : t === 'Service' ? 'SPA Center' : 'Dubai');
                }}
                className="bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
              >
                <option value="All">All Users</option>
                <option value="Service">One Service Users</option>
                <option value="CityArea">One City / Area</option>
              </select>
              {pushTargetType !== 'All' && (
                <input
                  type="text"
                  value={pushTargetVal}
                  onChange={(e) => setPushTargetVal(e.target.value)}
                  className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              )}
            </div>
            <input
              type="text"
              value={pushMsg}
              onChange={(e) => setPushMsg(e.target.value)}
              placeholder="Push Notification Message *"
              className="sm:col-span-2 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
            <div className="sm:col-span-2">
              <ActionButton
                type="submit"
                variant="save"
                size="md"
                fullWidth
                onClick={() => {
                  if (!pushTitle.trim() || !pushMsg.trim()) {
                    onNotify('Enter notification title and message.');
                    return false;
                  }
                  return true;
                }}
              >
                Send Push Campaign
              </ActionButton>
            </div>
          </form>
        </section>

        {/* SMS / WhatsApp Templates */}
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-950">SMS &amp; WhatsApp Templates</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">SMS Template</span>
              <textarea
                rows={2}
                value={panel.smsTemplate}
                onChange={(e) =>
                  updateSuperAdminState((prev) => ({ ...prev, smsTemplate: e.target.value }))
                }
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-900 block">WhatsApp Template</span>
              <textarea
                rows={2}
                value={panel.whatsappTemplate}
                onChange={(e) =>
                  updateSuperAdminState((prev) => ({ ...prev, whatsappTemplate: e.target.value }))
                }
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-900"
              />
            </label>
          </div>
        </section>

        {/* All 6 Service App Banners (Photo / Video · ON / STOP) */}
        <AdminServiceBannersPanel canEdit={canManagePhotos} onNotify={onNotify} />

        {/* Home Moving Hero Banner Management */}
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-950">
            Home Page Banner Ads ({adSlides.length})
          </h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isUploadingAdMedia) {
                onNotify('Please wait while your selected file finishes uploading.');
                return;
              }
              if (newAdType === 'video') {
                const finalVideoUrl = uploadedAdUrl.trim() || newAdVideoUrl.trim();
                if (!finalVideoUrl) {
                  onNotify('Choose a video from gallery or enter a Banner Video URL.');
                  return;
                }
                const displaySec = clampBannerDisplaySeconds(newAdDisplaySeconds);
                saveManagedAdSlides([
                  {
                    id: `ad-${Date.now()}`,
                    serviceId: newAdSvc,
                    alt: newAdLabel.trim() || 'Smart Choice Video Ad',
                    imageUrl: '',
                    mediaType: 'video',
                    videoUrl: finalVideoUrl,
                    displaySeconds: displaySec,
                    bgColor: '#000000',
                    aspectClass: 'aspect-video',
                    fallbackGradient: 'from-orange-100 to-amber-50',
                    label: (newAdLabel.trim() || 'VIDEO PROMO').toUpperCase(),
                  },
                  ...adSlides,
                ]);
                setNewAdLabel('');
                setNewAdVideoUrl('');
                setNewAdDisplaySeconds(String(DEFAULT_BANNER_DISPLAY_SECONDS));
                clearUploadedAdMedia();
                onNotify(`New video banner added (${displaySec} Sec) to Home Hero reel!`);
                return;
              }
              const finalPhotoUrl = uploadedAdUrl.trim() || newAdUrl.trim();
              if (!finalPhotoUrl) {
                onNotify('Choose a photo from gallery or enter a Banner Photo URL.');
                return;
              }
              const displaySec = clampBannerDisplaySeconds(newAdDisplaySeconds);
              saveManagedAdSlides([
                {
                  id: `ad-${Date.now()}`,
                  serviceId: newAdSvc,
                  alt: newAdLabel.trim() || 'Smart Choice Ad',
                  imageUrl: finalPhotoUrl,
                  mediaType: 'photo',
                  displaySeconds: displaySec,
                  bgColor: '#ffffff',
                  aspectClass: 'aspect-video',
                  fallbackGradient: 'from-orange-100 to-amber-50',
                  label: (newAdLabel.trim() || 'PROMO').toUpperCase(),
                },
                ...adSlides,
              ]);
              setNewAdLabel('');
              setNewAdUrl('');
              setNewAdDisplaySeconds(String(DEFAULT_BANNER_DISPLAY_SECONDS));
              clearUploadedAdMedia();
              onNotify(`New banner added (${displaySec} Sec) to Home Hero reel!`);
            }}
            className="space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newAdLabel}
                onChange={(e) => setNewAdLabel(e.target.value)}
                placeholder="Banner Label"
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
              />
              <select
                value={newAdSvc}
                onChange={(e) => setNewAdSvc(e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-lg px-3 py-2">
                <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                  Banner Type
                </span>
                <select
                  aria-label="Banner Type"
                  value={newAdType}
                  onChange={(e) => {
                    setNewAdType(e.target.value as 'photo' | 'video');
                    clearUploadedAdMedia();
                  }}
                  className="flex-1 min-w-0 bg-transparent text-slate-900 font-semibold outline-none"
                >
                  <option value="photo">Photo</option>
                  <option value="video">Video</option>
                </select>
              </div>
            </div>

            {/* Banner Show Time (Seconds) */}
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold text-slate-900 block">
                  Banner Show Time (Seconds)
                </span>
                <span className="text-[10px] font-medium text-slate-500">
                  Min {MIN_BANNER_DISPLAY_SECONDS}s · Max {MAX_BANNER_DISPLAY_SECONDS}s · Default{' '}
                  {DEFAULT_BANNER_DISPLAY_SECONDS}s
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white overflow-hidden">
                  <button
                    type="button"
                    aria-label="Decrease banner show time"
                    onClick={() =>
                      setNewAdDisplaySeconds(
                        String(
                          Math.max(
                            MIN_BANNER_DISPLAY_SECONDS,
                            clampBannerDisplaySeconds(newAdDisplaySeconds) - 1
                          )
                        )
                      )
                    }
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-sm cursor-pointer border-r border-slate-300"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    aria-label="Banner Show Time (Seconds)"
                    min={MIN_BANNER_DISPLAY_SECONDS}
                    max={MAX_BANNER_DISPLAY_SECONDS}
                    value={newAdDisplaySeconds}
                    onChange={(e) => setNewAdDisplaySeconds(e.target.value)}
                    onBlur={() =>
                      setNewAdDisplaySeconds(
                        String(clampBannerDisplaySeconds(newAdDisplaySeconds))
                      )
                    }
                    className="w-16 text-center py-1.5 text-xs font-black text-slate-950 bg-white outline-none tabular-nums"
                  />
                  <span className="pr-2 text-[11px] font-bold text-slate-500">Sec</span>
                  <button
                    type="button"
                    aria-label="Increase banner show time"
                    onClick={() =>
                      setNewAdDisplaySeconds(
                        String(
                          Math.min(
                            MAX_BANNER_DISPLAY_SECONDS,
                            clampBannerDisplaySeconds(newAdDisplaySeconds) + 1
                          )
                        )
                      )
                    }
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-sm cursor-pointer border-l border-slate-300"
                  >
                    +
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {[3, 5, 10, 15, 30].map((secPreset) => {
                    const active = clampBannerDisplaySeconds(newAdDisplaySeconds) === secPreset;
                    return (
                      <button
                        key={secPreset}
                        type="button"
                        onClick={() => setNewAdDisplaySeconds(String(secPreset))}
                        className={`px-2 py-1 rounded text-[11px] font-bold border cursor-pointer ${
                          active
                            ? 'bg-orange-600 border-orange-700 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {secPreset}s
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <input
              ref={adGalleryInputRef}
              type="file"
              accept="image/*,video/*"
              disabled={!canManagePhotos}
              onChange={handleBannerGalleryChange}
              className="hidden"
            />

            <button
              type="button"
              disabled={!canManagePhotos}
              onClick={() => adGalleryInputRef.current?.click()}
              className="w-full min-h-[128px] rounded-xl border-2 border-dashed border-orange-300 bg-orange-50/40 hover:bg-orange-50 hover:border-orange-500 transition-colors p-3 flex flex-col items-center justify-center gap-2 text-center cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {uploadedAdPreview ? (
                <div className="w-full max-w-sm space-y-2">
                  <div className="aspect-video w-full rounded-lg overflow-hidden bg-black/5 border border-slate-300 relative">
                    {newAdType === 'video' ? (
                      <video
                        src={uploadedAdPreview}
                        muted
                        loop
                        autoPlay
                        playsInline
                        controls
                        className="w-full h-full object-cover block"
                      />
                    ) : (
                      <img
                        src={uploadedAdPreview}
                        alt={uploadedAdFileName || 'Selected Banner Preview'}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover block"
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-semibold text-slate-800">
                      {isUploadingAdMedia
                        ? `Uploading ${uploadedAdFileName}...`
                        : `${uploadedAdFileName} (Tap box to change)`}
                    </span>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        clearUploadedAdMedia();
                      }}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') {
                          ev.stopPropagation();
                          clearUploadedAdMedia();
                        }
                      }}
                      className="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold shrink-0"
                    >
                      Clear
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[28px] text-orange-600">
                    {newAdType === 'video' ? 'video_library' : 'add_photo_alternate'}
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    Choose Photo or Video from Gallery
                  </span>
                  <span className="text-[11px] font-medium text-slate-600">
                    {newAdType === 'video'
                      ? 'Tap to open gallery and select a video file'
                      : 'Tap to open gallery and select a photo file'}
                  </span>
                </>
              )}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              {newAdType === 'photo' ? (
                <input
                  type="text"
                  disabled={!canManagePhotos}
                  value={newAdUrl}
                  onChange={(e) => setNewAdUrl(e.target.value)}
                  placeholder="Banner Photo URL (Optional)"
                  className="sm:col-span-3 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 disabled:bg-slate-100"
                />
              ) : (
                <input
                  type="url"
                  disabled={!canManagePhotos}
                  value={newAdVideoUrl}
                  onChange={(e) => setNewAdVideoUrl(e.target.value)}
                  placeholder="Banner Video URL (Optional)"
                  className="sm:col-span-3 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 disabled:bg-slate-100"
                />
              )}
              <ActionButton
                type="submit"
                variant="add"
                size="sm"
                fullWidth
                disabled={!canManagePhotos || isUploadingAdMedia}
              >
                {isUploadingAdMedia ? 'Uploading...' : 'Add Banner'}
              </ActionButton>
            </div>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {adSlides.map((ad) => {
              const adSeconds = clampBannerDisplaySeconds(ad.displaySeconds);
              const isEditingThisTime = editingTimeAdId === ad.id;
              const isEditingThisMedia = editingMediaAdId === ad.id;
              const isSlideEnabled = ad.enabled !== false;
              return (
                <div
                  key={ad.id}
                  className={`rounded-lg border p-2.5 space-y-2 ${
                    isSlideEnabled
                      ? 'bg-[#F5F7FA] border-slate-200'
                      : 'bg-rose-50/60 border-rose-300'
                  }`}
                >
                  <div className="aspect-video rounded overflow-hidden bg-white border border-slate-200 relative">
                    {ad.mediaType === 'video' && ad.videoUrl ? (
                      <>
                        <video
                          src={ad.videoUrl}
                          muted
                          loop
                          autoPlay
                          playsInline
                          preload="metadata"
                          className={`w-full h-full object-cover block ${
                            !isSlideEnabled ? 'opacity-40 grayscale' : ''
                          }`}
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold uppercase">
                          Video
                        </span>
                      </>
                    ) : (
                      <ResilientImage
                        src={ad.imageUrl}
                        alt={ad.alt}
                        className={`w-full h-full object-cover block ${
                          !isSlideEnabled ? 'opacity-40 grayscale' : ''
                        }`}
                        fallbackGradient={ad.fallbackGradient}
                      />
                    )}
                    <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[9px] font-bold tabular-nums">
                      {adSeconds} Sec
                    </span>
                    {!isSlideEnabled && (
                      <div className="absolute inset-0 bg-slate-950/40 flex items-center justify-center">
                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold">
                          STOPPED (OFF)
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-slate-950 truncate" title={`${ad.label} - ${adSeconds} Sec`}>
                      {ad.label} - {adSeconds} Sec
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase shrink-0 ${
                        isSlideEnabled
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isSlideEnabled ? 'ON' : 'STOPPED'}
                    </span>
                  </div>

                  {isEditingThisTime && (
                    <div className="rounded bg-white border border-blue-300 p-1.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingTimeDraft(
                              String(
                                Math.max(
                                  MIN_BANNER_DISPLAY_SECONDS,
                                  clampBannerDisplaySeconds(editingTimeDraft) - 1
                                )
                              )
                            )
                          }
                          className="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-900 font-black cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={MIN_BANNER_DISPLAY_SECONDS}
                          max={MAX_BANNER_DISPLAY_SECONDS}
                          value={editingTimeDraft}
                          onChange={(e) => setEditingTimeDraft(e.target.value)}
                          className="w-12 text-center border border-slate-300 rounded py-0.5 text-[11px] font-black text-slate-950 tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingTimeDraft(
                              String(
                                Math.min(
                                  MAX_BANNER_DISPLAY_SECONDS,
                                  clampBannerDisplaySeconds(editingTimeDraft) + 1
                                )
                              )
                            )
                          }
                          className="px-2 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-900 font-black cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextSec = clampBannerDisplaySeconds(editingTimeDraft);
                            saveManagedAdSlides(
                              adSlides.map((item) =>
                                item.id === ad.id ? { ...item, displaySeconds: nextSec } : item
                              )
                            );
                            setEditingTimeAdId(null);
                            onNotify(`Updated "${ad.label}" time to ${nextSec} Sec ✅`);
                          }}
                          className="flex-1 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTimeAdId(null)}
                          className="flex-1 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 text-[10px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {isEditingThisMedia && (
                    <div className="pt-1">
                      <AdminPhotoVideoBannerBox
                        label={`Change Photo / Video — ${ad.label}`}
                        mediaType={ad.mediaType === 'video' ? 'video' : 'photo'}
                        imageUrl={ad.imageUrl || ''}
                        videoUrl={ad.videoUrl || ''}
                        disabled={!canManagePhotos}
                        onChangeMedia={(next) => {
                          saveManagedAdSlides(
                            adSlides.map((item) =>
                              item.id === ad.id
                                ? {
                                    ...item,
                                    mediaType: next.mediaType,
                                    imageUrl: next.imageUrl,
                                    videoUrl: next.videoUrl,
                                  }
                                : item
                            )
                          );
                        }}
                        onUploaded={(msg) => onNotify(`${ad.label}: ${msg}`)}
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <button
                      type="button"
                      disabled={!canManagePhotos}
                      onClick={() => {
                        const nextEnabled = !isSlideEnabled;
                        saveManagedAdSlides(
                          adSlides.map((item) =>
                            item.id === ad.id ? { ...item, enabled: nextEnabled } : item
                          )
                        );
                        onNotify(`"${ad.label}" ${nextEnabled ? 'turned ON' : 'STOPPED (OFF)'}`);
                      }}
                      className={`px-2 py-1 rounded text-[10px] font-extrabold cursor-pointer disabled:opacity-50 ${
                        isSlideEnabled
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {isSlideEnabled ? 'Stop' : 'Turn ON'}
                    </button>
                    <button
                      type="button"
                      disabled={!canManagePhotos}
                      onClick={() =>
                        setEditingMediaAdId(isEditingThisMedia ? null : ad.id)
                      }
                      className={`px-2 py-1 rounded text-[10px] font-extrabold cursor-pointer disabled:opacity-50 ${
                        isEditingThisMedia
                          ? 'bg-slate-800 text-white'
                          : 'bg-purple-600 hover:bg-purple-700 text-white'
                      }`}
                    >
                      {isEditingThisMedia ? 'Done' : 'Change Photo/Video'}
                    </button>
                    <ActionButton
                      variant="edit"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => {
                        if (isEditingThisTime) {
                          setEditingTimeAdId(null);
                        } else {
                          setEditingTimeAdId(ad.id);
                          setEditingTimeDraft(String(adSeconds));
                        }
                      }}
                    >
                      Time
                    </ActionButton>
                    <ActionButton
                      variant="delete"
                      size="xs"
                      flashSuccess={false}
                      onClick={() => {
                        if (adSlides.length <= 1) {
                          onNotify('At least 1 home banner must remain active.');
                          return false;
                        }
                        setPendingConfirm({
                          title: 'Delete Banner Ad?',
                          message: `Remove "${ad.label}" from the Home Hero banner reel?`,
                          variant: 'delete',
                          confirmLabel: 'Yes, Delete',
                          onConfirm: () => {
                            saveManagedAdSlides(adSlides.filter((a) => a.id !== ad.id));
                            onNotify('Banner removed ✅');
                            setPendingConfirm(null);
                          },
                        });
                        return true;
                      }}
                    >
                      Delete
                    </ActionButton>
                  </div>
                </div>
              );
            })}
          </div>
          <ConfirmActionModal
            isOpen={Boolean(pendingConfirm)}
            title={pendingConfirm?.title}
            message={pendingConfirm?.message || ''}
            confirmVariant={pendingConfirm?.variant || 'delete'}
            confirmLabel={pendingConfirm?.confirmLabel || 'Yes, Confirm'}
            onCancel={() => setPendingConfirm(null)}
            onConfirm={() => pendingConfirm?.onConfirm()}
          />
        </section>
      </div>
    );
  }

  // ==================== 14. SUPPORT & COMPLAINT ====================
  if (section === 'support') {
    const filteredTickets = panel.tickets.filter((t) =>
      matchesAdminCountryFilter(t, effectiveOpCountry)
    );
    const activeTicket =
      filteredTickets.find((t) => t.id === activeTicketId) ?? filteredTickets[0] ?? null;

    return (
      <div className="space-y-4">
        <section className="rounded-xl bg-gradient-to-r from-emerald-50 via-white to-teal-50 border-2 border-emerald-400 shadow-sm p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-emerald-600">chat</span>
                <span>Company WhatsApp Number Setting (Customer &amp; Partner Support)</span>
              </h3>
              <p className="text-[11px] text-slate-600">
                Current Live Number: <strong className="font-mono text-emerald-800">{liveCompanyWhatsApp}</strong> — Shown across all Customer &amp; Partner portals.
              </p>
            </div>
          </div>
          <form onSubmit={handleSaveCompanyWhatsApp} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={waDraft}
              onChange={(e) => setWaDraft(e.target.value)}
              placeholder="+971 50 123 4567"
              className="flex-1 min-w-[200px] bg-white border border-emerald-300 rounded-lg px-3 py-2 font-mono font-bold text-slate-950 focus:outline-none focus:border-emerald-600"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer shrink-0"
            >
              Save WhatsApp Number
            </button>
          </form>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-950">
            Complaints &amp; Support Tickets ({filteredTickets.length}) · {effectiveOpCountry}
          </h3>
          <div className="space-y-2">
            {filteredTickets.map((tkt) => (
              <button
                key={tkt.id}
                type="button"
                onClick={() => setActiveTicketId(tkt.id)}
                className={`w-full rounded-lg p-3 border text-left cursor-pointer ${
                  activeTicket?.id === tkt.id
                    ? 'bg-orange-50 border-orange-400'
                    : 'bg-[#F5F7FA] border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-950">
                  <span>
                    #{tkt.id} · {tkt.category}
                  </span>
                  <span className="text-orange-700">{tkt.status}</span>
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  {tkt.fromRole}: {tkt.personName} · {tkt.serviceId.toUpperCase()}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
          {!activeTicket ? (
            <p className="text-xs text-slate-600 text-center py-8">No active tickets.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-950">
                    #{activeTicket.id} · {activeTicket.category}
                  </h4>
                  <div className="text-xs text-slate-600">
                    {activeTicket.fromRole}: {activeTicket.personName}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={activeTicket.status}
                    onChange={(e) => {
                      updateSuperAdminState((prev) => ({
                        ...prev,
                        tickets: prev.tickets.map((t) =>
                          t.id === activeTicket.id
                            ? { ...t, status: e.target.value as typeof activeTicket.status }
                            : t
                        ),
                      }));
                      onNotify(`Ticket #${activeTicket.id} updated.`);
                    }}
                    className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-900 font-semibold"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Solved">Solved</option>
                  </select>

                  {!isSupportOnly && (
                    <>
                      <ActionButton
                        variant="payout"
                        size="xs"
                        onClick={() => {
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            transactions: [
                              {
                                id: `REF-${Date.now().toString().slice(-4)}`,
                                countryCode: defaultSingleCountry,
                                userOrProvider: activeTicket.personName,
                                serviceId: activeTicket.serviceId,
                                method: 'Wallet',
                                type: 'Refund',
                                amount: 45,
                                commissionAmount: 0,
                                status: 'Refunded',
                                date: 'Via Support Ticket',
                              },
                              ...prev.transactions,
                            ],
                          }));
                          onNotify(`Issued quick ${formatPrice(45)} complaint refund ✅`);
                        }}
                      >
                        Issue Refund
                      </ActionButton>
                      <ActionButton
                        variant="block"
                        size="xs"
                        disabled={!canBlock}
                        onClick={() =>
                          setPendingConfirm({
                            title: 'Block Account?',
                            message: `Block account for ${activeTicket.personName}?`,
                            variant: 'block',
                            confirmLabel: 'Yes, Block',
                            onConfirm: () => {
                              onNotify(`Blocked ${activeTicket.personName} ✅`);
                              setPendingConfirm(null);
                            },
                          })
                        }
                        flashSuccess={false}
                      >
                        Block Account
                      </ActionButton>
                    </>
                  )}
                </div>
              </div>

              {/* 3-Way Chat (Admin, User, Provider) */}
              <div className="space-y-2 max-h-60 overflow-y-auto bg-[#F5F7FA] rounded-lg p-3 border border-slate-200">
                {activeTicket.messages.map((m, i) => (
                  <div key={i} className="text-xs">
                    <span
                      className={`font-bold ${
                        m.sender === 'Admin'
                          ? 'text-orange-700'
                          : m.sender === 'User'
                            ? 'text-blue-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {m.sender}
                    </span>{' '}
                    <span className="text-[10px] text-slate-500">({m.time})</span>
                    <div className="text-slate-900 mt-0.5">{m.text}</div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!replyText.trim()) return;
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    tickets: prev.tickets.map((t) =>
                      t.id === activeTicket.id
                        ? {
                            ...t,
                            messages: [
                              ...t.messages,
                              { sender: 'Admin', text: replyText.trim(), time: 'Now' },
                            ],
                          }
                        : t
                    ),
                  }));
                  setReplyText('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write Admin reply to User & Provider..."
                  className="flex-1 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400"
                />
                <ActionButton
                  type="submit"
                  variant="chat"
                  size="sm"
                >
                  Send Reply
                </ActionButton>
              </form>
            </>
          )}
        </section>
        <ConfirmActionModal
          isOpen={Boolean(pendingConfirm)}
          title={pendingConfirm?.title}
          message={pendingConfirm?.message || ''}
          confirmVariant={pendingConfirm?.variant || 'block'}
          confirmLabel={pendingConfirm?.confirmLabel || 'Yes, Confirm'}
          onCancel={() => setPendingConfirm(null)}
          onConfirm={() => pendingConfirm?.onConfirm()}
        />
        </div>
      </div>
    );
  }

  // ==================== 16. RATING & REVIEW ====================
  if (section === 'reviews') {
    const matchesCategoryFilter = (serviceId: string) =>
      reviewCategoryFilter === 'ALL' ||
      normalizeReviewServiceId(serviceId) === reviewCategoryFilter;

    const lowRatedProviders = panel.providers.filter(
      (p) =>
        p.rating < 4.0 &&
        matchesAdminCountryFilter(p, effectiveOpCountry) &&
        matchesCategoryFilter(p.serviceId)
    );
    const filteredReviews = panel.reviews.filter(
      (r) =>
        matchesAdminCountryFilter(r, effectiveOpCountry) &&
        matchesCategoryFilter(r.serviceId)
    );
    return (
      <div className="space-y-5">
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-700 mr-1">Category Filter:</span>
            {REVIEW_CATEGORY_FILTER_OPTIONS.map((opt) => {
              const active = reviewCategoryFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReviewCategoryFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#ff6b35] border-[#ff6b35] text-white shadow-xs'
                      : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            {reviewCategoryFilter === 'ALL'
              ? 'All 6 Categories'
              : REVIEW_CATEGORY_DISPLAY_NAMES[reviewCategoryFilter] || reviewCategoryFilter}
          </span>
        </section>

        {lowRatedProviders.length > 0 && (
          <section className="rounded-xl bg-amber-50 border-2 border-amber-400 shadow-sm p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-amber-950">
              Providers Below 4.0 Rating — Warning / Block Required ({lowRatedProviders.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {lowRatedProviders.map((prov) => (
                <div
                  key={prov.id}
                  className="rounded-lg bg-white border border-amber-200 p-3 flex items-center justify-between gap-2 text-xs shadow-sm"
                >
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-950">{prov.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                        {getReviewCategoryLabel(prov.serviceId)}
                      </span>
                    </div>
                    <div className="text-amber-700 font-semibold mt-0.5">
                      Rating: ★ {prov.rating} · {prov.roleLabel}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <ActionButton
                      variant="suspend"
                      size="xs"
                      onClick={() => onNotify(`Sent low-rating warning to ${prov.name} ✅`)}
                    >
                      Send Warning
                    </ActionButton>
                    <ActionButton
                      variant="block"
                      size="xs"
                      disabled={!canBlock}
                      flashSuccess={false}
                      onClick={() =>
                        setPendingConfirm({
                          title: 'Block Provider?',
                          message: `Block low-rated provider "${prov.name}"?`,
                          variant: 'block',
                          confirmLabel: 'Yes, Block',
                          onConfirm: () => {
                            updateSuperAdminState((prev) => ({
                              ...prev,
                              providers: prev.providers.map((p) =>
                                p.id === prov.id ? { ...p, status: 'blocked' } : p
                              ),
                            }));
                            onNotify(`Blocked low-rated provider ${prov.name} ✅`);
                            setPendingConfirm(null);
                          },
                        })
                      }
                    >
                      Block
                    </ActionButton>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-950">
            All Customer Reviews &amp; Moderation ({filteredReviews.length}) · {effectiveOpCountry}
          </h3>
          {filteredReviews.length === 0 ? (
            <div className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-6 text-center text-xs text-slate-500">
              No reviews found for this category.
            </div>
          ) : (
            filteredReviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3 flex items-start justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">
                      {getReviewCategoryLabel(rev.serviceId)}
                    </span>
                    <span className="font-bold text-slate-950">{rev.providerName}</span>
                    <span className="text-amber-600 font-bold">★ {rev.rating}</span>
                  </div>
                  <div className="text-slate-700">{rev.comment}</div>
                  <div className="text-[11px] text-slate-500">
                    Customer: <span className="font-semibold text-slate-700">{rev.userName}</span> · {rev.date}
                  </div>
                </div>
                <ActionButton
                  variant="delete"
                  size="xs"
                  flashSuccess={false}
                  onClick={() =>
                    setPendingConfirm({
                      title: 'Delete Review?',
                      message: `Delete review by ${rev.userName} on ${rev.providerName}?`,
                      variant: 'delete',
                      confirmLabel: 'Yes, Delete',
                      onConfirm: () => {
                        updateSuperAdminState((prev) => ({
                          ...prev,
                          reviews: prev.reviews.filter((r) => r.id !== rev.id),
                        }));
                        onNotify('Review deleted ✅');
                        setPendingConfirm(null);
                      },
                    })
                  }
                >
                  Delete Review
                </ActionButton>
              </div>
            ))
          )}
        </section>
        <ConfirmActionModal
          isOpen={Boolean(pendingConfirm)}
          title={pendingConfirm?.title}
          message={pendingConfirm?.message || ''}
          confirmVariant={pendingConfirm?.variant || 'delete'}
          confirmLabel={pendingConfirm?.confirmLabel || 'Yes, Confirm'}
          onCancel={() => setPendingConfirm(null)}
          onConfirm={() => pendingConfirm?.onConfirm()}
        />
      </div>
    );
  }

  // ==================== 17. GOOGLE MAP, ZONE, KM CONTROL & SETTINGS ====================
  if (section === 'city-settings') {
    const filteredAreas = panel.areas.filter((a) =>
      matchesAdminCountryFilter(a, effectiveOpCountry)
    );
    const allZoneServices = [...services, getManagedTaxiService(), getManagedDeliveryService()];
    return (
      <div className="space-y-5">
        <AdminSectionMapZones
          panel={panel}
          services={allZoneServices}
          canManageArea={canManageArea}
          onNotify={onNotify}
        />

        {/* Legacy Quick City/Area Availability Overrides */}
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-950">
              Quick City Area Pins ({filteredAreas.length}) · {effectiveOpCountry}
            </h3>
            <div className="inline-flex rounded-lg bg-slate-100 border border-slate-300 p-0.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setAdminCountryFilterMode('automatic')}
                className={`px-2.5 py-0.5 rounded cursor-pointer ${
                  panel.adminCountryFilterMode !== 'manual' ? 'bg-emerald-600 text-white' : 'text-slate-700'
                }`}
              >
                Automatic
              </button>
              <button
                type="button"
                onClick={() => setAdminCountryFilterMode('manual')}
                className={`px-2.5 py-0.5 rounded cursor-pointer ${
                  panel.adminCountryFilterMode === 'manual' ? 'bg-blue-600 text-white' : 'text-slate-700'
                }`}
              >
                Manual
              </button>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canManageArea) {
                onNotify('Permission required to manage Area Map.');
                return;
              }
              if (!newAreaName.trim()) return;
              const fallbackCity = getCitiesForCountry(defaultSingleCountry)[0]?.name || 'Dubai';
              updateSuperAdminState((prev) => ({
                ...prev,
                areas: [
                  ...prev.areas,
                  {
                    id: `area-${Date.now()}`,
                    countryCode: defaultSingleCountry,
                    city: newCity.trim() || fallbackCity,
                    areaName: newAreaName.trim(),
                    lat: Number(newLat) || 25.2,
                    lng: Number(newLng) || 55.27,
                    enabledServices: {
                      spa: true,
                      drive: true,
                      eats: true,
                      marketplace: true,
                      homeservices: true,
                      mart: true,
                      taxi: true,
                      delivery: true,
                    },
                  },
                ],
              }));
              setNewAreaName('');
              onNotify(`Added area ${newAreaName.trim()} in ${newCity} (${defaultSingleCountry}) ✅`);
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs"
          >
            <select
              aria-label="Pin Area City"
              value={newCity}
              onChange={(e) => {
                const selectedName = e.target.value;
                setNewCity(selectedName);
                const match = getCitiesForCountry(defaultSingleCountry).find(
                  (c) => c.name === selectedName
                );
                if (match) {
                  setNewLat(String(match.lat));
                  setNewLng(String(match.lng));
                }
              }}
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-semibold"
            >
              {getCitiesForCountry(defaultSingleCountry).map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newAreaName}
              onChange={(e) => setNewAreaName(e.target.value)}
              placeholder="Area Name *"
              className="sm:col-span-2 bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400"
            />
            <input
              type="text"
              value={`${newLat}, ${newLng}`}
              onChange={(e) => {
                const [la, ln] = e.target.value.split(',');
                if (la) setNewLat(la.trim());
                if (ln) setNewLng(ln.trim());
              }}
              placeholder="Lat, Lng"
              className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder-slate-400 font-mono"
            />
            <ActionButton
              type="submit"
              variant="add"
              size="sm"
              disabled={!canManageArea}
            >
              Pin Area
            </ActionButton>
          </form>

          <div className="space-y-2.5">
            {filteredAreas.map((area) => (
              <div
                key={area.id}
                className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-950">
                    {area.countryCode ? `[${area.countryCode}] ` : ''}
                    {area.city} — {area.areaName}{' '}
                    <span className="text-slate-600 font-mono font-normal">
                      ({area.lat.toFixed(3)}, {area.lng.toFixed(3)})
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                  {allZoneServices.map((svc) => {
                    const active = area.enabledServices[svc.id] ?? true;
                    return (
                      <ActionButton
                        key={svc.id}
                        variant={active ? 'approve' : 'reject'}
                        size="xs"
                        disabled={!canManageArea}
                        onClick={() => {
                          updateSuperAdminState((prev) => ({
                            ...prev,
                            areas: prev.areas.map((a) =>
                              a.id === area.id
                                ? {
                                    ...a,
                                    enabledServices: {
                                      ...a.enabledServices,
                                      [svc.id]: !active,
                                    },
                                  }
                                : a
                            ),
                          }));
                          onNotify(`${svc.title} in ${area.areaName}: ${!active ? 'ON' : 'OFF'}`);
                        }}
                      >
                        {svc.title}: {active ? 'ON' : 'OFF'}
                      </ActionButton>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Global Settings */}
        <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
          <h3 className="text-sm font-bold text-slate-950">
            Global Settings — Company WhatsApp, App Version, Currency, Language &amp; Policies
          </h3>

          {/* Company Official WhatsApp Number Setting */}
          <form
            onSubmit={handleSaveCompanyWhatsApp}
            className="rounded-xl bg-gradient-to-r from-emerald-50 via-white to-teal-50 border-2 border-emerald-400 p-3.5 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-extrabold text-slate-950 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[17px] text-emerald-600">chat</span>
                  <span>Company Official WhatsApp Number (Shown to All Customers &amp; Partners)</span>
                </span>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Active across Customer Support, Home Services, EATS, MART, SPA, Marketplace, Partner Portal &amp; Smart Drive.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono text-[11px] font-bold">
                Live: {liveCompanyWhatsApp}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={waDraft}
                onChange={(e) => setWaDraft(e.target.value)}
                placeholder="+971 50 123 4567"
                className="flex-1 min-w-[200px] bg-white border border-emerald-300 rounded-lg px-3 py-2 font-mono font-bold text-slate-950 focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer shrink-0"
              >
                Save WhatsApp Number
              </button>
            </div>
          </form>

          {/* Document AUTO VERIFY - ON / OFF Switch */}
          {(() => {
            const canToggleAutoVerify =
              isSuperAdmin || hasAdminPermission(activeStaff, 'canVerifyDocuments');
            const autoVerifyEnabled = Boolean(panel.settings.autoVerifyDocuments);
            return (
              <div className="rounded-xl bg-slate-50 border-2 border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-blue-600">
                      verified_user
                    </span>
                    <span className="text-xs font-extrabold text-slate-950">
                      Documents Verification Mode: AUTO VERIFY - {autoVerifyEnabled ? 'ON' : 'OFF'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        autoVerifyEnabled
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-slate-200 text-slate-800 border border-slate-300'
                      }`}
                    >
                      {autoVerifyEnabled ? 'ON · Auto Verify' : 'OFF · Manual Review'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {autoVerifyEnabled
                      ? 'ON: Uploaded Customer & Partner documents (ID / CNIC, License, Vehicle Papers, Shop Photos, Certificate) are automatically checked, Auto Verified & approved when clear, or auto-rejected with an instant reason to re-upload.'
                      : 'OFF: Manual review mode is active — Admin manually checks uploaded documents and Approves or Rejects.'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoVerifyEnabled}
                    aria-label="AUTO VERIFY - ON / OFF"
                    disabled={!canToggleAutoVerify}
                    onClick={() => {
                      const next = !autoVerifyEnabled;
                      setAutoVerifyDocumentsEnabled(next);
                      onNotify(
                        next
                          ? 'AUTO VERIFY is now ON — Documents will be auto-checked and Auto Verified.'
                          : 'AUTO VERIFY is now OFF — Manual Admin document approval restored.'
                      );
                    }}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border-2 text-xs font-extrabold cursor-pointer disabled:opacity-50 transition-colors ${
                      autoVerifyEnabled
                        ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-900'
                    }`}
                  >
                    <span
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        autoVerifyEnabled ? 'bg-emerald-300' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          autoVerifyEnabled ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                    <span>AUTO VERIFY - {autoVerifyEnabled ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {(() => {
            const canToggle6h =
              isSuperAdmin || hasAdminPermission(activeStaff, 'canVerifyDocuments');
            return (
              <div className="rounded-xl bg-emerald-50/70 border-2 border-emerald-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-emerald-700">
                      schedule
                    </span>
                    <span className="text-xs font-extrabold text-slate-950">
                      6-Hour Automatic Document Approval: {auto6hEnabled ? 'ON (Active)' : 'OFF'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        auto6hEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      Auto Approve After 6 Hours
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    Pending Customer &amp; Partner documents automatically get Approved after 6 hours, or click below to auto-approve all pending documents immediately.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canToggle6h}
                    onClick={() => {
                      const next = !auto6hEnabled;
                      setAutoApproveDocs6HoursEnabled(next);
                      onNotify(
                        next
                          ? '6-Hour Auto-Approve Documents turned ON.'
                          : '6-Hour Auto-Approve Documents turned OFF.'
                      );
                    }}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-extrabold cursor-pointer disabled:opacity-50 ${
                      auto6hEnabled
                        ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-900'
                    }`}
                  >
                    ⏱️ 6h Auto-Approve: {auto6hEnabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    disabled={!canToggle6h}
                    onClick={async () => {
                      const res = await runSixHourAutoApproveSweepNow({ forceIncludeRecent: true });
                      onNotify(
                        res.totalApproved > 0
                          ? `Auto-approved ${res.totalApproved} pending Customer/Partner account(s) & documents ✅`
                          : 'All pending Customer & Partner documents verified (0 pending remaining).'
                      );
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border-2 border-slate-900 text-amber-300 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Auto-Approve Pending Docs Now
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Per-Service Approval Documents Verification Mode (All 8 Services — Auto / Manual) */}
          <div className="rounded-xl bg-white border-2 border-emerald-200 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-slate-950">
                  Approval Documents Verification — All 8 Services (Auto / Manual)
                </div>
                <div className="text-[11px] text-slate-600">
                  Har ek service ke partner documents ki approval ko alag se Auto ya Manual set karein.
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAllServicesControlMode('approvalDocsMode', 'auto');
                    onNotify('All 8 Services Approval Documents switched to AUTO.');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
                >
                  All 8 Auto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAllServicesControlMode('approvalDocsMode', 'manual');
                    onNotify('All 8 Services Approval Documents switched to MANUAL.');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                >
                  All 8 Manual
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {EIGHT_SERVICES_CATALOG.map((svc, idx) => {
                const modeNow = getServiceControlModes(panel, svc.id).approvalDocsMode;
                return (
                  <div
                    key={`op-docs-${svc.id}`}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-extrabold text-slate-900 truncate">
                        {idx + 1}. {svc.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          modeNow === 'auto'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {modeNow}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setServiceControlMode(svc.id, 'approvalDocsMode', 'auto');
                          onNotify(`${svc.label} Approval Documents: AUTO`);
                        }}
                        className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                          modeNow === 'auto'
                            ? 'bg-emerald-600 border-emerald-700 text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-emerald-50'
                        }`}
                      >
                        Auto
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setServiceControlMode(svc.id, 'approvalDocsMode', 'manual');
                          onNotify(`${svc.label} Approval Documents: MANUAL`);
                        }}
                        className={`py-1 rounded-lg text-[10px] font-extrabold border cursor-pointer ${
                          modeNow === 'manual'
                            ? 'bg-amber-500 border-amber-600 text-slate-950'
                            : 'bg-white border-slate-300 text-slate-700 hover:bg-amber-50'
                        }`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-slate-900 font-bold block">App Version</span>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={panel.settings.appVersion}
                onChange={(e) =>
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, appVersion: e.target.value },
                  }))
                }
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-900 font-bold block">Default Currency</span>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={panel.settings.defaultCurrency}
                onChange={(e) =>
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, defaultCurrency: e.target.value },
                  }))
                }
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-900 font-bold block">Default Language</span>
              <select
                disabled={!isSuperAdmin}
                value={panel.settings.defaultLanguage}
                onChange={(e) =>
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      defaultLanguage: e.target.value as 'English' | 'Arabic' | 'Urdu',
                    },
                  }))
                }
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              >
                <option value="English">English</option>
                <option value="Arabic">Arabic</option>
                <option value="Urdu">Urdu</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-5 cursor-pointer text-slate-900 font-bold">
              <input
                type="checkbox"
                disabled={!isSuperAdmin}
                checked={panel.settings.forceUpdate}
                onChange={() =>
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, forceUpdate: !prev.settings.forceUpdate },
                  }))
                }
                className="accent-orange-500"
              />
              <span>Force App Update</span>
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-900 font-bold block">Terms &amp; Conditions</span>
              <textarea
                rows={2}
                value={panel.settings.termsText}
                onChange={(e) =>
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, termsText: e.target.value },
                  }))
                }
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-900"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-900 font-bold block">Privacy Policy</span>
              <textarea
                rows={2}
                value={panel.settings.privacyText}
                onChange={(e) =>
                  updateSuperAdminState((prev) => ({
                    ...prev,
                    settings: { ...prev.settings, privacyText: e.target.value },
                  }))
                }
                className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-900"
              />
            </label>
          </div>
        </section>

        <AdminTwaAssetLinksPanel canEdit={isSuperAdmin} onNotify={onNotify} />
      </div>
    );
  }

  // ==================== 17. REPORTS ADMIN ====================
  const periodFactor = reportPeriod === 'Daily' ? 1 : reportPeriod === 'Weekly' ? 7 : 30;
  const dateFilteredFinOrders = dateRange.active
    ? financeForReports.orders.filter((o) => matchesAdminDateFilter(o, dateRange))
    : [];
  const reportRows = services.map((svc, idx) => {
    if (dateRange.active) {
      const svcFin = dateFilteredFinOrders.filter((o) => o.serviceId === svc.id);
      const finIds = new Set(svcFin.map((f) => f.id));
      const extraStored = orders.filter(
        (o) => o.serviceId === svc.id && !finIds.has(o.id) && matchesAdminDateFilter(o, dateRange)
      );
      const cancelledFin = svcFin.filter(
        (o) => o.bookingStatus === 'cancelled' || o.payoutStatus === 'Refunded'
      ).length;
      const cancelledStored = extraStored.filter((o) => o.status === 'Cancelled').length;
      const activeFin = svcFin.filter(
        (o) => o.bookingStatus !== 'cancelled' && o.payoutStatus !== 'Refunded'
      );
      const activeStored = extraStored.filter((o) => o.status !== 'Cancelled');
      const grossEarning =
        Math.round(
          (activeFin.reduce((s, o) => s + (o.amount || 0), 0) +
            activeStored.reduce((s, o) => s + (o.total || 0), 0)) *
            100
        ) / 100;
      const commissionEarned =
        Math.round(
          (activeFin.reduce((s, o) => s + (o.eatsCommissionAmount || 0), 0) +
            (activeStored.reduce((s, o) => s + (o.total || 0), 0) * svc.commissionPct) / 100) *
            100
        ) / 100;
      return {
        Service: svc.title,
        Period: dateRange.label,
        Orders: svcFin.length + extraStored.length,
        Cancelled: cancelledFin + cancelledStored,
        GrossEarning: grossEarning,
        CommissionPct: `${svc.commissionPct}%`,
        CommissionEarned: commissionEarned,
      };
    }

    const liveOrders = orders.filter((o) => o.serviceId === svc.id);
    const ordersCount = (18 + idx * 7) * periodFactor + liveOrders.length;
    const cancelledCount = (1 + (idx % 3)) * (reportPeriod === 'Daily' ? 1 : 3);
    const grossEarning =
      (2200 + idx * 650) * periodFactor + liveOrders.reduce((s, o) => s + o.total, 0);
    const commissionEarned = Math.round((grossEarning * svc.commissionPct) / 100);
    return {
      Service: svc.title,
      Period: reportPeriod,
      Orders: ordersCount,
      Cancelled: cancelledCount,
      GrossEarning: grossEarning,
      CommissionPct: `${svc.commissionPct}%`,
      CommissionEarned: commissionEarned,
    };
  });

  const topProviders = [...panel.providers]
    .filter((p) => matchesAdminCountryFilter(p, effectiveOpCountry))
    .sort((a, b) => b.totalJobs - a.totalJobs);

  return (
    <div className="space-y-5">
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-950">
              {dateRange.active ? `${dateRange.label} Performance & Commission Reports` : `${reportPeriod} Performance & Commission Reports`}
            </h3>
            <p className="text-xs text-slate-600">
              {dateRange.active
                ? `Filtered by selected dates (${dateRange.label}) · Export to Excel (CSV) or Printable PDF`
                : `New Users Joined: ${totalCustomers + 24 * (periodFactor === 1 ? 1 : 4)} · Export to Excel (CSV) or Printable PDF`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!dateRange.active && (
              <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
                {(['Daily', 'Weekly', 'Monthly'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setReportPeriod(p)}
                    className={`px-2.5 py-1 rounded text-xs font-bold cursor-pointer ${
                      reportPeriod === p ? 'bg-blue-600 text-white' : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}

            <ActionButton
              variant="save"
              size="xs"
              onClick={() => {
                const slug = dateRange.active
                  ? `${dateRange.fromDate || 'start'}-to-${dateRange.toDate || 'end'}`
                  : reportPeriod.toLowerCase();
                downloadCsvReport(`smart-choice-${slug}-report.csv`, reportRows);
                onNotify(
                  `Downloaded ${dateRange.active ? dateRange.label : reportPeriod} Excel (CSV) report ✅`
                );
              }}
            >
              Download Excel (CSV)
            </ActionButton>

            <ActionButton
              variant="view"
              size="xs"
              onClick={() => {
                window.print();
                onNotify('Opened PDF print dialog.');
              }}
            >
              Download / Print PDF
            </ActionButton>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-700">
                <th className="py-2 pr-3 font-bold">Service</th>
                <th className="py-2 px-3 text-right font-bold">Orders</th>
                <th className="py-2 px-3 text-right font-bold">Cancelled</th>
                <th className="py-2 px-3 text-right font-bold">Gross Earning</th>
                <th className="py-2 px-3 text-right font-bold">Commission</th>
              </tr>
            </thead>
            <tbody>
              {reportRows.map((row) => (
                <tr key={row.Service} className="border-b border-slate-100">
                  <td className="py-2.5 pr-3 font-bold text-slate-950">{row.Service}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-slate-900 font-semibold">{row.Orders}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-red-600 font-semibold">
                    {row.Cancelled}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-orange-700 font-bold">
                    {formatPrice(row.GrossEarning)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 font-bold">
                    {formatPrice(row.CommissionEarned)} ({row.CommissionPct})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-950">Top Providers Report</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          {topProviders.map((p, idx) => {
            const pMeta = resolveCountryMeta({
              countryCode: p.countryCode,
              city: p.city,
              contactNumber: p.contactNumber,
            });
            return (
              <div
                key={p.id}
                className="rounded-lg bg-[#F5F7FA] border border-slate-200 p-3"
              >
                <div className="font-bold text-slate-950 flex flex-wrap items-center gap-1.5">
                  <span>#{idx + 1} {p.name}</span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-black text-slate-800">
                    <CountryFlagBadge code={pMeta.code} flag={pMeta.flag} name={pMeta.name} size={12} />
                    <span>{pMeta.code} · {pMeta.currency}</span>
                  </span>
                </div>
                <div className="text-slate-600 mt-0.5">
                  {p.roleLabel} · {p.totalJobs} Jobs ·{' '}
                  <span className="font-bold text-emerald-700">
                    {formatAmountForCountry(p.totalEarning, pMeta.currency)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {isSuperAdmin && (
        <AdminSectionUdharReportsAlert panel={panel} onNotify={onNotify} />
      )}
    </div>
  );
}
