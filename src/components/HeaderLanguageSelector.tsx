import { useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types';
import { LANGUAGE_OPTIONS } from '../utils/i18nAndCurrency';

interface HeaderLanguageSelectorProps {
  language: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  titleLabel?: string;
}

export function HeaderLanguageSelector({
  language,
  onSelectLanguage,
  titleLabel = 'Select Language',
}: HeaderLanguageSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) ?? LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div dir="ltr" ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${titleLabel}: ${selectedOption.nativeName}`}
        title={`${titleLabel}: ${selectedOption.label} (${selectedOption.nativeName})`}
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer select-none ${
          isOpen
            ? 'bg-orange-50 border-[#ff6b35] text-[#ea580c]'
            : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
        }`}
      >
        <span className="material-symbols-outlined text-[14px] text-[#ff6b35] leading-none">
          translate
        </span>
        <span className="leading-none">{selectedOption.flag}</span>
        <span className="hidden min-[420px]:inline truncate max-w-[70px]">
          {selectedOption.nativeName}
        </span>
        <span className="min-[420px]:hidden uppercase text-[10px]">
          {selectedOption.code}
        </span>
        <span className="material-symbols-outlined text-[14px] text-slate-500 leading-none">
          expand_more
        </span>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={titleLabel}
          className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden"
        >
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
              <span className="material-symbols-outlined text-[14px] text-[#ff6b35]">
                translate
              </span>
              <span>{titleLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close language menu"
              className="text-slate-400 hover:text-slate-700 text-xs font-bold leading-none cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {LANGUAGE_OPTIONS.map((opt) => {
              const isSelected = opt.code === language;
              return (
                <button
                  key={opt.code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectLanguage(opt.code);
                    setIsOpen(false);
                  }}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-orange-50/90 text-slate-900'
                      : 'hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="text-base leading-none shrink-0">{opt.flag}</span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold truncate leading-tight">
                        {opt.nativeName}
                      </span>
                      {opt.nativeName !== opt.label && (
                        <span className="block text-[10px] text-slate-500 truncate leading-tight">
                          {opt.label}
                        </span>
                      )}
                    </span>
                  </span>

                  {isSelected && (
                    <span className="material-symbols-outlined text-[16px] text-emerald-600 shrink-0">
                      check_circle
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
