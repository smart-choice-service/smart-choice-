import { useMemo, useState } from 'react';
import { ALL_COUNTRIES } from '../../data/countriesData';
import type { ServiceItem } from '../../data/servicesData';
import {
  createCustomService,
  deleteCustomService,
  ManagedServiceItem,
  saveManagedService,
  useAdminPlatformData,
} from '../../utils/adminServicesStore';
import {
  AdminStaffAccount,
  BANK_YES_NO_SERVICE_ITEMS,
  clearServiceCountryOverrides,
  isBankYesNoEnabledForService,
  isServiceEnabledForCountry,
  setAllServicesVisibilityForScope,
  setBankYesNoForService,
  setServiceCountryVisibility,
  SuperAdminPanelState,
} from '../../utils/adminPanelStore';
import { ResilientImage } from '../ResilientImage';
import { AdminPhotoUploadBox, FullScreenPhotoZoomModal } from '../ui/AdminPhotoUploadBox';
import { ServiceCountryVisibilityModal } from './ServiceCountryVisibilityModal';

interface AdminSectionManageServicesProps {
  panel: SuperAdminPanelState;
  activeStaff: AdminStaffAccount;
  onNotify: (msg: string) => void;
  onOpenServiceTab: (serviceId: string) => void;
  onOpenServiceScreen?: (service: ServiceItem) => void;
}

const SERVICE_ICON_OPTIONS: Array<{ icon: string; label: string }> = [
  { icon: 'local_laundry_service', label: 'Laundry' },
  { icon: 'local_pharmacy', label: 'Pharmacy' },
  { icon: 'pets', label: 'Pet Care' },
  { icon: 'cleaning_services', label: 'Cleaning' },
  { icon: 'handyman', label: 'Handyman' },
  { icon: 'medical_services', label: 'Doctor / Clinic' },
  { icon: 'local_car_wash', label: 'Car Wash' },
  { icon: 'fitness_center', label: 'Fitness' },
  { icon: 'school', label: 'Tutoring' },
  { icon: 'electric_bolt', label: 'Express' },
  { icon: 'local_cafe', label: 'Cafe / Bakery' },
  { icon: 'directions_bus', label: 'Shuttle / Bus' },
  { icon: 'storefront', label: 'Store' },
  { icon: 'spa', label: 'Spa / Salon' },
  { icon: 'restaurant', label: 'Food' },
  { icon: 'shopping_cart', label: 'Mart' },
  { icon: 'directions_car', label: 'Drive' },
  { icon: 'home_repair_service', label: 'Home' },
  { icon: 'local_taxi', label: 'Taxi' },
  { icon: 'category', label: 'General' },
];

const GRADIENT_OPTIONS: Array<{ value: string; label: string; preview: string }> = [
  { value: 'from-orange-500/20 to-amber-500/20', label: 'Warm Orange', preview: 'bg-gradient-to-r from-orange-400 to-amber-400' },
  { value: 'from-emerald-500/20 to-teal-500/20', label: 'Fresh Emerald', preview: 'bg-gradient-to-r from-emerald-400 to-teal-400' },
  { value: 'from-sky-500/20 to-indigo-500/20', label: 'Ocean Blue', preview: 'bg-gradient-to-r from-sky-400 to-indigo-400' },
  { value: 'from-purple-500/20 to-pink-500/20', label: 'Royal Violet', preview: 'bg-gradient-to-r from-purple-400 to-pink-400' },
  { value: 'from-rose-500/20 to-red-500/20', label: 'Ruby Red', preview: 'bg-gradient-to-r from-rose-400 to-red-400' },
  { value: 'from-slate-500/20 to-zinc-500/20', label: 'Clean Slate', preview: 'bg-gradient-to-r from-slate-500 to-zinc-500' },
];

export function AdminSectionManageServices({
  panel,
  activeStaff,
  onNotify,
  onOpenServiceTab,
  onOpenServiceScreen,
}: AdminSectionManageServicesProps) {
  const { services, taxiService, deliveryService } = useAdminPlatformData();
  const canManage = activeStaff.role !== 'support_admin';
  const isSuperAdmin = activeStaff.role === 'super_admin';

  const allServices = useMemo<ManagedServiceItem[]>(
    () => [...services, taxiService, deliveryService],
    [services, taxiService, deliveryService]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'live' | 'hidden' | 'custom'>('all');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('ALL');
  const [countryModalService, setCountryModalService] = useState<ManagedServiceItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [zoomModal, setZoomModal] = useState<{ url: string; title: string } | null>(null);

  // Add / Edit form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [eta, setEta] = useState('30–45 mins');
  const [commissionPct, setCommissionPct] = useState('15');
  const [imageUrl, setImageUrl] = useState('');
  const [iconName, setIconName] = useState('local_laundry_service');
  const [fallbackGradient, setFallbackGradient] = useState('from-orange-500/20 to-amber-500/20');
  const [highlightsInput, setHighlightsInput] = useState('Featured, Express Service, Verified Pros');
  const [enabled, setEnabled] = useState(true);
  const [firstItemName, setFirstItemName] = useState('');
  const [firstItemPrice, setFirstItemPrice] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openAddForm = () => {
    setEditingServiceId(null);
    setTitle('');
    setSubtitle('');
    setDescription('');
    setEta('30–45 mins');
    setCommissionPct('15');
    setImageUrl('');
    setIconName('local_laundry_service');
    setFallbackGradient('from-orange-500/20 to-amber-500/20');
    setHighlightsInput('Featured, Express Service, Verified Pros');
    setEnabled(true);
    setFirstItemName('');
    setFirstItemPrice('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (svc: ManagedServiceItem) => {
    setEditingServiceId(svc.id);
    setTitle(svc.title);
    setSubtitle(svc.subtitle);
    setDescription(svc.description);
    setEta(svc.eta);
    setCommissionPct(String(svc.commissionPct));
    setImageUrl(svc.imageUrl);
    setIconName(svc.iconName || 'category');
    setFallbackGradient(svc.fallbackGradient || 'from-orange-500/20 to-amber-500/20');
    setHighlightsInput(svc.highlights.join(', '));
    setEnabled(svc.enabled);
    setFirstItemName('');
    setFirstItemPrice('');
    setFormError(null);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingServiceId(null);
    setFormError(null);
  };

  const handleSaveServiceForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      onNotify('Permission required to add or edit services.');
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Please enter a Service Name / Title.');
      return;
    }
    const commRaw = commissionPct.trim();
    const commVal = commRaw === '' ? 0 : Number(commRaw);
    if (!Number.isFinite(commVal) || commVal < 0 || commVal > 100) {
      setFormError('Commission % must be between 0 and 100.');
      return;
    }

    const parsedHighlights = highlightsInput
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean);
    const finalHighlights =
      parsedHighlights.length > 0 ? parsedHighlights : ['Featured', 'On-Demand'];

    if (editingServiceId) {
      saveManagedService(editingServiceId, {
        title: cleanTitle,
        subtitle: subtitle.trim() || '24/7 On-Demand Service',
        alt: `${cleanTitle} — Smart Choice Service`,
        description:
          description.trim() ||
          `Book verified ${cleanTitle} services with instant confirmation.`,
        eta: eta.trim() || '30 mins',
        commissionPct: Math.round(commVal * 100) / 100,
        imageUrl: imageUrl.trim(),
        iconName: iconName.trim() || 'category',
        fallbackGradient,
        highlights: finalHighlights,
        enabled,
      });
      clearServiceCountryOverrides(editingServiceId);
      onNotify(`Updated "${cleanTitle}" service settings successfully.`);
      closeForm();
      return;
    }

    const cleanFirstItem = firstItemName.trim();
    const firstPriceNum = Number(firstItemPrice);
    const created = createCustomService({
      title: cleanTitle,
      subtitle: subtitle.trim() || '24/7 On-Demand Service',
      description:
        description.trim() ||
        `Book verified ${cleanTitle} specialists with instant confirmation and transparent pricing.`,
      eta: eta.trim() || '30–45 mins',
      commissionPct: Math.round(commVal * 100) / 100,
      imageUrl: imageUrl.trim(),
      iconName: iconName.trim() || 'category',
      fallbackGradient,
      highlights: finalHighlights,
      enabled,
      initialItem: cleanFirstItem
        ? {
            name: cleanFirstItem,
            category: finalHighlights[0] || 'Featured',
            priceAmount: Number.isFinite(firstPriceNum) && firstPriceNum >= 0 ? firstPriceNum : 50,
          }
        : null,
    });
    onNotify(`Added new service "${created.title}"! Now live in Home Grid & Admin Tabs.`);
    closeForm();
  };

  const isServiceVisibleInContext = (svc: ManagedServiceItem) =>
    selectedCountryCode === 'ALL'
      ? svc.enabled
      : isServiceEnabledForCountry(svc, selectedCountryCode, panel);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allServices.filter((svc) => {
      const visibleNow =
        selectedCountryCode === 'ALL'
          ? svc.enabled
          : isServiceEnabledForCountry(svc, selectedCountryCode, panel);
      if (filterMode === 'live' && !visibleNow) return false;
      if (filterMode === 'hidden' && visibleNow) return false;
      if (filterMode === 'custom' && !svc.isCustom) return false;
      if (!q) return true;
      return (
        svc.title.toLowerCase().includes(q) ||
        svc.subtitle.toLowerCase().includes(q) ||
        svc.id.toLowerCase().includes(q) ||
        svc.highlights.some((h) => h.toLowerCase().includes(q))
      );
    });
  }, [allServices, searchQuery, filterMode, selectedCountryCode, panel]);

  const customCount = allServices.filter((s) => s.isCustom).length;
  const liveCount = allServices.filter((s) => isServiceVisibleInContext(s)).length;

  const handleBulkToggleAllServices = (nextShow: boolean) => {
    setAllServicesVisibilityForScope(
      allServices.map((s) => s.id),
      selectedCountryCode,
      nextShow
    );
    const scopeLabel =
      selectedCountryCode === 'ALL' ? 'ALL 195 Countries' : selectedCountryCode;
    onNotify(
      `All ${allServices.length} services ${nextShow ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} for ${scopeLabel}.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="material-symbols-outlined text-[22px] text-orange-600">
              add_business
            </span>
            <h3 className="text-base font-extrabold text-slate-950">
              Services Manager — Add New &amp; Edit Services
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-orange-100 border border-orange-300 text-orange-900 text-[11px] font-extrabold">
              Total {allServices.length} Services · {customCount} Custom · {liveCount} Live
            </span>
          </div>
          <p className="text-xs font-medium text-slate-600">
            Admin yahan se bilkul nayi services add kar sakta hai aur kisi bhi mojooda ya nayi service ka Name, Photo, Icon, Commission %, ETA aur Items edit kar sakta hai.
          </p>
        </div>

        <button
          type="button"
          disabled={!canManage}
          onClick={isFormOpen && !editingServiceId ? closeForm : openAddForm}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 shadow-sm"
        >
          <span className="material-symbols-outlined text-[18px]">
            {isFormOpen && !editingServiceId ? 'close' : 'add_circle'}
          </span>
          <span>
            {isFormOpen && !editingServiceId ? 'Close Form' : '+ Add New Service'}
          </span>
        </button>
      </section>

      {/* Partner Bank Account YES / NO Option Control (Admin & Sub-Admin) */}
      <section className="rounded-xl bg-amber-50 border-2 border-amber-300 shadow-sm p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-amber-700">
                account_balance
              </span>
              <span>Partner Bank Account YES / NO Button Control (Sub-Admin &amp; Admin)</span>
            </h4>
            <p className="text-[11px] font-medium text-slate-700 mt-0.5">
              Choose which Partner services show &ldquo;Kya Aapke Paas Bank Account Hai? (YES / NO)&rdquo; on Step 3 &amp; Partner Account Profile. Default ON: All 8 Services (TAXI, DELIVERY BOY, SMART DRIVE, EATS, MART, SPA CENTER, HOME SERVICE, MARKETPLACE).
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-extrabold text-amber-900 shrink-0">
            {BANK_YES_NO_SERVICE_ITEMS.filter((s) => isBankYesNoEnabledForService(panel, s.id)).length} / {BANK_YES_NO_SERVICE_ITEMS.length} Services ON
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {BANK_YES_NO_SERVICE_ITEMS.map((item) => {
            const enabledNow = isBankYesNoEnabledForService(panel, item.id);
            return (
              <button
                key={item.id}
                type="button"
                disabled={!canManage}
                onClick={() => {
                  const next = !enabledNow;
                  setBankYesNoForService(item.id, next);
                  onNotify(
                    `Bank Account YES/NO Button turned ${next ? 'ON' : 'OFF'} for ${item.label}.`
                  );
                }}
                className={`rounded-xl border-2 p-2.5 text-left transition-all cursor-pointer disabled:opacity-50 ${
                  enabledNow
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950 shadow-xs'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="text-[11px] font-extrabold truncate">{item.label}</div>
                <div
                  className={`mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                    enabledNow
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  <span>{enabledNow ? 'YES/NO: ON' : 'YES/NO: OFF'}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Add / Edit Service Form */}
      {isFormOpen && (
        <section className="rounded-xl bg-white border-2 border-emerald-500 shadow-md p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-950">
                {editingServiceId
                  ? `Edit Service: ${title || editingServiceId}`
                  : '+ Create New Service Card (Appears on Home Screen & Admin)'}
              </h4>
              <p className="text-[11px] font-medium text-slate-600">
                {editingServiceId
                  ? 'Update title, subtitle, card photo, icon, commission %, ETA, or categories.'
                  : 'Fill in the service details below. You can also add unlimited catalog items right after creating it.'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
              aria-label="Close service form"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          <form onSubmit={handleSaveServiceForm} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-slate-900 block">Service Title *</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. LAUNDRY, PHARMACY, PET CARE"
                  className="w-full bg-white border border-slate-300 focus:border-emerald-500 focus:outline-none rounded-lg px-3 py-2 text-slate-900 font-semibold"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-900 block">Subtitle / Tagline</span>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="e.g. Wash, Iron & Pickup"
                  className="w-full bg-white border border-slate-300 focus:border-emerald-500 focus:outline-none rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-900 block">ETA / Arrival Time</span>
                <input
                  type="text"
                  value={eta}
                  onChange={(e) => setEta(e.target.value)}
                  placeholder="e.g. 30–45 mins"
                  className="w-full bg-white border border-slate-300 focus:border-emerald-500 focus:outline-none rounded-lg px-3 py-2 text-slate-900"
                />
              </label>

              <div className="space-y-1">
                <label className="block space-y-1">
                  <span className="font-bold text-orange-800 block">Default Commission (%)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={commissionPct}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '' || /^\d*\.?\d*$/.test(raw)) setCommissionPct(raw);
                    }}
                    placeholder="0 - 100"
                    className="w-full bg-orange-50 border-2 border-orange-300 focus:border-emerald-500 focus:outline-none rounded-lg px-3 py-2 text-orange-950 font-extrabold tabular-nums"
                  />
                </label>
                <div className="flex flex-wrap gap-1">
                  {['0', '10', '15', '20', '25'].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setCommissionPct(pct)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer border ${
                        commissionPct === pct
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Card Photo Upload + Optional Image URL */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="space-y-2">
                <AdminPhotoUploadBox
                  label="Service Card Photo (Upload From Device)"
                  value={imageUrl}
                  disabled={!canManage}
                  emptyText="📷 Upload Card Photo"
                  onChange={(nextUrl) => setImageUrl(nextUrl)}
                  onUploaded={() => onNotify('Service photo uploaded ✅')}
                  onZoom={(url) =>
                    setZoomModal({
                      url,
                      title: title.trim() || 'Service Photo Preview',
                    })
                  }
                />
              </div>

              <div className="space-y-3 text-xs">
                <label className="space-y-1 block">
                  <span className="font-bold text-slate-900 block">
                    Or Paste Image Path / URL (Optional)
                  </span>
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="/assets/services/..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="font-bold text-slate-900 block">
                    Categories / Highlights (Comma Separated)
                  </span>
                  <input
                    type="text"
                    value={highlightsInput}
                    onChange={(e) => setHighlightsInput(e.target.value)}
                    placeholder="Wash & Fold, Dry Clean, Express Iron"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="font-bold text-slate-900 block">Service Description</span>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short description shown on service page..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </label>
              </div>
            </div>

            {/* Icon & Color Picker */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 space-y-1.5">
                <span className="text-xs font-bold text-slate-900 block">Select Icon</span>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {SERVICE_ICON_OPTIONS.map((opt) => {
                    const active = iconName === opt.icon;
                    return (
                      <button
                        key={opt.icon}
                        type="button"
                        onClick={() => setIconName(opt.icon)}
                        title={opt.label}
                        className={`p-2 rounded-lg border flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-orange-500 text-white border-orange-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[18px]">{opt.icon}</span>
                        <span className="text-[9px] font-bold truncate w-full text-center">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-900 block">Card Color Theme</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {GRADIENT_OPTIONS.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setFallbackGradient(g.value)}
                      className={`px-2.5 py-1.5 rounded-lg border text-left text-[11px] font-bold flex items-center gap-2 cursor-pointer ${
                        fallbackGradient === g.value
                          ? 'border-blue-600 bg-blue-50 text-blue-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded ${g.preview} shrink-0`} />
                      <span className="truncate">{g.label}</span>
                    </button>
                  ))}
                </div>

                <label className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 cursor-pointer mt-2">
                  <span className="text-xs font-bold text-slate-900">
                    Service Status (Show on App)
                  </span>
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              </div>
            </div>

            {/* Optional Starter Item when Creating New Service */}
            {!editingServiceId && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3.5 space-y-2 text-xs">
                <div className="font-extrabold text-blue-950">
                  Optional: Add First Package / Item Now (or add later from Service Items Tab)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={firstItemName}
                    onChange={(e) => setFirstItemName(e.target.value)}
                    placeholder="Starter Item Name (e.g. 5kg Wash & Fold Bag)"
                    className="bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={firstItemPrice}
                    onChange={(e) => setFirstItemPrice(e.target.value)}
                    placeholder="Price (e.g. 45)"
                    className="bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900 tabular-nums"
                  />
                </div>
              </div>
            )}

            {formError && (
              <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={closeForm}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-sm"
              >
                {editingServiceId ? 'Save Service Changes' : 'Create & Publish Service'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search, Country Visibility Context & Filters */}
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-3.5 sm:p-4 space-y-3">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1">
              <span className="material-symbols-outlined text-[16px] text-orange-600">
                visibility
              </span>
              <span>Show / Hide Scope:</span>
            </span>
            <select
              aria-label="Select Country Scope for Show/Hide"
              value={selectedCountryCode}
              onChange={(e) => setSelectedCountryCode(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 cursor-pointer"
            >
              <option value="ALL">🌐 All 195 Countries (Global)</option>
              {ALL_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.name} ({c.code})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1">
              {[
                { code: 'ALL', label: 'All' },
                { code: 'AE', label: '🇦🇪 UAE' },
                { code: 'PK', label: '🇵🇰 PK' },
                { code: 'IR', label: '🇮🇷 IR' },
                { code: 'US', label: '🇺🇸 US' },
              ].map((q) => (
                <button
                  key={q.code}
                  type="button"
                  onClick={() => setSelectedCountryCode(q.code)}
                  className={`px-2 py-1 rounded-md text-[10px] font-extrabold border cursor-pointer ${
                    selectedCountryCode === q.code
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!canManage}
              onClick={() => handleBulkToggleAllServices(true)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">visibility</span>
              <span>Show All ({allServices.length})</span>
            </button>
            <button
              type="button"
              disabled={!canManage}
              onClick={() => handleBulkToggleAllServices(false)}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">visibility_off</span>
              <span>Hide All ({allServices.length})</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-500">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search services by name, subtitle, or category..."
              className="w-full bg-slate-50 border border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${allServices.length})` },
                { id: 'live', label: `Shown (${liveCount})` },
                { id: 'hidden', label: `Hidden (${allServices.length - liveCount})` },
                { id: 'custom', label: `Custom (${customCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-extrabold cursor-pointer ${
                  filterMode === f.id
                    ? 'bg-orange-500 text-white border-orange-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Services List */}
        {filteredServices.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <span className="material-symbols-outlined text-3xl text-slate-400">
              inventory_2
            </span>
            <p className="text-xs font-bold text-slate-600">
              No services match your filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredServices.map((svc) => {
              const isConfirmingDelete = confirmDeleteId === svc.id;
              const isShownNow = isServiceVisibleInContext(svc);
              return (
                <div
                  key={svc.id}
                  className={`rounded-xl border-2 p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                    isShownNow
                      ? 'bg-white border-slate-200 hover:border-orange-300'
                      : 'bg-rose-50/40 border-rose-200'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-16 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                      <ResilientImage
                        src={svc.imageUrl}
                        alt={svc.title}
                        className="w-full h-full object-cover block"
                        fallbackGradient={svc.fallbackGradient}
                        fallbackIcon={svc.iconName}
                        fallbackLabel={svc.title}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-orange-600">
                          {svc.iconName}
                        </span>
                        <h4 className="text-sm font-extrabold text-slate-950 truncate">
                          {svc.title}
                        </h4>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                            svc.isCustom
                              ? 'bg-purple-100 text-purple-900 border border-purple-300'
                              : 'bg-slate-100 text-slate-700 border border-slate-300'
                          }`}
                        >
                          {svc.isCustom ? 'Custom' : 'Built-in'}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                            isShownNow
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'bg-rose-100 text-rose-900 border border-rose-300'
                          }`}
                        >
                          {isShownNow ? 'SHOWN · ON' : 'HIDDEN · OFF'}
                          {selectedCountryCode !== 'ALL' ? ` (${selectedCountryCode})` : ''}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-700 truncate">
                        {svc.subtitle}
                      </div>
                      <div className="text-[11px] font-bold text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>ETA: {svc.eta}</span>
                        <span className="text-orange-700">Comm: {svc.commissionPct}%</span>
                        <span>Items: {svc.catalog.length}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => openEditForm(svc)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">edit</span>
                        <span>Edit Service</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenServiceTab(svc.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-300 text-orange-900 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <span className="material-symbols-outlined text-[14px]">inventory</span>
                        <span>Items &amp; Settings</span>
                      </button>

                      {onOpenServiceScreen && (
                        <button
                          type="button"
                          onClick={() => onOpenServiceScreen(svc)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                        >
                          Open
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCountryModalService(svc)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                        title="Show/Hide this service per country across 195 countries"
                      >
                        <span className="material-symbols-outlined text-[14px]">public</span>
                        <span>195 Countries</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canManage}
                        onClick={() => {
                          const nextEnabled = !isShownNow;
                          if (selectedCountryCode === 'ALL') {
                            saveManagedService(svc.id, { enabled: nextEnabled });
                            clearServiceCountryOverrides(svc.id);
                            onNotify(
                              `${svc.title} ${nextEnabled ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} across all 195 countries.`
                            );
                          } else {
                            setServiceCountryVisibility(svc.id, selectedCountryCode, nextEnabled);
                            onNotify(
                              `${svc.title} ${nextEnabled ? 'SHOWN (ON)' : 'HIDDEN (OFF)'} in ${selectedCountryCode}.`
                            );
                          }
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border cursor-pointer disabled:opacity-40 inline-flex items-center gap-1 ${
                          isShownNow
                            ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-rose-600 hover:border-rose-700'
                            : 'bg-rose-600 border-rose-700 text-white hover:bg-emerald-600 hover:border-emerald-700'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {isShownNow ? 'visibility' : 'visibility_off'}
                        </span>
                        <span>{isShownNow ? 'Hide Service' : 'Show Service'}</span>
                      </button>

                      {svc.isCustom && isSuperAdmin && (
                        isConfirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteCustomService(svc.id);
                                setConfirmDeleteId(null);
                                onNotify(`Deleted custom service "${svc.title}".`);
                              }}
                              className="px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-extrabold cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(svc.id)}
                            className="px-2 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-300 text-red-700 text-[11px] font-bold cursor-pointer"
                            title="Delete Custom Service"
                          >
                            Delete
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {zoomModal && (
        <FullScreenPhotoZoomModal
          photoUrl={zoomModal.url}
          title={zoomModal.title}
          onClose={() => setZoomModal(null)}
        />
      )}

      {countryModalService && (
        <ServiceCountryVisibilityModal
          service={countryModalService}
          panel={panel}
          onClose={() => setCountryModalService(null)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
