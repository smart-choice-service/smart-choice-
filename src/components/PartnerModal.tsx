import { useEffect, useState } from 'react';

interface PartnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRegisterSuccess: (businessOwner: string, category: string) => void;
}

export function PartnerModal({ isOpen, onClose, onRegisterSuccess }: PartnerModalProps) {
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('eats');
  const [cnic, setCnic] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !mobile.trim() || !city.trim() || !cnic.trim()) {
      setStatusMessage({ text: 'Please fill in all partner onboarding fields.', type: 'error' });
      return;
    }
    setStatusMessage({ text: 'Application submitted! Partner verification active.', type: 'success' });
    setTimeout(() => {
      onRegisterSuccess(fullName.trim(), category);
      setFullName('');
      setMobile('');
      setCity('');
      setCnic('');
      setStatusMessage(null);
      onClose();
    }, 650);
  };

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="partnerModalTitle"
    >
      <div className="bg-surface-container-high border border-outline-variant/50 rounded-2xl w-full max-w-sm p-5 shadow-2xl relative text-on-surface my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-surface-container-highest">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-secondary/20 border border-secondary/40 flex items-center justify-center text-secondary">
              <span className="material-symbols-outlined text-[18px]">handshake</span>
            </div>
            <div>
              <h3 id="partnerModalTitle" className="text-[16px] font-bold text-white tracking-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                Partner Onboarding
              </h3>
              <p className="text-[11px] text-tertiary">Grow your business with Smart Choice</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Partner Modal"
            className="w-10 h-10 rounded-full hover:bg-surface-container-highest flex items-center justify-center text-tertiary hover:text-white transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <form className="mt-3 space-y-2.5 text-left" onSubmit={handleSubmit}>
          <div className="space-y-0.5">
            <label htmlFor="partnerName" className="block text-[11px] font-medium text-tertiary">
              Full Name / Business Owner
            </label>
            <input
              id="partnerName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="John Doe"
              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-3 py-2 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-secondary"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-0.5">
              <label htmlFor="partnerMobile" className="block text-[11px] font-medium text-tertiary">
                Mobile Number
              </label>
              <input
                id="partnerMobile"
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+92 300 0000000"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-2.5 py-2 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-secondary"
              />
            </div>
            <div className="space-y-0.5">
              <label htmlFor="partnerCity" className="block text-[11px] font-medium text-tertiary">
                City
              </label>
              <input
                id="partnerCity"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Karachi / Lahore"
                className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-2.5 py-2 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-secondary"
              />
            </div>
          </div>

          <div className="space-y-0.5">
            <label htmlFor="partnerCategory" className="block text-[11px] font-medium text-tertiary">
              Service Category
            </label>
            <select
              id="partnerCategory"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none focus:border-secondary"
            >
              <option value="eats">EATS (Food &amp; Dining)</option>
              <option value="mart">MART (Groceries &amp; Store)</option>
              <option value="drive">SMART DRIVE (Rides &amp; Cargo)</option>
              <option value="homeservices">HOME SERVICES (Repairs/Clean)</option>
              <option value="spa">SPA CENTER + HOME (Wellness)</option>
            </select>
          </div>

          <div className="space-y-0.5">
            <label htmlFor="partnerCnic" className="block text-[11px] font-medium text-tertiary">
              CNIC / National Identity No.
            </label>
            <input
              id="partnerCnic"
              type="text"
              value={cnic}
              onChange={(e) => setCnic(e.target.value)}
              placeholder="42101-XXXXXXX-X"
              className="w-full bg-surface-container-lowest border border-surface-container-highest rounded-xl px-3 py-2 text-xs text-white placeholder-tertiary/50 focus:outline-none focus:border-secondary"
            />
          </div>

          {statusMessage && (
            <div
              className={`text-xs py-2 px-3 rounded-lg text-center font-medium ${
                statusMessage.type === 'error'
                  ? 'bg-red-900/40 text-red-200'
                  : 'bg-emerald-900/40 text-emerald-200'
              }`}
            >
              {statusMessage.text}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              className="w-full h-11 bg-secondary hover:bg-secondary-fixed text-black text-xs font-bold rounded-xl shadow-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              style={{ fontFamily: 'Space Grotesk, sans-serif' }}
            >
              <span>Register as Partner</span>
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
