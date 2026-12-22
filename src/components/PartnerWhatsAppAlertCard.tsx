import React, { useEffect, useMemo, useState } from 'react';
import { DEFAULT_COUNTRY, findCountryByCode } from '../data/countriesData';
import { auth, subscribeFirebaseAuthState } from '../firebase';
import {
  fetchPartnerWhatsAppFromFirestore,
  syncPartnerAccountToServer,
  upsertPartnerDirectoryToFirestore,
} from '../utils/realtimeOrderSync';

export interface PartnerWhatsAppAlertCardProps {
  partnerId: string;
  serviceId: string;
  partnerName: string;
  partnerMobile?: string;
  countryCode: string;
  city?: string;
  area?: string;
  specialty?: string;
  vehicleType?: string;
  isOnline: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected' | 'suspended';
  variant?: 'light' | 'dark';
  onSaved?: (whatsappNumber: string) => void;
}

function normalizePartnerWhatsAppInput(raw: string, countryCode: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) return trimmed;
  if (trimmed.startsWith('+')) {
    return `+${digits}`.slice(0, 32);
  }
  if (trimmed.startsWith('00') && digits.length > 2) {
    return `+${digits.slice(2)}`.slice(0, 32);
  }
  const country = findCountryByCode(countryCode) ?? DEFAULT_COUNTRY;
  const dialDigits = country.dialCode.replace(/\D/g, '');
  if (dialDigits && digits.startsWith(dialDigits) && digits.length >= dialDigits.length + 6) {
    return `+${digits}`.slice(0, 32);
  }
  const localDigits = digits.replace(/^0+/, '');
  return `+${dialDigits}${localDigits}`.slice(0, 32);
}

export const PartnerWhatsAppAlertCard: React.FC<PartnerWhatsAppAlertCardProps> = ({
  partnerId,
  serviceId,
  partnerName,
  partnerMobile,
  countryCode,
  city,
  area,
  specialty,
  vehicleType,
  isOnline,
  approvalStatus = 'approved',
  variant = 'light',
  onSaved,
}) => {
  const isDark = variant === 'dark';
  const country = useMemo(
    () => findCountryByCode(countryCode) ?? DEFAULT_COUNTRY,
    [countryCode]
  );

  const [firebaseUid, setFirebaseUid] = useState<string>(() => auth.currentUser?.uid || '');
  const [value, setValue] = useState<string>('');
  const [persistedValue, setPersistedValue] = useState<string>('');
  const [loadingRemote, setLoadingRemote] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    tone: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const syncAuthUid = (uid: string) => {
      setFirebaseUid((prev) => {
        if (prev !== uid) {
          setValue('');
          setPersistedValue('');
          setStatusMsg(null);
        }
        return uid;
      });
    };
    syncAuthUid(auth.currentUser?.uid || '');
    return subscribeFirebaseAuthState((user) => {
      syncAuthUid(user?.uid || '');
    });
  }, []);

  useEffect(() => {
    setValue('');
    setPersistedValue('');
    setStatusMsg(null);

    if (!firebaseUid) {
      setLoadingRemote(false);
      return;
    }

    let active = true;
    setLoadingRemote(true);
    void fetchPartnerWhatsAppFromFirestore(firebaseUid)
      .then((remoteWa) => {
        if (!active || (auth.currentUser?.uid || '') !== firebaseUid) return;
        const cleanRemote = (remoteWa || '').trim();
        setPersistedValue(cleanRemote);
        setValue(cleanRemote);
      })
      .finally(() => {
        if (active) setLoadingRemote(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUid, partnerId]);

  const cleanMobileCandidate = useMemo(() => {
    const m = (partnerMobile || '').trim();
    return m.replace(/\D/g, '').length >= 7 ? m : '';
  }, [partnerMobile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const currentUid = auth.currentUser?.uid || '';
    if (!currentUid) {
      setStatusMsg({
        tone: 'error',
        text: 'Please sign in with your Firebase account to save your WhatsApp number.',
      });
      return;
    }

    const digits = value.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      setStatusMsg({
        tone: 'error',
        text: `Enter a valid WhatsApp number with country code (e.g. ${country.dialCode} 50 123 4567).`,
      });
      return;
    }

    const normalizedWa = normalizePartnerWhatsAppInput(value, countryCode);
    setSaving(true);
    try {
      const firestoreOk = await upsertPartnerDirectoryToFirestore({
        partnerId: currentUid,
        serviceId,
        name: partnerName,
        countryCode: country.code,
        city,
        area,
        specialty,
        vehicleType,
        whatsappNumber: normalizedWa,
        allowWhatsappWrite: true,
        isOnline,
        approvalStatus,
      });

      if (!firestoreOk) {
        setStatusMsg({
          tone: 'error',
          text: 'Could not save WhatsApp number to Firestore. Please try again.',
        });
        return;
      }

      void syncPartnerAccountToServer({
        id: currentUid,
        serviceId,
        name: partnerName,
        mobile: partnerMobile,
        whatsappNumber: normalizedWa,
        countryCode: country.code,
        city,
        vehicleType,
        isOnline,
        approvalStatus: approvalStatus === 'pending' ? 'pending' : 'approved',
      });

      setValue(normalizedWa);
      setPersistedValue(normalizedWa);
      onSaved?.(normalizedWa);
      setStatusMsg({
        tone: 'success',
        text: `Saved ${normalizedWa} to your account ✓ New orders will auto-alert this WhatsApp.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const isDirty = value.trim() !== persistedValue.trim();

  return (
    <form
      onSubmit={(e) => {
        void handleSave(e);
      }}
      className={`rounded-2xl border p-3.5 shadow-xs space-y-2.5 ${
        isDark
          ? 'bg-emerald-950/35 border-emerald-700/60 text-white'
          : 'bg-white border-emerald-200 text-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px]">chat</span>
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold truncate">
              WhatsApp Number (Auto Order Alerts)
            </div>
            <div className={`text-[11px] truncate ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>
              New orders automatically notify this WhatsApp number
            </div>
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
            loadingRemote
              ? isDark
                ? 'bg-slate-800 text-slate-300'
                : 'bg-slate-100 text-slate-600'
              : persistedValue
                ? isDark
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-emerald-100 text-emerald-800'
                : isDark
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-amber-100 text-amber-900'
          }`}
        >
          {loadingRemote ? 'Loading...' : persistedValue ? 'Saved ✓' : 'Add WhatsApp'}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div
          className={`flex-1 flex items-center gap-2 rounded-xl border px-3 h-10 ${
            isDark
              ? 'bg-slate-900/90 border-slate-700 focus-within:border-emerald-400'
              : 'bg-slate-50 border-slate-300 focus-within:border-emerald-600 focus-within:bg-white'
          }`}
        >
          <span className="text-sm shrink-0" aria-hidden="true">
            {country.flag}
          </span>
          <input
            type="tel"
            inputMode="tel"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (statusMsg) setStatusMsg(null);
            }}
            placeholder={
              loadingRemote
                ? 'Loading your WhatsApp number...'
                : `WhatsApp number e.g. ${country.dialCode} 50 123 4567`
            }
            aria-label="Partner WhatsApp Number"
            maxLength={32}
            className={`flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-bold outline-none ${
              isDark ? 'text-white placeholder:text-slate-400' : 'text-slate-900 placeholder:text-slate-400'
            }`}
          />
          {cleanMobileCandidate && cleanMobileCandidate !== value.trim() && (
            <button
              type="button"
              onClick={() => {
                setValue(cleanMobileCandidate);
                setStatusMsg(null);
              }}
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold shrink-0 cursor-pointer ${
                isDark
                  ? 'bg-slate-800 hover:bg-slate-700 text-emerald-300'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}
            >
              Use Mobile
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={saving || loadingRemote}
          className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
        >
          <span className="material-symbols-outlined text-[16px]">
            {saving ? 'sync' : isDirty || !persistedValue ? 'save' : 'check_circle'}
          </span>
          <span>{saving ? 'Saving...' : isDirty || !persistedValue ? 'Save WhatsApp' : 'Saved'}</span>
        </button>
      </div>

      {statusMsg && (
        <div
          className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg ${
            statusMsg.tone === 'success'
              ? isDark
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-emerald-50 text-emerald-800'
              : statusMsg.tone === 'warning'
                ? isDark
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-amber-50 text-amber-900'
                : isDark
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-rose-50 text-rose-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}
    </form>
  );
};
