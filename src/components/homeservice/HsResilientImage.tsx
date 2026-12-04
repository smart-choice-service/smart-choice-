import { useEffect, useState } from 'react';

interface HsResilientImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackIcon?: string;
}

export function HsResilientImage({
  src,
  alt,
  className = '',
  fallbackIcon = 'image',
}: HsResilientImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-surface-container text-outline select-none ${className}`}
      >
        <span className="material-symbols-outlined text-xl" aria-hidden="true">
          {fallbackIcon}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
