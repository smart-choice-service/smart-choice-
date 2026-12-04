import { useState } from 'react';

interface CountryFlagBadgeProps {
  code: string;
  flag: string;
  name: string;
  size?: number;
}

export function CountryFlagBadge({
  code,
  flag,
  name,
  size = 32,
}: CountryFlagBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const cleanCode = (code || '').trim().toUpperCase();

  if (cleanCode === 'ALL' || !/^[A-Z]{2}$/.test(cleanCode) || imgFailed) {
    return (
      <span
        role="img"
        aria-label={name}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          fontSize: `${Math.max(24, size - 2)}px`,
        }}
        className="inline-flex items-center justify-center leading-none shrink-0 select-none"
      >
        {flag || '🌐'}
      </span>
    );
  }

  return (
    <img
      src={`https://flagcdn.com/w80/${cleanCode.toLowerCase()}.png`}
      alt={`${name} flag`}
      width={size}
      height={Math.round(size * 0.72)}
      loading="lazy"
      onError={() => setImgFailed(true)}
      style={{
        width: `${size}px`,
        height: `${Math.round(size * 0.72)}px`,
        minWidth: `${size}px`,
      }}
      className="object-cover rounded-[4px] border border-slate-200 shrink-0 bg-white block"
    />
  );
}
