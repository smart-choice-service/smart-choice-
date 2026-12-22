import React, { useEffect, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { getOrderServiceDisplayLabel, type ServiceFinanceOrderRecord } from '../utils/serviceFinanceStore';

interface CustomerRatingModalProps {
  order: ServiceFinanceOrderRecord | null;
  isOpen: boolean;
  onDismiss: () => void;
  onSubmit: (payload: { rating: number; review: string }) => Promise<void> | void;
}

const RATING_LABELS: Record<number, { title: string; toneClass: string }> = {
  1: { title: 'Poor', toneClass: 'text-rose-600' },
  2: { title: 'Fair', toneClass: 'text-amber-600' },
  3: { title: 'Good', toneClass: 'text-amber-600' },
  4: { title: 'Very Good', toneClass: 'text-emerald-600' },
  5: { title: 'Excellent!', toneClass: 'text-emerald-600' },
};

const QUICK_TAGS = [
  'On-time delivery',
  'Polite & professional',
  'Great packaging',
  'Smooth service',
];

export const CustomerRatingModal: React.FC<CustomerRatingModalProps> = ({
  order,
  isOpen,
  onDismiss,
  onSubmit,
}) => {
  const { formatPrice } = useGlobalCurrency();
  const { t: at } = useAppTranslations();
  const [selectedStars, setSelectedStars] = useState<number>(5);
  const [hoveredStars, setHoveredStars] = useState<number>(0);
  const [reviewText, setReviewText] = useState<string>('');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && order) {
      setSelectedStars(
        typeof order.customerRating === 'number' && order.customerRating >= 1 && order.customerRating <= 5
          ? Math.round(order.customerRating)
          : 5
      );
      setHoveredStars(0);
      setReviewText(order.customerReview || '');
      setErrorText(null);
      setSubmitting(false);
    }
  }, [isOpen, order?.id, order?.customerRating, order?.customerReview]);

  if (!isOpen || !order) return null;

  const displayStars = hoveredStars > 0 ? hoveredStars : selectedStars;
  const qualityMeta = RATING_LABELS[displayStars] || RATING_LABELS[5];
  const serviceTitle = getOrderServiceDisplayLabel(order);

  const handleToggleQuickTag = (tag: string) => {
    setReviewText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tag;
      if (trimmed.toLowerCase().includes(tag.toLowerCase())) return prev;
      const combined = `${trimmed} · ${tag}`;
      return combined.slice(0, 500);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStars < 1 || selectedStars > 5) {
      setErrorText('Please choose a rating between 1 and 5 stars.');
      return;
    }
    setErrorText(null);
    setSubmitting(true);
    try {
      await onSubmit({
        rating: selectedStars,
        review: reviewText.trim().slice(0, 500),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customerRatingModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onDismiss();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-3xl bg-white border border-amber-200 shadow-2xl p-5 sm:p-6 space-y-4 my-auto text-slate-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-md">
              <span className="material-symbols-outlined text-[26px]">star</span>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-700">
                Order Delivered
              </div>
              <h3
                id="customerRatingModalTitle"
                className="text-lg font-black text-slate-900 leading-tight"
              >
                {at.rateTitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onDismiss}
            aria-label="Dismiss rating modal"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Delivered Order Card */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-black text-orange-600">#{order.id}</span>
            <span className="font-black text-slate-900 tabular-nums">
              {formatPrice(order.amount)}
            </span>
          </div>
          <div className="font-bold text-slate-800 truncate">
            {serviceTitle} · Partner: {order.partnerName || 'Service Partner'}
          </div>
          {order.assignedRiderName && (
            <div className="text-[11px] font-extrabold text-emerald-700 truncate">
              🛵 Delivery Rider: {order.assignedRiderName}
            </div>
          )}
          <div className="text-slate-600 line-clamp-2">{order.summary}</div>
        </div>

        {/* Interactive 5-Star Selector */}
        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 text-center space-y-2.5">
          <div className="text-xs font-bold text-slate-600">
            How was {order.assignedRiderName ? `${order.assignedRiderName}'s delivery` : `${order.partnerName || 'your partner'}'s delivery & service`}?
          </div>
          <div
            className="flex items-center justify-center gap-2"
            onMouseLeave={() => setHoveredStars(0)}
          >
            {[1, 2, 3, 4, 5].map((starValue) => {
              const active = starValue <= displayStars;
              return (
                <button
                  key={starValue}
                  type="button"
                  aria-label={`Rate ${starValue} star${starValue > 1 ? 's' : ''}`}
                  aria-pressed={selectedStars === starValue}
                  onMouseEnter={() => setHoveredStars(starValue)}
                  onClick={() => setSelectedStars(starValue)}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center transition-transform cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-400 ${
                    active
                      ? 'bg-amber-400/20 text-amber-500 scale-105'
                      : 'bg-white border border-slate-200 text-slate-300 hover:text-amber-300'
                  }`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="w-7 h-7 fill-current"
                    aria-hidden="true"
                  >
                    <path d="M12 2.2l2.92 6.06 6.68.93-4.86 4.68 1.18 6.64L12 17.3l-5.92 3.21 1.18-6.64L2.4 9.19l6.68-.93L12 2.2z" />
                  </svg>
                </button>
              );
            })}
          </div>
          <div className={`text-sm font-black ${qualityMeta.toneClass}`}>
            {displayStars} / 5 — {qualityMeta.title}
          </div>
        </div>

        {/* Quick Feedback Chips */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_TAGS.map((tag) => {
            const picked = reviewText.toLowerCase().includes(tag.toLowerCase());
            return (
              <button
                key={tag}
                type="button"
                onClick={() => handleToggleQuickTag(tag)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  picked
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                + {tag}
              </button>
            );
          })}
        </div>

        {/* Review Textarea */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700">
            <label htmlFor="customerReviewInput">Write a review (optional)</label>
            <span className="text-[10px] text-slate-400 tabular-nums">
              {reviewText.length}/500
            </span>
          </div>
          <textarea
            id="customerReviewInput"
            rows={3}
            maxLength={500}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            placeholder="Share how the partner handled your delivery or service..."
            className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-amber-500 focus:outline-none resize-none"
          />
        </div>

        {errorText && (
          <div className="rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">
            {errorText}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onDismiss}
            className="sm:w-1/3 min-h-[46px] rounded-2xl border border-slate-300 text-xs font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-60"
          >
            {at.skipBtn}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="sm:w-2/3 min-h-[46px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-black flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
          >
            <span className="material-symbols-outlined text-[18px] text-amber-400">
              verified
            </span>
            <span>{submitting ? at.loading : at.submitRatingBtn}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
