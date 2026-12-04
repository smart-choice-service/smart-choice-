import { useState } from 'react';
import { BannerCarouselPreview } from './BannerCarouselPreview';
import { HsResilientImage } from './HsResilientImage';
import { BANNER_IMAGES } from './initialData';
import { SERVICE_CATEGORIES, type AdBanner } from './types';

const DEFAULT_FORM_IMAGE = BANNER_IMAGES.cleaning;

function formatDisplayDate(isoDate: string) {
  if (!isoDate) return '';
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface ManageAdsScreenProps {
  ads: AdBanner[];
  onToggleStatus: (adId: number) => void;
  onDeleteAd: (adId: number) => void;
  onSaveAd: (ad: Omit<AdBanner, 'id'>, editingId: number | null) => void;
  onJumpToServiceBookings: (service: string) => void;
}

export function ManageAdsScreen({
  ads,
  onToggleStatus,
  onDeleteAd,
  onSaveAd,
  onJumpToServiceBookings,
}: ManageAdsScreenProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [offerCode, setOfferCode] = useState('');
  const [service, setService] = useState('Cleaning');
  const [startDate, setStartDate] = useState('2026-11-20');
  const [endDate, setEndDate] = useState('2026-12-31');
  const [imageUrl, setImageUrl] = useState(DEFAULT_FORM_IMAGE);
  const [active, setActive] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setOfferCode('');
    setService('Cleaning');
    setStartDate('2026-11-20');
    setEndDate('2026-12-31');
    setImageUrl(DEFAULT_FORM_IMAGE);
    setActive(true);
  };

  const handleEditAd = (ad: AdBanner) => {
    setEditingId(ad.id);
    setTitle(ad.title);
    setOfferCode(ad.offerCode);
    setService(ad.service);
    setStartDate(ad.startDate);
    setEndDate(ad.endDate);
    setImageUrl(ad.imageUrl);
    setActive(ad.active);
    setFeedbackMessage(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result;
      if (typeof result === 'string') setImageUrl(result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSaveAd(
      {
        title: title.trim(),
        offerCode: offerCode.trim().toUpperCase(),
        service,
        startDate,
        endDate,
        imageUrl: imageUrl || DEFAULT_FORM_IMAGE,
        active,
      },
      editingId,
    );
    setFeedbackMessage(
      editingId !== null
        ? `Updated banner #${editingId} successfully.`
        : 'New promotional banner added to Home Page carousel.',
    );
    resetForm();
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-[28px] leading-[36px] tracking-[-0.25px] font-bold text-on-surface">
            Manage Ads / Banners
          </h1>
          <p className="font-body text-[14px] leading-[20px] text-on-surface-variant">
            Admin-only controls for Home Page promotional banners. Customers and
            Smart Professionals only see active ads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-surface-container-low border border-outline-variant text-on-surface px-4 py-2.5 font-label text-[14px] font-semibold hover:bg-surface-container transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showPreview ? 'visibility_off' : 'slideshow'}
            </span>
            <span>
              {showPreview ? 'Hide Carousel Preview' : 'Preview Live Carousel'}
            </span>
          </button>

          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-primary text-on-primary px-4 py-2.5 font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_photo_alternate
            </span>
            <span>Add New Ad</span>
          </button>
        </div>
      </header>

      {feedbackMessage && (
        <div
          role="status"
          className="rounded-md bg-success-container text-on-success-container border border-success/20 px-4 py-2.5 flex items-center justify-between gap-3"
        >
          <span className="font-label text-[13px] font-semibold">
            {feedbackMessage}
          </span>
          <button
            type="button"
            onClick={() => setFeedbackMessage(null)}
            aria-label="Dismiss message"
            className="p-1 rounded-sm hover:bg-success/10 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {showPreview && (
        <BannerCarouselPreview
          ads={ads}
          onSelectService={onJumpToServiceBookings}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Home page ad banners"
          className="lg:col-span-7 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-headline text-[18px] leading-[24px] font-bold text-on-surface tabular-nums">
              Home Page Banners ({ads.length})
            </h2>
            <span className="font-label text-[11px] leading-[14px] tracking-[0.25px] font-semibold text-outline">
              Auto-slides every 3s
            </span>
          </div>

          {ads.length === 0 ? (
            <div className="rounded-lg bg-surface-container-low border border-outline-variant p-8 flex flex-col items-center justify-center text-center gap-3">
              <span className="material-symbols-outlined text-[32px] text-outline" aria-hidden="true">
                campaign
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-[16px] font-semibold text-on-surface">
                  No promotional banners configured
                </h3>
                <p className="font-body text-[14px] text-on-surface-variant">
                  Create your first Home Page banner using the form on the
                  right.
                </p>
              </div>
              <button
                type="button"
                onClick={resetForm}
                className="rounded-md bg-primary text-on-primary px-4 py-2 font-label text-[13px] font-semibold hover:bg-on-primary-container cursor-pointer"
              >
                Create First Banner
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {ads.map((ad) => (
                <article
                  key={ad.id}
                  className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start gap-3">
                    <HsResilientImage
                      src={ad.imageUrl}
                      alt={ad.title}
                      className="w-28 h-16 rounded-sm object-cover border border-outline-variant shrink-0"
                      fallbackIcon="campaign"
                    />
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full font-label text-[11px] leading-[14px] font-semibold ${
                            ad.active
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container-high text-on-surface-variant'
                          }`}
                        >
                          {ad.active ? 'Active' : 'Inactive'}
                        </span>
                        <span
                          className={`font-mono text-[13px] leading-[18px] font-medium tabular-nums ${
                            ad.offerCode ? 'text-icon-blue' : 'text-outline'
                          }`}
                        >
                          {ad.offerCode || 'No Code'}
                        </span>
                      </div>
                      <h3 className="font-title text-[16px] leading-[22px] font-semibold text-on-surface">
                        {ad.title}
                      </h3>
                      <p className="font-body text-[12px] leading-[18px] text-on-surface-variant tabular-nums">
                        Service: {ad.service} ·{' '}
                        {formatDisplayDate(ad.startDate)} –{' '}
                        {formatDisplayDate(ad.endDate)}
                      </p>
                    </div>
                  </div>

                  <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant">
                    <button
                      type="button"
                      onClick={() => onToggleStatus(ad.id)}
                      className="rounded-md bg-surface-container text-on-surface px-3 py-1.5 font-label text-[12px] font-semibold hover:bg-surface-container-high transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {ad.active ? 'Turn OFF Ad' : 'Turn ON Ad'}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleEditAd(ad)}
                        className="rounded-md bg-surface-container-low border border-outline-variant text-on-surface px-3 py-1.5 font-label text-[12px] font-semibold hover:bg-surface-container transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Edit
                      </button>

                      {confirmDeleteId === ad.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteAd(ad.id);
                              setConfirmDeleteId(null);
                              if (editingId === ad.id) resetForm();
                            }}
                            className="rounded-md bg-error text-on-error px-3 py-1.5 font-label text-[12px] font-semibold hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md bg-surface-container text-on-surface px-2.5 py-1.5 font-label text-[12px] font-semibold hover:bg-surface-container-high whitespace-nowrap cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ad.id)}
                          className="rounded-md bg-error-container text-on-error-container px-3 py-1.5 font-label text-[12px] font-semibold hover:bg-error hover:text-on-error transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </footer>
                </article>
              ))}
            </div>
          )}
        </section>

        <section
          aria-labelledby="ad-form-heading"
          className="lg:col-span-5 rounded-lg bg-surface-container-low border border-outline-variant p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="ad-form-heading"
              className="font-headline text-[18px] leading-[24px] font-bold text-on-surface"
            >
              {editingId !== null
                ? `Edit Ad Banner #${editingId}`
                : 'Add New Ad Banner'}
            </h2>
            {editingId !== null && (
              <button
                type="button"
                onClick={resetForm}
                className="font-label text-[12px] font-semibold text-icon-blue hover:underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="rounded-md bg-surface p-3 border border-outline-variant flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Upload Banner Photo *
                </span>
                <label className="cursor-pointer inline-flex items-center gap-1 rounded-sm bg-primary-container text-on-primary-container px-2.5 py-1 font-label text-[11px] font-semibold hover:bg-surface-container-high transition-colors">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    upload
                  </span>
                  <span>Choose Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </label>
              </div>
              <HsResilientImage
                src={imageUrl}
                alt="Ad banner preview"
                className="w-full h-28 rounded-sm object-cover border border-outline-variant"
                fallbackIcon="add_photo_alternate"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="font-body text-[11px] text-on-surface-variant">
                  Quick preset:
                </span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      ['Cleaning', BANNER_IMAGES.cleaning],
                      ['AC Service', BANNER_IMAGES.ac],
                      ['Salon', BANNER_IMAGES.salon],
                    ] as const
                  ).map(([label, url]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setImageUrl(url)}
                      className={`px-2 py-0.5 rounded-sm font-label text-[11px] font-semibold border transition-colors cursor-pointer ${
                        imageUrl === url
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:bg-surface-container'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Ad Title *
              </span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 50% OFF - First Home Cleaning"
                className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Offer Code
                </span>
                <input
                  type="text"
                  value={offerCode}
                  onChange={(e) => setOfferCode(e.target.value)}
                  placeholder="e.g. SMART50"
                  className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-mono text-[13px] font-medium text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Link to Service *
                </span>
                <select
                  required
                  value={service}
                  onChange={(e) => setService(e.target.value)}
                  className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                >
                  {SERVICE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  Start Date *
                </span>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-semibold text-on-surface">
                  End Date *
                </span>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-[14px] text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
            </div>

            <div className="flex items-center justify-between rounded-md bg-surface p-3 border border-outline-variant">
              <span className="font-label text-[12px] font-semibold text-on-surface">
                Banner Status
              </span>
              <button
                type="button"
                onClick={() => setActive((prev) => !prev)}
                className={`rounded-full px-3 py-1 font-label text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-success-container text-on-success-container'
                    : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                {active ? 'Active' : 'Inactive'}
              </button>
            </div>

            <button
              type="submit"
              className="w-full rounded-md bg-primary text-on-primary px-4 py-3 font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors cursor-pointer"
            >
              {editingId !== null ? 'Update Ad Banner' : 'Save Ad Banner'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
