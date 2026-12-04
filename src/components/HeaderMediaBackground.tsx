import React, { useEffect, useRef, useState } from 'react';
import { useSmartDrive } from '../context/SmartDriveContext';
import { DEFAULT_HEADER_MEDIA, IMAGES } from '../data/smartDriveData';
import type { HeaderMediaConfig } from '../types';

interface HeaderMediaBackgroundProps {
  target: 'customer' | 'driver' | 'login' | 'admin';
  overrideConfig?: HeaderMediaConfig;
}

const OVERLAY_CLASS_MAP: Record<string, Record<number, string>> = {
  '#FFFFFF': {
    0: 'bg-white/0',
    10: 'bg-white/10',
    20: 'bg-white/20',
    30: 'bg-white/30',
    40: 'bg-white/40',
    50: 'bg-white/50',
    60: 'bg-white/60',
    70: 'bg-white/70',
    80: 'bg-white/80',
    90: 'bg-white/90',
  },
  '#020617': {
    0: 'bg-slate-950/0',
    10: 'bg-slate-950/10',
    20: 'bg-slate-950/20',
    30: 'bg-slate-950/30',
    40: 'bg-slate-950/40',
    50: 'bg-slate-950/50',
    60: 'bg-slate-950/60',
    70: 'bg-slate-950/70',
    80: 'bg-slate-950/80',
    90: 'bg-slate-950/90',
  },
  '#0F1E36': {
    0: 'bg-navy/0',
    10: 'bg-navy/10',
    20: 'bg-navy/20',
    30: 'bg-navy/30',
    40: 'bg-navy/40',
    50: 'bg-navy/50',
    60: 'bg-navy/60',
    70: 'bg-navy/70',
    80: 'bg-navy/80',
    90: 'bg-navy/90',
  },
  '#000000': {
    0: 'bg-black/0',
    10: 'bg-black/10',
    20: 'bg-black/20',
    30: 'bg-black/30',
    40: 'bg-black/40',
    50: 'bg-black/50',
    60: 'bg-black/60',
    70: 'bg-black/70',
    80: 'bg-black/80',
    90: 'bg-black/90',
  },
};

const BLUR_CLASS_MAP: Record<number, string> = {
  0: '',
  2: 'blur-[2px] scale-105',
  4: 'blur-[4px] scale-105',
  6: 'blur-[6px] scale-110',
};

export function isLightHeaderOverlay(
  headerMedia: HeaderMediaConfig | undefined,
  target: 'customer' | 'driver' | 'login' | 'admin'
): boolean {
  const cfg: HeaderMediaConfig = {
    ...DEFAULT_HEADER_MEDIA,
    ...(headerMedia || {}),
  };
  const isTargetEnabled =
    target === 'customer'
      ? cfg.showOnCustomer !== false
      : target === 'driver'
        ? cfg.showOnDriver !== false
        : target === 'login'
          ? cfg.showOnLogin !== false
          : cfg.showOnAdmin !== false;
  if (!isTargetEnabled || cfg.mode === 'solid') return false;
  return (cfg.overlayTint || '#FFFFFF').toUpperCase() === '#FFFFFF';
}

export const HeaderMediaBackground: React.FC<HeaderMediaBackgroundProps> = ({
  target,
  overrideConfig,
}) => {
  const { masterConfig } = useSmartDrive();
  const cfg: HeaderMediaConfig = {
    ...DEFAULT_HEADER_MEDIA,
    ...(masterConfig.headerMedia || {}),
    ...(overrideConfig || {}),
  };

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  const isTargetEnabled =
    target === 'customer'
      ? cfg.showOnCustomer !== false
      : target === 'driver'
        ? cfg.showOnDriver !== false
        : target === 'login'
          ? cfg.showOnLogin !== false
          : cfg.showOnAdmin !== false;

  const effectiveMode = !isTargetEnabled ? 'solid' : cfg.mode;
  const videoSrc = cfg.videoUrl || IMAGES.headerVideoDay;
  const posterSrc = cfg.posterUrl || IMAGES.headerBanner;

  useEffect(() => {
    setVideoFailed(false);
  }, [videoSrc, effectiveMode]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || effectiveMode !== 'video') return;
    const mustMute = cfg.muted || cfg.autoplay;
    vid.muted = mustMute;
    vid.defaultMuted = mustMute;
    vid.playbackRate = cfg.playbackRate || 1;
    if (cfg.autoplay) {
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          vid.muted = true;
          vid.defaultMuted = true;
          void vid.play().catch(() => {});
        });
      }
    } else {
      vid.pause();
    }
  }, [effectiveMode, videoSrc, cfg.autoplay, cfg.loop, cfg.muted, cfg.playbackRate]);

  const normalizedTint = (cfg.overlayTint || '#FFFFFF').toUpperCase();
  const isLightTint = normalizedTint === '#FFFFFF';
  const roundedOpacity = Math.max(0, Math.min(90, Math.round((cfg.overlayOpacity ?? 55) / 10) * 10));
  const tintBucket = OVERLAY_CLASS_MAP[normalizedTint] || OVERLAY_CLASS_MAP['#FFFFFF'];
  const overlayClass = tintBucket[roundedOpacity] || (isLightTint ? 'bg-white/50' : 'bg-slate-950/50');
  const roundedBlur = Math.max(0, Math.min(6, Math.round((cfg.blurPx ?? 0) / 2) * 2));
  const blurClass = BLUR_CLASS_MAP[roundedBlur] || '';

  if (effectiveMode === 'solid') {
    return (
      <>
        <div className="absolute inset-0 bg-gradient-to-b from-navy via-navy to-navy-dark" />
        <div className={`absolute inset-0 ${overlayClass}`} />
      </>
    );
  }

  return (
    <>
      {/* Lighter & brighter backdrop image so moving cars look vivid before first video frame */}
      <img
        src={posterSrc}
        alt="Dubai Smart Drive fleet road"
        referrerPolicy="no-referrer"
        className={`absolute inset-0 w-full h-full object-cover object-[50%_62%] brightness-125 contrast-105 saturate-110 ${blurClass}`}
      />

      {effectiveMode === 'video' && !videoFailed && (
        <video
          key={videoSrc}
          ref={videoRef}
          src={videoSrc}
          poster={posterSrc}
          autoPlay={cfg.autoplay}
          loop={cfg.loop}
          muted={cfg.muted || cfg.autoplay}
          playsInline
          preload="auto"
          onError={() => setVideoFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover object-[50%_64%] brightness-125 contrast-105 saturate-110 ${blurClass}`}
        />
      )}

      {/* Light white or dark transparent overlay + soft vignette for crisp Smart Drive text readability */}
      <div className={`absolute inset-0 ${overlayClass}`} />
      {isLightTint ? (
        <div className="absolute inset-0 bg-gradient-to-b from-white/55 via-white/25 to-white/60" />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/45" />
      )}
    </>
  );
};
