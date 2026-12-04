import { useEffect, useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackGradient?: string;
  fallbackIcon?: string;
  fallbackLabel?: string;
  fallbackImageSrc?: string;
}

export function ResilientImage({
  src,
  alt,
  className = 'w-full h-full object-cover block',
  fallbackGradient = 'from-slate-800 to-slate-900',
  fallbackIcon = 'image',
  fallbackLabel,
  fallbackImageSrc,
}: ResilientImageProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || !src.trim() || hasError) {
    if (fallbackImageSrc) {
      return (
        <img
          src={fallbackImageSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={className}
        />
      );
    }
    return (
      <div
        className={`w-full h-full bg-gradient-to-br ${fallbackGradient} flex flex-col items-center justify-center p-3 text-center select-none`}
        role="img"
        aria-label={alt}
      >
        <span className="material-symbols-outlined text-3xl text-white/80 mb-1">
          {fallbackIcon}
        </span>
        {fallbackLabel && (
          <span className="text-[11px] font-semibold text-white/90 tracking-wide uppercase">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setHasError(true)}
    />
  );
}
