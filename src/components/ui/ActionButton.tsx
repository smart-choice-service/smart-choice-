import React, { useEffect, useRef, useState } from 'react';
import { safeVibrate } from '../../utils/safeVibrate';
import { translateDynamicMessage, useAppTranslations } from '../../utils/appTranslations';

export type ActionButtonVariant =
  | 'approve'
  | 'reject'
  | 'block'
  | 'suspend'
  | 'delete'
  | 'save'
  | 'edit'
  | 'upload'
  | 'add'
  | 'view'
  | 'back'
  | 'signout'
  | 'search'
  | 'payout'
  | 'chat';

interface VariantStyle {
  classes: string;
  emoji: string;
}

const VARIANT_STYLES: Record<ActionButtonVariant, VariantStyle> = {
  approve: {
    classes: 'bg-[#22C55E] hover:bg-[#16A34A] border-[#16A34A] text-white shadow-sm',
    emoji: '✅',
  },
  reject: {
    classes: 'bg-[#DC2626] hover:bg-[#B91C1C] border-[#B91C1C] text-white shadow-sm',
    emoji: '❌',
  },
  block: {
    classes: 'bg-[#111827] hover:bg-black border-black text-white shadow-sm',
    emoji: '🚫',
  },
  suspend: {
    classes: 'bg-[#F97316] hover:bg-[#EA580C] border-[#EA580C] text-white shadow-sm',
    emoji: '⏸️',
  },
  delete: {
    classes: 'bg-[#EF4444] hover:bg-[#DC2626] border-[#DC2626] text-white shadow-sm',
    emoji: '🗑️',
  },
  save: {
    classes: 'bg-[#2563EB] hover:bg-[#1D4ED8] border-[#1D4ED8] text-white shadow-sm',
    emoji: '💾',
  },
  edit: {
    classes: 'bg-[#F59E0B] hover:bg-[#D97706] border-[#D97706] text-black shadow-sm',
    emoji: '✏️',
  },
  upload: {
    classes: 'bg-[#7C3AED] hover:bg-[#6D28D9] border-[#6D28D9] text-white shadow-sm',
    emoji: '📤',
  },
  add: {
    classes: 'bg-[#06B6D4] hover:bg-[#0891B2] border-[#0891B2] text-white shadow-sm',
    emoji: '➕',
  },
  view: {
    classes: 'bg-[#6B7280] hover:bg-[#4B5563] border-[#4B5563] text-white shadow-sm',
    emoji: '👁️',
  },
  back: {
    classes: 'bg-[#E5E7EB] hover:bg-[#D1D5DB] border-[#D1D5DB] text-black shadow-xs',
    emoji: '⬅️',
  },
  signout: {
    classes: 'bg-[#EA580C] hover:bg-[#C2410C] border-[#C2410C] text-white shadow-sm',
    emoji: '🚪',
  },
  search: {
    classes: 'bg-[#4F46E5] hover:bg-[#4338CA] border-[#4338CA] text-white shadow-sm',
    emoji: '🔍',
  },
  payout: {
    classes: 'bg-[#D97706] hover:bg-[#B45309] border-[#B45309] text-white shadow-sm',
    emoji: '💰',
  },
  chat: {
    classes: 'bg-[#EC4899] hover:bg-[#DB2777] border-[#DB2777] text-white shadow-sm',
    emoji: '💬',
  },
};

export interface ActionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  variant: ActionButtonVariant;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void | boolean | Promise<void | boolean>;
  size?: 'xs' | 'sm' | 'md';
  hideEmoji?: boolean;
  loadingLabel?: string;
  successLabel?: string;
  flashSuccess?: boolean;
  fullWidth?: boolean;
}

export function triggerHapticTap() {
  safeVibrate(50);
}

export function ActionButton({
  variant,
  onClick,
  size = 'sm',
  hideEmoji = false,
  loadingLabel = 'Loading... Please Wait...',
  successLabel,
  flashSuccess = true,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ActionButtonProps) {
  const [busy, setBusy] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const style = VARIANT_STYLES[variant];
  const sizeClass =
    size === 'xs'
      ? 'px-2.5 py-1.5 text-[11px] min-h-[30px]'
      : size === 'md'
        ? 'px-4 py-2.5 text-xs sm:text-sm min-h-[40px]'
        : 'px-3.5 py-2 text-xs min-h-[34px]';

  const handlePress = async (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || busy) return;
    triggerHapticTap();
    if (!onClick) return;
    setBusy(true);
    try {
      const result = await Promise.resolve(onClick(e));
      if (result !== false && flashSuccess) {
        setShowSuccess(true);
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          setShowSuccess(false);
        }, 1000);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type={type}
      disabled={disabled || busy}
      onClick={type === 'submit' && !onClick ? () => triggerHapticTap() : handlePress}
      className={`sc-action-btn inline-flex items-center justify-center gap-1.5 rounded-xl border font-bold whitespace-nowrap select-none disabled:opacity-50 disabled:cursor-not-allowed ${sizeClass} ${
        fullWidth ? 'w-full' : ''
      } ${showSuccess ? 'sc-action-btn-success' : style.classes} ${className}`}
      {...rest}
    >
      {busy ? (
        <>
          <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
          <span>{loadingLabel}</span>
        </>
      ) : showSuccess ? (
        <>
          <span aria-hidden="true">✅</span>
          <span>{successLabel || children}</span>
        </>
      ) : (
        <>
          {!hideEmoji && style.emoji && <span aria-hidden="true">{style.emoji}</span>}
          <span>{children}</span>
        </>
      )}
    </button>
  );
}

export function ActionLabelButton({
  variant = 'upload',
  size = 'sm',
  hideEmoji = false,
  className = '',
  children,
}: {
  variant?: ActionButtonVariant;
  size?: 'xs' | 'sm' | 'md';
  hideEmoji?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const style = VARIANT_STYLES[variant];
  const sizeClass =
    size === 'xs'
      ? 'px-2.5 py-1.5 text-[11px] min-h-[30px]'
      : size === 'md'
        ? 'px-4 py-2.5 text-xs sm:text-sm min-h-[40px]'
        : 'px-3.5 py-2 text-xs min-h-[34px]';

  return (
    <label
      onClick={() => triggerHapticTap()}
      className={`sc-action-btn inline-flex items-center justify-center gap-1.5 rounded-xl border font-bold whitespace-nowrap select-none ${sizeClass} ${style.classes} ${className}`}
    >
      {!hideEmoji && style.emoji && <span aria-hidden="true">{style.emoji}</span>}
      {children}
    </label>
  );
}

export function ConfirmActionModal({
  isOpen,
  title,
  message,
  confirmVariant = 'delete',
  confirmLabel,
  cancelLabel,
  onCancel,
  onConfirm,
}: {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmVariant?: ActionButtonVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t: at, language } = useAppTranslations();
  if (!isOpen) return null;
  const resolvedTitle = title ? translateDynamicMessage(title, language) : at.deleteItemConfirmTitle;
  const resolvedMessage = translateDynamicMessage(message, language);
  const resolvedConfirm = confirmLabel ? translateDynamicMessage(confirmLabel, language) : at.confirm;
  const resolvedCancel = cancelLabel ? translateDynamicMessage(cancelLabel, language) : at.cancel;
  return (
    <div
      className="fixed inset-0 z-[140] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white border-2 border-slate-200 p-5 shadow-2xl space-y-4 text-slate-900">
        <div className="space-y-1">
          <h4 className="text-base font-extrabold text-slate-950">{resolvedTitle}</h4>
          <p className="text-xs font-medium text-slate-600 leading-relaxed">{resolvedMessage}</p>
        </div>
        <div className="flex items-center justify-end gap-2">
          <ActionButton variant="back" size="sm" onClick={onCancel} flashSuccess={false}>
            {resolvedCancel}
          </ActionButton>
          <ActionButton variant={confirmVariant} size="sm" onClick={onConfirm}>
            {resolvedConfirm}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
