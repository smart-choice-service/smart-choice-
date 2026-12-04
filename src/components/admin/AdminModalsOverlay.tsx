import { useMemo, useState } from 'react';
import { CountryItem, DEFAULT_COUNTRY } from '../../data/countriesData';
import {
  type AdminStaffAccount,
  formatAdminRoleLabel,
  getAdminPortalHeaders,
  saveActiveAdminStaffSession,
  upsertAdminStaffInStore,
} from '../../utils/adminPanelStore';
import { resolveSosAlert, type DeliverySosAlert } from '../../utils/deliveryBoyStore';
import { CountrySelector } from '../CountrySelector';
import { detectCountryAndLocalDigits, type AdminPanelTab } from './adminModalNav';

export function AdminEmergencySosPopup({
  alert,
  adminName,
  onClose,
  onOpenEmergencyTab,
  onNotify,
}: {
  alert: DeliverySosAlert;
  adminName: string;
  onClose: () => void;
  onOpenEmergencyTab: (tab: AdminPanelTab) => void;
  onNotify: (msg: string) => void;
}) {
  if (alert.status !== 'Pending') return null;

  return (
    <div className="fixed inset-0 z-[140] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border-4 border-rose-600 shadow-2xl overflow-hidden">
        <div className="px-4 py-3 bg-rose-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm sm:text-base font-black uppercase">
            <span className="material-symbols-outlined text-[22px]">emergency</span>
            <span>Rider in Emergency!</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/90 hover:text-white cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <div className="p-4 space-y-3 text-xs">
          <div className="rounded-xl bg-rose-50 border border-rose-300 p-3 space-y-1">
            <div className="text-sm font-black text-rose-950">
              {alert.riderName} · {alert.reason}
            </div>
            <div className="font-bold text-slate-700">
              ID: {alert.riderIdNumber} · Mobile: {alert.riderMobile || 'N/A'}
            </div>
            <div className="text-rose-800 font-semibold">Location: {alert.address}</div>
            {alert.note && <div className="text-slate-800 font-bold">Note: {alert.note}</div>}
          </div>

          <div className="flex flex-wrap gap-2">
            {alert.riderMobile && (
              <a
                href={`tel:${alert.riderMobile.replace(/[^+\d]/g, '')}`}
                className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white font-black inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[16px]">call</span>
                <span>Call Rider</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                onOpenEmergencyTab('delivery-emergency');
                onClose();
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer"
            >
              Open Live Map &amp; Emergency Tab
            </button>
            <button
              type="button"
              onClick={() => {
                resolveSosAlert(alert.id, adminName);
                onClose();
                onNotify(`SOS Alert #${alert.id} marked Resolved.`);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
            >
              Resolved
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminOwnMobileModal({
  activeStaff,
  onClose,
  onNotify,
}: {
  activeStaff: AdminStaffAccount;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const initial = detectCountryAndLocalDigits(activeStaff.mobileNumber);
  const [ownMobileCountry, setOwnMobileCountry] = useState<CountryItem>(
    initial.country || DEFAULT_COUNTRY
  );
  const [ownMobileInput, setOwnMobileInput] = useState(initial.local);
  const [ownMobileError, setOwnMobileError] = useState('');
  const [ownMobileSaving, setOwnMobileSaving] = useState(false);

  const formattedOwnMobilePreview = useMemo(() => {
    const trimmed = ownMobileInput.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('+')) {
      const plusDigits = trimmed.replace(/\D/g, '');
      return plusDigits ? `+${plusDigits}` : '';
    }
    if (trimmed.startsWith('00')) {
      const intlDigits = trimmed.replace(/\D/g, '').slice(2);
      return intlDigits ? `+${intlDigits}` : '';
    }
    const localDigits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
    if (!localDigits) return '';
    return `${ownMobileCountry.dialCode}${localDigits}`;
  }, [ownMobileCountry.dialCode, ownMobileInput]);

  const handleSaveOwnMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownMobileSaving) return;
    setOwnMobileError('');

    const coreDigits = formattedOwnMobilePreview.replace(/\D/g, '');
    if (!formattedOwnMobilePreview || coreDigits.length < 7) {
      setOwnMobileError('Please enter a valid mobile number (at least 7 digits).');
      return;
    }

    setOwnMobileSaving(true);
    try {
      const resp = await fetch('/api/admin-portal/me/mobile', {
        method: 'PATCH',
        credentials: 'include',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({ mobileNumber: formattedOwnMobilePreview }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.staff) {
        setOwnMobileError(data?.error || 'Could not update your mobile number.');
        return;
      }

      const updatedStaff = data.staff as AdminStaffAccount;
      upsertAdminStaffInStore(updatedStaff);
      saveActiveAdminStaffSession(updatedStaff);
      onClose();
      onNotify(`Admin mobile number updated to ${updatedStaff.mobileNumber}!`);
    } catch {
      setOwnMobileError('Network error updating mobile number. Please try again.');
    } finally {
      setOwnMobileSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !ownMobileSaving) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-900">
        <div className="px-5 py-4 bg-gradient-to-r from-orange-500 to-amber-500 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[20px]">phone_iphone</span>
            <div className="min-w-0">
              <h4 className="text-sm sm:text-base font-extrabold leading-tight">
                Change Admin Mobile Number
              </h4>
              <p className="text-[11px] text-orange-50 truncate">
                {activeStaff.name} · {formatAdminRoleLabel(activeStaff.role, activeStaff.designation)}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={ownMobileSaving}
            onClick={onClose}
            aria-label="Close Change Mobile modal"
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSaveOwnMobile} className="p-5 space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-semibold">Admin Account:</span>
              <span className="font-bold text-slate-900 truncate">{activeStaff.email}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-semibold">Current Mobile:</span>
              <span className="font-mono font-bold text-emerald-700">
                {activeStaff.mobileNumber || 'Not set'}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adminOwnNewMobileInput" className="block text-xs font-bold text-slate-800">
              New Mobile Number *
            </label>
            <div className="flex items-center gap-2">
              <CountrySelector
                selectedCountry={ownMobileCountry}
                onSelect={setOwnMobileCountry}
                compact
                showDialCode
                compactTone="light"
                theme="light"
              />
              <input
                id="adminOwnNewMobileInput"
                type="tel"
                autoFocus
                autoComplete="tel"
                value={ownMobileInput}
                onChange={(e) => {
                  setOwnMobileInput(e.target.value);
                  if (ownMobileError) setOwnMobileError('');
                }}
                placeholder="588070355 or +971588070355"
                className="flex-1 min-w-0 bg-white border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-900"
              />
            </div>
            {formattedOwnMobilePreview && (
              <p className="text-[11px] font-semibold text-slate-600">
                Will save as:{' '}
                <span className="font-mono font-bold text-slate-900">{formattedOwnMobilePreview}</span>{' '}
                (used for Mobile OTP Login &amp; PIN Reset)
              </p>
            )}
          </div>

          {ownMobileError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
              {ownMobileError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={ownMobileSaving}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={ownMobileSaving}
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer shadow-sm"
            >
              {ownMobileSaving ? 'Saving...' : 'Save Mobile Number'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
