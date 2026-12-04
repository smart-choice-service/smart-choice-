import { useEffect, useState } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import { useAppTranslations } from '../utils/appTranslations';
import { useAdminPlatformData } from '../utils/adminServicesStore';

interface OffersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function OffersModal({ isOpen, onClose }: OffersModalProps) {
  const { selectedCountry, selectedCurrency, formatPrice } = useGlobalCurrency();
  const { t: at } = useAppTranslations();
  const { offers } = useAdminPlatformData();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard API may be restricted in some previews; still reflect copied state cleanly
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const visibleOffers = offers.filter((offer) => {
    if (!offer.countryCode || offer.countryCode.toUpperCase() === 'ALL') return true;
    return offer.countryCode.toUpperCase() === selectedCountry.code.toUpperCase();
  });

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="offersModalTitle"
    >
      <div className="bg-surface-container-high border border-outline-variant/50 rounded-2xl w-full max-w-md p-5 shadow-2xl relative text-on-surface my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-surface-container-highest">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary-container/20 border border-primary-container/40 flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-[20px]">redeem</span>
            </div>
            <div>
              <h3 id="offersModalTitle" className="text-[16px] font-bold text-white tracking-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                {at.offersTitle}
              </h3>
              <p className="text-[11px] text-secondary font-medium">
                {selectedCountry.flag} {selectedCountry.name} Offers · {selectedCurrency}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offers modal"
            className="w-10 h-10 rounded-full hover:bg-surface-container-highest flex items-center justify-center text-tertiary hover:text-white transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="mt-4 space-y-3 max-h-[65vh] overflow-y-auto no-scrollbar pr-0.5">
          {visibleOffers.length === 0 ? (
            <div className="rounded-xl bg-surface-container-lowest border border-surface-container-highest p-4 text-center text-xs text-tertiary">
              No active promo offers for {selectedCountry.flag} {selectedCountry.name} yet.
            </div>
          ) : (
            visibleOffers.map((offer) => {
              const isCopied = copiedCode === offer.code;
              const formattedMin = offer.minOrderPkr
                ? formatPrice(offer.minOrderPkr)
                : null;
              const descText =
                offer.id === 'offer-1' && formattedMin
                  ? `${offer.description} ${formattedMin}.`
                  : offer.description;
              const validText =
                offer.id === 'offer-3' && formattedMin
                  ? `${offer.validUntil} ${formattedMin}`
                  : offer.validUntil;

              return (
                <div
                  key={offer.id}
                  className="rounded-xl bg-surface-container-lowest border border-surface-container-highest p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-primary font-semibold tracking-wide">
                        {offer.category} · {offer.discount}
                        {offer.countryCode ? ` · ${offer.countryCode} Only` : ''}
                      </div>
                      <h4 className="text-sm font-bold text-white mt-0.5">{offer.title}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(offer.code)}
                      className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-secondary/40 hover:border-secondary text-secondary text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer"
                    >
                      {isCopied ? at.copiedBadge : offer.code}
                    </button>
                  </div>
                  <p className="text-xs text-tertiary leading-relaxed">{descText}</p>
                  <div className="text-[11px] text-tertiary/75">{validText}</div>
                </div>
              );
            })
          )}
        </div>

        <div className="pt-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 bg-primary-container hover:bg-primary-container/90 text-white text-sm font-semibold rounded-xl transition-all cursor-pointer"
            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
          >
            {at.close}
          </button>
        </div>
      </div>
    </div>
  );
}
