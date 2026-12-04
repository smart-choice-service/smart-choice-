import { RefObject, useEffect, useRef, useState } from 'react';
import { clampBannerDisplaySeconds } from '../data/servicesData';
import { useAdminPlatformData } from '../utils/adminServicesStore';
import { ResilientImage } from './ResilientImage';

function getYouTubeEmbedUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '');
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = u.pathname.split('/').filter(Boolean)[0] || null;
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname === '/watch') {
        videoId = u.searchParams.get('v');
      } else if (u.pathname.startsWith('/shorts/') || u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.split('/')[2] || null;
      }
    }
    if (!videoId) return null;
    return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&mute=1&loop=1&playlist=${encodeURIComponent(videoId)}&controls=0&playsinline=1&rel=0&modestbranding=1`;
  } catch {
    return null;
  }
}

function BannerVideoMedia({
  src,
  containerRef,
}: {
  src: string;
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const youtubeEmbed = getYouTubeEmbedUrl(src);

  useEffect(() => {
    if (youtubeEmbed) return;
    const vid = videoRef.current;
    if (!vid) return;

    vid.muted = true;
    vid.defaultMuted = true;
    vid.loop = true;
    vid.playsInline = true;
    try {
      vid.currentTime = 0;
    } catch {
      // ignore seek before metadata load
    }

    let isIntersectingNow = true;

    const tryPlay = () => {
      vid.muted = true;
      vid.defaultMuted = true;
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    };

    const syncVisibilityPlayback = () => {
      if (document.visibilityState === 'hidden' || !isIntersectingNow) {
        vid.pause();
      } else {
        tryPlay();
      }
    };

    tryPlay();

    const observerTarget = containerRef.current ?? vid;
    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isIntersectingNow = entry.isIntersecting;
              if (entry.isIntersecting && document.visibilityState !== 'hidden') {
                tryPlay();
              } else {
                vid.pause();
              }
            },
            { threshold: 0.01 }
          )
        : null;

    observer?.observe(observerTarget);
    document.addEventListener('visibilitychange', syncVisibilityPlayback);

    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', syncVisibilityPlayback);
      try {
        vid.pause();
        vid.removeAttribute('src');
      } catch {
        // ignore video teardown errors
      }
    };
  }, [src, youtubeEmbed, containerRef]);

  if (youtubeEmbed) {
    return (
      <iframe
        src={youtubeEmbed}
        title="Banner Video"
        loading="lazy"
        allow="autoplay; encrypted-media; picture-in-picture"
        className="w-full h-full border-0 pointer-events-none"
      />
    );
  }

  return (
    <video
      ref={videoRef}
      src={src}
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      onCanPlay={(e) => {
        if (document.visibilityState === 'hidden') return;
        const vid = e.currentTarget;
        vid.muted = true;
        vid.defaultMuted = true;
        void vid.play().catch(() => {});
      }}
      className="w-full h-full object-cover block"
    />
  );
}

export function HeroMovingAdBackdrop() {
  const { adSlides } = useAdminPlatformData();
  const enabledSlides = adSlides.filter((ad) => ad.enabled !== false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const safeIndex = enabledSlides.length > 0 ? activeIndex % enabledSlides.length : 0;
  const activeSlide = enabledSlides[safeIndex] ?? null;
  const activeSeconds = clampBannerDisplaySeconds(activeSlide?.displaySeconds);

  useEffect(() => {
    if (enabledSlides.length <= 1) return;
    let timerId: number | null = null;
    const schedule = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      if (document.hidden) return;
      timerId = window.setTimeout(() => {
        if (!document.hidden) {
          setActiveIndex((prev) => (prev + 1) % enabledSlides.length);
        }
      }, activeSeconds * 1000);
    };
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [enabledSlides.length, safeIndex, activeSlide?.id, activeSeconds]);

  if (!activeSlide) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none"
    >
      <div
        className="w-full h-full relative overflow-hidden transition-opacity duration-300"
        style={{ backgroundColor: activeSlide.bgColor }}
      >
        {activeSlide.mediaType === 'video' && activeSlide.videoUrl ? (
          <BannerVideoMedia src={activeSlide.videoUrl} containerRef={containerRef} />
        ) : (
          <ResilientImage
            src={activeSlide.imageUrl}
            alt=""
            className="w-full h-full object-cover block"
            fallbackGradient={activeSlide.fallbackGradient}
            fallbackIcon="campaign"
          />
        )}
      </div>
    </div>
  );
}
