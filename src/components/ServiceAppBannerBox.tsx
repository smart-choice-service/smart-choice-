import { useEffect, useRef, useState } from 'react';
import { useServiceAppBanner } from '../utils/adminServicesStore';
import { ResilientImage } from './ResilientImage';

interface ServiceAppBannerBoxProps {
  serviceId: string;
  onAction?: () => void;
  actionLabel?: string;
  variant?: 'strip' | 'mart';
}

export function ServiceAppBannerBox({
  serviceId,
  onAction,
  actionLabel,
  variant = 'strip',
}: ServiceAppBannerBoxProps) {
  const banner = useServiceAppBanner(serviceId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoErr, setVideoErr] = useState(false);

  const isVideo = banner.mediaType === 'video' && Boolean(banner.videoUrl?.trim());
  const activeSrc = isVideo ? banner.videoUrl.trim() : banner.imageUrl.trim();

  useEffect(() => {
    setVideoErr(false);
  }, [activeSrc, isVideo]);

  useEffect(() => {
    if (!banner.enabled || !isVideo || videoErr) return;
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = true;
    vid.defaultMuted = true;
    vid.playsInline = true;
    void vid.play().catch(() => {});
  }, [banner.enabled, isVideo, activeSrc, videoErr]);

  if (!banner.enabled || !activeSrc) {
    return null;
  }

  if (variant === 'mart') {
    return (
      <section
        aria-label={banner.title || 'Mart Promotional Banner'}
        className="w-full h-28 sm:h-36 rounded-2xl overflow-hidden shadow-sm border border-slate-700/40 bg-[#0B132B] relative"
      >
        <button
          type="button"
          onClick={onAction}
          aria-label={banner.title || 'Explore Mart Catalog'}
          className="w-full h-full block cursor-pointer p-0 border-0 bg-transparent relative"
        >
          {isVideo && !videoErr ? (
            <video
              ref={videoRef}
              key={activeSrc}
              src={activeSrc}
              poster={banner.imageUrl || '/assets/services/ad_mart.jpg'}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              onCanPlay={(e) => {
                const vid = e.currentTarget;
                vid.muted = true;
                vid.defaultMuted = true;
                void vid.play().catch(() => {});
              }}
              onError={() => setVideoErr(true)}
              className="w-full h-full object-cover block"
            />
          ) : (
            <ResilientImage
              src={banner.imageUrl || '/assets/services/ad_mart.jpg'}
              alt={banner.title || 'Mart Banner'}
              className="w-full h-full object-cover block"
              fallbackIcon="shopping_cart"
              fallbackLabel={banner.serviceTitle}
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
          {banner.badgeLabel && (
            <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-md bg-orange-600/90 text-white text-[10px] font-extrabold uppercase tracking-wider shadow">
              {banner.badgeLabel}
            </span>
          )}
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label={banner.title || `${serviceId} Promo Banner`}
      className="shrink-0 bg-[#0b1533] border-b border-outline-variant/40 px-3 sm:px-4 py-2"
    >
      <div className="max-w-5xl mx-auto rounded-xl overflow-hidden border border-white/15 bg-[#050d25] shadow-md relative">
        <div className="relative h-28 sm:h-36 w-full bg-black/40">
          {isVideo && !videoErr ? (
            <video
              ref={videoRef}
              key={activeSrc}
              src={activeSrc}
              poster={banner.imageUrl || undefined}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              onCanPlay={(e) => {
                const vid = e.currentTarget;
                vid.muted = true;
                vid.defaultMuted = true;
                void vid.play().catch(() => {});
              }}
              onError={() => setVideoErr(true)}
              className="w-full h-full object-cover block"
            />
          ) : (
            <ResilientImage
              src={banner.imageUrl}
              alt={banner.title}
              className="w-full h-full object-cover block"
              fallbackIcon="campaign"
              fallbackLabel={banner.serviceTitle}
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/20" />
          <div className="absolute top-2 left-2.5 flex items-center gap-1.5">
            {banner.badgeLabel && (
              <span className="px-2 py-0.5 rounded-md bg-orange-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow">
                {banner.badgeLabel}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md bg-black/70 border border-white/20 text-emerald-300 text-[9px] font-extrabold uppercase tracking-wider">
              {isVideo ? 'Video Ad' : 'Promo'}
            </span>
          </div>
          <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-white truncate">
                {banner.title}
              </div>
              {banner.subtitle && (
                <div className="text-[10px] sm:text-[11px] text-slate-200 truncate">
                  {banner.subtitle}
                </div>
              )}
            </div>
            {onAction && actionLabel && (
              <button
                type="button"
                onClick={onAction}
                className="px-2.5 py-1 rounded-lg bg-[#ff7a00] hover:bg-orange-600 text-white text-[11px] font-extrabold cursor-pointer shrink-0 shadow"
              >
                {actionLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
