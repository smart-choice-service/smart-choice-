import { useEffect, useState } from 'react';
import { HsResilientImage } from './HsResilientImage';
import type { AdBanner } from './types';

interface BannerCarouselPreviewProps {
  ads: AdBanner[];
  onSelectService?: (service: string) => void;
}

export function BannerCarouselPreview({
  ads,
  onSelectService,
}: BannerCarouselPreviewProps) {
  const activeAds = ads.filter((ad) => ad.active);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (activeAds.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeAds.length);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeAds.length, paused]);

  const safeIndex = activeAds.length > 0 ? currentIndex % activeAds.length : 0;
  const currentAd = activeAds[safeIndex];

  if (activeAds.length === 0) {
    return (
      <div className="rounded-lg bg-surface-container-low border border-outline-variant p-6 flex flex-col items-center justify-center text-center gap-2">
        <span className="material-symbols-outlined text-[28px] text-outline" aria-hidden="true">
          visibility_off
        </span>
        <p className="font-title text-[16px] font-semibold text-on-surface">
          No active banners visible to customers
        </p>
        <p className="font-body text-[13px] text-on-surface-variant max-w-md">
          Turn ON at least one promotional banner to display it on the Smart
          Choice customer and partner home carousel.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-surface-container-low border border-outline-variant p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-headline text-[16px] font-bold text-on-surface">
            Customer Home Carousel Preview
          </span>
          <span className="font-body text-[12px] text-on-surface-variant tabular-nums">
            {safeIndex + 1} / {activeAds.length} active · 3s auto-slide
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex items-center gap-1 rounded-sm bg-surface-container px-2.5 py-1 font-label text-[12px] font-semibold text-on-surface hover:bg-surface-container-high whitespace-nowrap cursor-pointer"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {paused ? 'play_arrow' : 'pause'}
            </span>
            <span>{paused ? 'Resume' : 'Pause'}</span>
          </button>
          <button
            type="button"
            aria-label="Previous active banner"
            onClick={() =>
              setCurrentIndex(
                (prev) => (prev - 1 + activeAds.length) % activeAds.length,
              )
            }
            className="p-1.5 rounded-sm bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            aria-label="Next active banner"
            onClick={() =>
              setCurrentIndex((prev) => (prev + 1) % activeAds.length)
            }
            className="p-1.5 rounded-sm bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </div>
      </div>

      <div className="relative rounded-md overflow-hidden border border-outline-variant h-44 sm:h-52 bg-primary">
        <HsResilientImage
          src={currentAd.imageUrl}
          alt={currentAd.title}
          className="w-full h-full object-cover"
          fallbackIcon="campaign"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1 max-w-xl">
              <span className="font-label text-[12px] font-semibold text-primary-container">
                {currentAd.service}
                {currentAd.offerCode
                  ? ` · Promo Code: ${currentAd.offerCode}`
                  : ''}
              </span>
              <h3 className="font-headline text-[18px] sm:text-[20px] leading-[24px] font-bold text-white">
                {currentAd.title}
              </h3>
            </div>
            {onSelectService && (
              <button
                type="button"
                onClick={() => onSelectService(currentAd.service)}
                className="rounded-md bg-white text-primary px-3.5 py-2 font-label text-[12px] font-semibold hover:bg-primary-container transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                View {currentAd.service} Bookings
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5">
        {activeAds.map((ad, idx) => (
          <button
            key={ad.id}
            type="button"
            aria-label={`Show banner ${idx + 1}: ${ad.title}`}
            onClick={() => setCurrentIndex(idx)}
            className={`h-2 rounded-full transition-all cursor-pointer ${
              idx === safeIndex
                ? 'w-6 bg-primary'
                : 'w-2 bg-outline-variant hover:bg-outline'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
