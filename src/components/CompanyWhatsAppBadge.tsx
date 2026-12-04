import { useState } from 'react';
import { useCompanyWhatsApp } from '../utils/adminPanelStore';

interface CompanyWhatsAppBadgeProps {
  variant?: 'light' | 'dark' | 'compact' | 'pill' | 'icon-help';
  audience?: 'Customer' | 'Partner' | 'Support' | 'Help Center';
  className?: string;
}

export function CompanyWhatsAppBadge({
  variant = 'light',
  audience = 'Support',
  className = '',
}: CompanyWhatsAppBadgeProps) {
  const whatsappNumber = useCompanyWhatsApp();
  const [copied, setCopied] = useState(false);

  const cleanWa = whatsappNumber.replace(/[^0-9]/g, '');
  const waHref = cleanWa ? `https://wa.me/${cleanWa}` : '#';

  const handleCopy = () => {
    if (!whatsappNumber) return;
    try {
      void navigator.clipboard?.writeText(whatsappNumber);
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  if (variant === 'icon-help') {
    return (
      <div className={`w-full flex items-center justify-center ${className}`}>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Help Center WhatsApp"
          title="Help Center"
          className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white hover:bg-emerald-50 border border-emerald-200 shadow-xs text-slate-900 transition-colors cursor-pointer"
        >
          <span className="w-8 h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center shrink-0 shadow-xs">
            <svg
              viewBox="0 0 32 32"
              className="w-4 h-4 fill-current"
              aria-hidden="true"
            >
              <path d="M16.004 3C8.832 3 3 8.832 3 16.004c0 2.293.6 4.53 1.74 6.504L3 29l6.652-1.716A12.94 12.94 0 0 0 16.004 29C23.176 29 29 23.168 29 16.004 29 8.832 23.176 3 16.004 3zm0 23.62c-2.01 0-3.98-.535-5.702-1.548l-.41-.242-3.947 1.018 1.053-3.848-.266-.424A10.56 10.56 0 0 1 5.388 16c0-5.854 4.762-10.616 10.616-10.616 5.853 0 10.615 4.762 10.615 10.616 0 5.854-4.762 10.62-10.615 10.62zm5.822-7.954c-.319-.16-1.888-.932-2.18-1.038-.293-.106-.505-.16-.718.16-.213.319-.825 1.038-1.01 1.251-.187.213-.373.24-.692.08-.32-.16-1.348-.497-2.568-1.585-.949-.846-1.59-1.891-1.776-2.21-.186-.32-.02-.493.14-.652.144-.143.32-.373.479-.559.16-.186.213-.319.32-.532.106-.213.053-.399-.027-.559-.08-.16-.718-1.73-.984-2.369-.259-.622-.523-.538-.718-.548l-.612-.01c-.213 0-.559.08-.852.399-.292.319-1.117 1.091-1.117 2.66 0 1.569 1.144 3.085 1.304 3.298.16.213 2.252 3.439 5.456 4.822.762.329 1.357.526 1.821.673.765.243 1.461.209 2.012.127.614-.092 1.888-.772 2.154-1.517.266-.745.266-1.384.186-1.517-.08-.133-.293-.213-.612-.372z" />
            </svg>
          </span>
          <span className="text-xs font-extrabold text-slate-900">Help Center</span>
        </a>
      </div>
    );
  }

  if (variant === 'pill') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-950 text-[10px] font-semibold ${className}`}
      >
        <span className="font-extrabold text-emerald-800">💬 Company WhatsApp:</span>
        <span className="font-mono font-bold text-slate-950">{whatsappNumber}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-extrabold cursor-pointer"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white text-[9px] font-extrabold"
        >
          Chat
        </a>
      </span>
    );
  }

  if (variant === 'compact') {
    return (
      <div
        className={`rounded-xl bg-emerald-50/90 border border-emerald-300 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[16px]">chat</span>
          </span>
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-800">
              Company WhatsApp ({audience === 'Help Center' ? 'Help Center' : audience === 'Support' ? '24/7 Support' : `${audience} Help`})
            </div>
            <div className="font-mono text-xs font-extrabold text-slate-950 truncate">
              {whatsappNumber}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-[11px] font-bold cursor-pointer"
          >
            {copied ? 'Copied!' : 'Copy'}
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[13px]">open_in_new</span>
            <span>WhatsApp</span>
          </a>
        </div>
      </div>
    );
  }

  const isDark = variant === 'dark';

  return (
    <div
      className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs ${
        isDark
          ? 'bg-emerald-950/60 border-emerald-400/40 text-white'
          : 'bg-gradient-to-r from-emerald-50 via-white to-teal-50 border-emerald-300 text-slate-900 shadow-2xs'
      } ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isDark ? 'bg-emerald-500 text-white' : 'bg-emerald-600 text-white'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]">chat</span>
        </div>
        <div className="min-w-0">
          <div
            className={`text-[10px] font-extrabold uppercase tracking-wider ${
              isDark ? 'text-emerald-300' : 'text-emerald-800'
            }`}
          >
            Official Company WhatsApp · {audience === 'Help Center' ? 'Help Center' : audience === 'Support' ? 'Customer & Partner Help' : `${audience} Support`}
          </div>
          <div
            className={`font-mono text-sm font-black truncate ${
              isDark ? 'text-white' : 'text-slate-950'
            }`}
          >
            {whatsappNumber}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleCopy}
          className={`min-h-[34px] px-3 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
            isDark
              ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
              : 'bg-white hover:bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          {copied ? 'Copied!' : 'Copy No.'}
        </button>
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-xs"
        >
          <span className="material-symbols-outlined text-[15px]">chat</span>
          <span>Open WhatsApp</span>
        </a>
      </div>
    </div>
  );
}
