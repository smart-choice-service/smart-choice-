import React from 'react';

export interface SubAppMenuButtonProps {
  currentServiceId?: string;
  onGoHome: () => void;
  variant?: 'dark' | 'light' | 'brand';
  label?: string;
  className?: string;
}

export const SubAppMenuButton: React.FC<SubAppMenuButtonProps> = ({
  onGoHome,
  variant = 'dark',
  label = 'Menu',
  className = '',
}) => {
  const handleClick = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sc-go-customer-home'));
      return;
    }
    onGoHome();
  };

  const buttonTheme =
    variant === 'light'
      ? 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900'
      : variant === 'brand'
        ? 'bg-[#00A651] hover:bg-[#008f45] text-white border border-transparent'
        : 'bg-[#050d25] hover:bg-slate-800 text-white border border-transparent';

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Go to Customer Home"
      className={`h-9 px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap ${buttonTheme} ${className}`}
    >
      <span className="material-symbols-outlined text-[18px] leading-none" aria-hidden="true">
        menu
      </span>
      <span>{label}</span>
    </button>
  );
};
