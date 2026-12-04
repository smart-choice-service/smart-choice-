import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useGlobalCurrency } from '../context/CurrencyContext';
import {
  AuthSession,
  CustomerAccount,
  UploadedMediaAsset,
  getCustomerAccounts,
  resizeProfilePhotoFile,
  updateActiveCustomerPhoto,
  updateActiveCustomerProfileDocs,
} from '../utils/authStorage';
import {
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
  validateCustomerOrPartnerPhotoFile,
} from '../utils/fastImageCompress';
import {
  syncUserDocumentsMapToFirestore,
  uploadPartnerDocumentPhotoToFirebase,
} from '../utils/partnerDocumentsFirebase';
import {
  getSuperAppCustomerWithdraws,
  reconcileSuperAppCustomerWallet,
  SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT,
  SUPERAPP_WALLET_UPDATED_EVENT,
  type SuperAppCustomerWithdrawRecord,
  type SuperAppWalletTx,
} from '../utils/customerWalletLedger';
import { type AppServiceId, type PaymentMethodOption } from '../utils/serviceFinanceStore';
import { useBalanceVisibilityControl } from '../utils/adminPanelStore';
import { CompanyPaymentBanner } from './CompanyPaymentBanner';
import { CustomerBonusReferralCard } from './CustomerBonusReferralCard';

interface ServiceWalletProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  serviceId: AppServiceId | string;
  serviceTitle: string;
  session: AuthSession;
  defaultAmount?: number;
  defaultPaymentMethod?: PaymentMethodOption | string;
  onNotify?: (message: string) => void;
}

export function ServiceWalletProfileModal({
  isOpen,
  onClose,
  serviceId,
  serviceTitle,
  session,
  defaultAmount,
  defaultPaymentMethod,
  onNotify,
}: ServiceWalletProfileModalProps) {
  const { selectedCountry, selectedFlag, selectedCurrency, formatPrice } = useGlobalCurrency();
  const balanceVisibility = useBalanceVisibilityControl();
  const [walletBalance, setWalletBalance] = useState<number>(() => {
    return reconcileSuperAppCustomerWallet().balance;
  });
  const [walletTxs, setWalletTxs] = useState<SuperAppWalletTx[]>(() => {
    return reconcileSuperAppCustomerWallet().txs;
  });
  const [withdraws, setWithdraws] = useState<SuperAppCustomerWithdrawRecord[]>(() =>
    getSuperAppCustomerWithdraws()
  );
  const [photoPreview, setPhotoPreview] = useState<string>(
    () => session.customer?.photoUrl || ''
  );
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [customerAcc, setCustomerAcc] = useState<CustomerAccount | null>(() => {
    const cid = session.customer?.id;
    if (!cid) return null;
    return getCustomerAccounts().find((a) => a.id === cid) ?? null;
  });
  const [showIdPhotosPanel, setShowIdPhotosPanel] = useState(false);
  const [editCity, setEditCity] = useState('');
  const [editIdNumber, setEditIdNumber] = useState('');
  const [editIdExpiry, setEditIdExpiry] = useState('');
  const [docProfilePhoto, setDocProfilePhoto] = useState<UploadedMediaAsset | undefined>(undefined);
  const [docIdFront, setDocIdFront] = useState<UploadedMediaAsset | undefined>(undefined);
  const [docIdBack, setDocIdBack] = useState<UploadedMediaAsset | undefined>(undefined);
  const [docPassport, setDocPassport] = useState<UploadedMediaAsset | undefined>(undefined);
  const [docLicenseOrVisa, setDocLicenseOrVisa] = useState<UploadedMediaAsset | undefined>(undefined);
  const [docSelfie, setDocSelfie] = useState<UploadedMediaAsset | undefined>(undefined);
  const [savingIdDocs, setSavingIdDocs] = useState(false);
  const [idDocsFeedback, setIdDocsFeedback] = useState<string | null>(null);

  useEffect(() => {
    setPhotoPreview(session.customer?.photoUrl || '');
  }, [session.customer?.photoUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const syncCustomerAcc = () => {
      const cid = session.customer?.id;
      const found = cid ? getCustomerAccounts().find((a) => a.id === cid) ?? null : null;
      setCustomerAcc(found);
      setEditCity(found?.city || session.customer?.city || '');
      setEditIdNumber(found?.idNumber || session.customer?.idNumber || '');
      setEditIdExpiry(found?.idExpiryDate || '');
      setDocProfilePhoto(
        found?.profilePhoto ||
          (found?.documents?.profile_photo
            ? { url: found.documents.profile_photo, filePath: 'profile_photo.jpg' }
            : undefined)
      );
      setDocIdFront(
        found?.idFrontPhoto ||
          (found?.documents?.emirates_id_front
            ? { url: found.documents.emirates_id_front, filePath: 'emirates_id_front.jpg' }
            : undefined)
      );
      setDocIdBack(
        found?.idBackPhoto ||
          (found?.documents?.emirates_id_back
            ? { url: found.documents.emirates_id_back, filePath: 'emirates_id_back.jpg' }
            : undefined)
      );
      setDocPassport(
        found?.passportPhoto ||
          (found?.documents?.passport_photo
            ? { url: found.documents.passport_photo, filePath: 'passport_photo.jpg' }
            : undefined)
      );
      setDocLicenseOrVisa(
        found?.drivingLicenseOrVisaPhoto ||
          (found?.documents?.driving_license_or_visa
            ? { url: found.documents.driving_license_or_visa, filePath: 'driving_license_or_visa.jpg' }
            : undefined)
      );
      setDocSelfie(
        found?.selfiePhoto ||
          (found?.documents?.live_selfie
            ? { url: found.documents.live_selfie, filePath: 'live_selfie.jpg' }
            : undefined)
      );
    };
    const sync = () => {
      const rec = reconcileSuperAppCustomerWallet();
      setWalletBalance(rec.balance);
      setWalletTxs(rec.txs);
      setWithdraws(getSuperAppCustomerWithdraws());
      syncCustomerAcc();
    };
    sync();
    window.addEventListener(SUPERAPP_WALLET_UPDATED_EVENT, sync);
    window.addEventListener(SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT, sync);
    window.addEventListener('sc-customer-account-updated', syncCustomerAcc);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SUPERAPP_WALLET_UPDATED_EVENT, sync);
      window.removeEventListener(SUPERAPP_CUSTOMER_WITHDRAWS_UPDATED_EVENT, sync);
      window.removeEventListener('sc-customer-account-updated', syncCustomerAcc);
      window.removeEventListener('storage', sync);
    };
  }, [isOpen, session.customer?.id, session.customer?.city, session.customer?.idNumber]);

  if (!isOpen) return null;

  const customerName = customerAcc?.name || session.customer?.name || 'Smart Choice Member';
  const customerMobile = customerAcc?.mobile || session.customer?.mobile || '';
  const customerEmail = customerAcc?.email || session.customer?.email || '';
  const customerCity = customerAcc?.city || session.customer?.city || '';
  const activeIdNumber = customerAcc?.idNumber || session.customer?.idNumber || '';
  const uploadedPhotoCount = [
    docProfilePhoto?.url || photoPreview,
    docIdFront?.url,
    docIdBack?.url,
    docPassport?.url,
    docLicenseOrVisa?.url,
    docSelfie?.url,
  ].filter(Boolean).length;

  const handleSelectKycPhoto = async (
    slot:
      | 'profile_photo'
      | 'emirates_id_front'
      | 'emirates_id_back'
      | 'passport_photo'
      | 'driving_license_or_visa'
      | 'live_selfie',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    setIdDocsFeedback(null);
    const check = validateCustomerOrPartnerPhotoFile(file);
    if (!check.ok) {
      setIdDocsFeedback(check.error || 'Photo must be between 50KB and 8MB.');
      return;
    }
    try {
      const compressed = await compressPartnerPhoto(file, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
        originalBytesHint: file.size,
      });
      const ownerId = session.customer?.id || `cust_${Date.now()}`;
      const uploadRes = await uploadPartnerDocumentPhotoToFirebase({
        partnerId: ownerId,
        serviceId: 'customer',
        docKey: slot,
        documentName: `${slot}.jpg`,
        label: slot,
        source: compressed.dataUrl,
        originalBytesHint: compressed.originalBytes,
      });
      const finalUrl = uploadRes.ok && uploadRes.downloadUrl ? uploadRes.downloadUrl : compressed.dataUrl;
      const asset: UploadedMediaAsset = {
        url: finalUrl,
        filePath: uploadRes.storagePath || `users/${ownerId}/customer/${slot}.jpg`,
        ...(uploadRes.ok && uploadRes.downloadUrl ? { firebaseUrl: uploadRes.downloadUrl, firebaseLinked: true } : {}),
        ...(uploadRes.storagePath ? { storagePath: uploadRes.storagePath } : {}),
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        sizeSummary: compressed.sizeMessage,
      };
      if (slot === 'profile_photo') {
        setDocProfilePhoto(asset);
        setPhotoPreview(finalUrl);
      } else if (slot === 'emirates_id_front') {
        setDocIdFront(asset);
      } else if (slot === 'emirates_id_back') {
        setDocIdBack(asset);
      } else if (slot === 'passport_photo') {
        setDocPassport(asset);
      } else if (slot === 'driving_license_or_visa') {
        setDocLicenseOrVisa(asset);
      } else if (slot === 'live_selfie') {
        setDocSelfie(asset);
      }
      setIdDocsFeedback('Photo ready — tap Save ID & Photos to sync.');
    } catch {
      setIdDocsFeedback('Could not load selected photo. Please try another image.');
    }
  };

  const handleSaveCustomerIdAndPhotos = async () => {
    setSavingIdDocs(true);
    setIdDocsFeedback(null);
    try {
      const docsMap: Record<string, string> = {};
      if (docProfilePhoto?.firebaseUrl || docProfilePhoto?.url) {
        docsMap.profile_photo = docProfilePhoto.firebaseUrl || docProfilePhoto.url;
      } else if (photoPreview) {
        docsMap.profile_photo = photoPreview;
      }
      if (docIdFront?.firebaseUrl || docIdFront?.url) {
        docsMap.emirates_id_front = docIdFront.firebaseUrl || docIdFront.url;
      }
      if (docIdBack?.firebaseUrl || docIdBack?.url) {
        docsMap.emirates_id_back = docIdBack.firebaseUrl || docIdBack.url;
      }
      if (docPassport?.firebaseUrl || docPassport?.url) {
        docsMap.passport_photo = docPassport.firebaseUrl || docPassport.url;
      }
      if (docLicenseOrVisa?.firebaseUrl || docLicenseOrVisa?.url) {
        docsMap.driving_license_or_visa = docLicenseOrVisa.firebaseUrl || docLicenseOrVisa.url;
      }
      if (docSelfie?.firebaseUrl || docSelfie?.url) {
        docsMap.live_selfie = docSelfie.firebaseUrl || docSelfie.url;
      }

      const updated = updateActiveCustomerProfileDocs({
        city: editCity,
        idNumber: editIdNumber,
        idExpiryDate: editIdExpiry,
        photoUrl: docProfilePhoto?.url || photoPreview || undefined,
        profilePhoto: docProfilePhoto,
        idFrontPhoto: docIdFront,
        idBackPhoto: docIdBack,
        passportPhoto: docPassport,
        drivingLicenseOrVisaPhoto: docLicenseOrVisa,
        selfiePhoto: docSelfie,
        documents: docsMap,
      });

      if (session.customer?.id && Object.keys(docsMap).length > 0) {
        void syncUserDocumentsMapToFirestore({
          userId: session.customer.id,
          role: 'customer',
          documents: docsMap,
        });
      }
      if (updated) {
        setCustomerAcc(updated);
      }
      setIdDocsFeedback('Customer ID Number & Photos saved and synced to Admin ✓');
      onNotify?.('Customer ID Number & Photos saved!');
    } finally {
      setSavingIdDocs(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-[#f8fafc] text-slate-900 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0a122a] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#ff7a00]/20 border border-[#ff7a00]/50 flex items-center justify-center text-[#ff7a00] shrink-0">
              <span className="material-symbols-outlined text-[18px]">account_balance_wallet</span>
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold truncate font-['Space_Grotesk',sans-serif]">
                {serviceTitle} — Wallet &amp; Profile
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {selectedFlag} {selectedCountry.name} ({selectedCurrency})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
          >
            Close ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
          {/* Customer Complete Profile, Photo Upload & ID Documents Button */}
          <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-slate-900 text-white font-extrabold text-sm flex items-center justify-center border border-slate-300 shrink-0">
                  {photoPreview ? (
                    <img src={photoPreview} alt={customerName} className="w-full h-full object-cover" />
                  ) : (
                    customerName.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-extrabold text-slate-900 truncate">{customerName}</span>
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold">
                      Approved ✓
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">
                    {customerMobile ? `${customerMobile}` : 'Active Customer Account'}
                    {customerCity ? ` · ${customerCity}` : ''}
                    {` · ${selectedCountry.name}`}
                  </div>
                  {(customerEmail || activeIdNumber) && (
                    <div className="text-[10px] text-slate-500 truncate">
                      {customerEmail ? customerEmail : ''}
                      {customerEmail && activeIdNumber ? ' · ' : ''}
                      {activeIdNumber ? `ID: ${activeIdNumber}` : ''}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.currentTarget.value = '';
                    if (!file) return;
                    void resizeProfilePhotoFile(file)
                      .then((dataUrl) => {
                        setPhotoPreview(dataUrl);
                        updateActiveCustomerPhoto(dataUrl);
                        onNotify?.('Profile picture updated!');
                      })
                      .catch(() => onNotify?.('Could not upload profile picture.'));
                  }}
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg bg-[#0a122a] hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px] text-[#ff7a00]">photo_camera</span>
                  <span>Upload Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowIdPhotosPanel((prev) => !prev)}
                  className="px-3 py-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#e56d00] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-[14px]">badge</span>
                  <span>ID Number &amp; Photos ({uploadedPhotoCount}/6)</span>
                </button>
                {session.activeRole === 'customer' && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      window.dispatchEvent(new CustomEvent('sc-open-logout-confirm'));
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[14px]">logout</span>
                    <span>Logout</span>
                  </button>
                )}
              </div>
            </div>

            {showIdPhotosPanel && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="profileEditCity" className="block text-[11px] font-bold text-slate-700">
                      City
                    </label>
                    <input
                      id="profileEditCity"
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      placeholder="e.g. Dubai, Lahore"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="profileEditIdNumber" className="block text-[11px] font-bold text-slate-700">
                      ID / CNIC / Emirates ID Number
                    </label>
                    <input
                      id="profileEditIdNumber"
                      type="text"
                      value={editIdNumber}
                      onChange={(e) => setEditIdNumber(e.target.value)}
                      placeholder="Enter ID Number"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="profileEditIdExpiry" className="block text-[11px] font-bold text-slate-700">
                      ID Expiry Date
                    </label>
                    <input
                      id="profileEditIdExpiry"
                      type="date"
                      value={editIdExpiry}
                      onChange={(e) => setEditIdExpiry(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { key: 'profile_photo', label: 'Profile Photo', url: docProfilePhoto?.url || photoPreview },
                      { key: 'emirates_id_front', label: 'ID Front Photo', url: docIdFront?.url },
                      { key: 'emirates_id_back', label: 'ID Back Photo', url: docIdBack?.url },
                      { key: 'passport_photo', label: 'Passport Photo', url: docPassport?.url },
                      { key: 'driving_license_or_visa', label: 'License / Visa', url: docLicenseOrVisa?.url },
                      { key: 'live_selfie', label: 'Selfie with ID', url: docSelfie?.url },
                    ] as const
                  ).map((slot) => (
                    <label
                      key={slot.key}
                      className={`rounded-xl border border-dashed p-2 text-center text-[11px] font-bold cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                        slot.url
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800'
                      }`}
                    >
                      {slot.url ? (
                        <img
                          src={slot.url}
                          alt={slot.label}
                          className="w-12 h-10 rounded object-cover border border-emerald-300"
                        />
                      ) : (
                        <span className="material-symbols-outlined text-[18px] text-slate-500">
                          add_a_photo
                        </span>
                      )}
                      <span>{slot.url ? `${slot.label} ✓` : `Upload ${slot.label}`}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(ev) => void handleSelectKycPhoto(slot.key, ev)}
                      />
                    </label>
                  ))}
                </div>

                {idDocsFeedback && (
                  <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                    {idDocsFeedback}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowIdPhotosPanel(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Close Panel
                  </button>
                  <button
                    type="button"
                    disabled={savingIdDocs}
                    onClick={() => void handleSaveCustomerIdAndPhotos()}
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    {savingIdDocs ? 'Saving...' : 'Save ID & Profile Data'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Customer Unified Balance */}
          {balanceVisibility.showCustomerBalance && (
            <section className="rounded-2xl p-4 bg-gradient-to-br from-[#171e37] via-[#131a33] to-[#050d25] text-white border border-slate-700 shadow-md">
              <div className="text-xl sm:text-2xl font-extrabold tabular-nums font-['Space_Grotesk',sans-serif]">
                Your Balance: {formatPrice(walletBalance)}
              </div>
            </section>
          )}

          {/* Bonus & Referral Only Card */}
          <CustomerBonusReferralCard
            variant="light"
            session={session}
            customerName={customerName}
            customerPhone={customerMobile}
            onNotify={onNotify}
          />

          {/* Customer Withdraw Status (Pending / Accepted / Rejected) */}
          {withdraws.length > 0 && (
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                Withdraw Request Status
              </h3>
              <div className="space-y-1.5">
                {withdraws.slice(0, 6).map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {w.method} · {w.provider}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        #{w.id} · {w.accountRef} · {w.date}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-extrabold text-slate-900 tabular-nums">
                        {formatPrice(w.amount)}
                      </div>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                          w.status === 'Accepted'
                            ? 'bg-emerald-100 text-emerald-800'
                            : w.status === 'Rejected'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {w.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recent Wallet Activity */}
          {walletTxs.length > 0 && (
            <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-700">
                Recent Wallet Activity
              </h3>
              <div className="divide-y divide-slate-100">
                {walletTxs.slice(0, 5).map((tx) => (
                  <div key={tx.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{tx.title}</div>
                      <div className="text-[10px] text-slate-500 truncate">{tx.date}</div>
                    </div>
                    <span
                      className={`font-extrabold tabular-nums shrink-0 ${
                        tx.type === 'credit'
                          ? 'text-emerald-600'
                          : tx.type === 'neutral'
                            ? 'text-slate-600'
                            : 'text-rose-600'
                      }`}
                    >
                      {tx.type === 'credit' ? '+' : tx.type === 'debit' ? '-' : ''}
                      {formatPrice(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Company Account Details — Strictly at the Bottom (Last) of Wallet & Profile */}
          <CompanyPaymentBanner
            variant="light"
            serviceId={serviceId}
            serviceName={serviceTitle}
            defaultAmount={defaultAmount}
            defaultPaymentMethod={defaultPaymentMethod}
            defaultCustomerName={customerName}
            defaultCustomerPhone={customerMobile}
          />
        </div>
      </div>
    </div>
  );
}

