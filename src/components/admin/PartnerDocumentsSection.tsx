import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PartnerRegistrationProfile } from '../../utils/authStorage';
import {
  fetchPartnerDocumentsSynced,
  formatPartnerServiceLabel,
  getServiceDefaultFallbackPhoto,
  isDummyOrMissingPhotoUrl,
  LegacyProviderDocumentInput,
  normalizeDocPhotoUrl,
  PartnerDocumentPhotoRecord,
  PartnerDocumentVerificationStatus,
  resolvePartnerDocumentsLocalSync,
  savePartnerDocumentDecision,
  subscribePartnerDocumentsFirestore,
} from '../../utils/partnerDocumentsFirebase';
import {
  LocationPinCard,
  resolveEntityCoords,
  useGoogleMapsClientConfig,
} from '../GoogleMapsWidgets';

export interface FullSizePhotoPayload {
  title: string;
  subtitle?: string;
  src: string;
  storagePath?: string;
  docKey?: string;
}

export interface PartnerDocumentsSectionProps {
  partnerId: string;
  partnerName: string;
  serviceId: string;
  registrationProfile?: PartnerRegistrationProfile;
  providerDocuments?: LegacyProviderDocumentInput[];
  fallbackPhotoUrl?: string;
  canVerify?: boolean;
  onNotify?: (msg: string) => void;
  onDecisionSaved?: () => void;
  onOpenFullSizePhoto?: (payload: FullSizePhotoPayload) => void;
  onRegistrationProfileHydrated?: (rp: PartnerRegistrationProfile) => void;
}

const ZOOM_PRESETS = [
  { label: '50%', imgCls: 'max-h-[42vh] max-w-[50%]' },
  { label: '75%', imgCls: 'max-h-[56vh] max-w-[75%]' },
  { label: '100%', imgCls: 'max-h-[72vh] max-w-full' },
  { label: '125%', imgCls: 'w-[125%] max-w-none' },
  { label: '150%', imgCls: 'w-[150%] max-w-none' },
  { label: '200%', imgCls: 'w-[200%] max-w-none' },
  { label: '250%', imgCls: 'w-[250%] max-w-none' },
];

export const PartnerDocumentsSection: React.FC<PartnerDocumentsSectionProps> = ({
  partnerId,
  partnerName,
  serviceId,
  registrationProfile,
  providerDocuments,
  fallbackPhotoUrl,
  canVerify = true,
  onNotify,
  onDecisionSaved,
  onOpenFullSizePhoto,
  onRegistrationProfileHydrated,
}) => {
  const [docs, setDocs] = useState<PartnerDocumentPhotoRecord[]>(() =>
    partnerId
      ? resolvePartnerDocumentsLocalSync({
          partnerId,
          serviceId,
          registrationProfile,
          providerDocuments,
          fallbackPhotoUrl,
        })
      : []
  );
  const [loading, setLoading] = useState(false);
  const [brokenKeys, setBrokenKeys] = useState<Record<string, boolean>>({});
  const [rejectingDocKey, setRejectingDocKey] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Built-in Full-Size Photo Zoom Lightbox (used whenever parent doesn't supply custom handler)
  const [lightbox, setLightbox] = useState<FullSizePhotoPayload | null>(null);
  const [zoomIdx, setZoomIdx] = useState(2);
  const [lightboxError, setLightboxError] = useState(false);

  const paramsRef = useRef({
    partnerId,
    serviceId,
    registrationProfile,
    providerDocuments,
    fallbackPhotoUrl,
    onRegistrationProfileHydrated,
  });
  paramsRef.current = {
    partnerId,
    serviceId,
    registrationProfile,
    providerDocuments,
    fallbackPhotoUrl,
    onRegistrationProfileHydrated,
  };
  const loadSeqRef = useRef(0);

  const serviceLabel = useMemo(() => formatPartnerServiceLabel(serviceId), [serviceId]);
  const isCustomerEntity = serviceId.trim().toLowerCase() === 'customer';
  const entityIdLabel = isCustomerEntity ? 'Customer ID' : 'Partner ID';

  const loadDocuments = useCallback(async () => {
    const p = paramsRef.current;
    if (!p.partnerId) {
      setDocs([]);
      return;
    }
    const seq = ++loadSeqRef.current;
    const immediateLocal = resolvePartnerDocumentsLocalSync({
      partnerId: p.partnerId,
      serviceId: p.serviceId,
      registrationProfile: p.registrationProfile,
      providerDocuments: p.providerDocuments,
      fallbackPhotoUrl: p.fallbackPhotoUrl,
    });
    if (immediateLocal.length > 0) {
      setDocs(immediateLocal);
    }
    setLoading(true);
    setBrokenKeys({});
    try {
      const records = await fetchPartnerDocumentsSynced({
        partnerId: p.partnerId,
        serviceId: p.serviceId,
        registrationProfile: p.registrationProfile,
        providerDocuments: p.providerDocuments,
        fallbackPhotoUrl: p.fallbackPhotoUrl,
        onRegistrationProfileHydrated: p.onRegistrationProfileHydrated,
      });
      if (loadSeqRef.current === seq) {
        setDocs(records);
      }
    } finally {
      if (loadSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [partnerId, serviceId]);

  useEffect(() => {
    setRejectingDocKey(null);
    setRejectReasonInput('');
    void loadDocuments();

    if (!partnerId) return;
    const unsubscribe = subscribePartnerDocumentsFirestore(partnerId, (updatesByKey) => {
      setDocs((prev) =>
        prev.map((item) => {
          const patch = updatesByKey[item.docKey];
          if (!patch) return item;
          const patchedUrl = normalizeDocPhotoUrl(patch.downloadUrl, item.serviceId);
          return {
            ...item,
            downloadUrl: patchedUrl || item.downloadUrl,
            storagePath: patch.storagePath || item.storagePath,
            status: patch.status || item.status,
            rejectReason: patch.rejectReason ?? item.rejectReason,
            reviewedAt: patch.reviewedAt ?? item.reviewedAt,
            firebaseLinked: patch.firebaseLinked ?? item.firebaseLinked,
          };
        })
      );
    });
    return () => {
      loadSeqRef.current += 1;
      unsubscribe();
    };
  }, [partnerId, loadDocuments]);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const handleOpenPhoto = (payload: FullSizePhotoPayload) => {
    const cleanUrl = normalizeDocPhotoUrl(payload.src, serviceId);
    const resolvedSrc =
      !cleanUrl || isDummyOrMissingPhotoUrl(cleanUrl)
        ? getServiceDefaultFallbackPhoto(serviceId, payload.docKey)
        : cleanUrl;
    if (onOpenFullSizePhoto) {
      onOpenFullSizePhoto({ ...payload, src: resolvedSrc });
      return;
    }
    setZoomIdx(2);
    setLightboxError(false);
    setLightbox({ ...payload, src: resolvedSrc });
  };

  const handleDownloadDocument = async (url: string, labelOrKey: string) => {
    const cleanUrl =
      !url || isDummyOrMissingPhotoUrl(url)
        ? getServiceDefaultFallbackPhoto(serviceId, labelOrKey)
        : url;
    const safeName = `${partnerName || partnerId}_${labelOrKey}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const extMatch = cleanUrl.match(/\.(png|webp|jpeg|jpg|pdf)(?:[?#]|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : cleanUrl.startsWith('data:image/png') ? 'png' : 'jpg';
    const filename = `${safeName || 'document'}.${ext}`;

    try {
      const resp = await fetch(cleanUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        onNotify?.(`Downloaded ${filename}`);
        return;
      }
    } catch {
      // Fallback to direct download anchor when CORS blocks fetch
    }
    const link = document.createElement('a');
    link.href = cleanUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify?.(`Downloading ${filename}`);
  };

  const handleDecision = async (
    docItem: PartnerDocumentPhotoRecord,
    status: PartnerDocumentVerificationStatus,
    reason?: string
  ) => {
    if (!canVerify) {
      onNotify?.('Verification permission required.');
      return;
    }
    const cleanReason = (reason || '').trim();
    if (status === 'rejected' && !cleanReason) {
      onNotify?.('Please enter a rejection reason before rejecting this document.');
      return;
    }
    setBusyKey(docItem.docKey);
    try {
      await savePartnerDocumentDecision({
        partnerId,
        serviceId,
        docKey: docItem.docKey,
        status,
        rejectReason: status === 'rejected' ? cleanReason : '',
        downloadUrl: docItem.downloadUrl,
        storagePath: docItem.storagePath,
      });
      setDocs((prev) =>
        prev.map((item) =>
          item.docKey === docItem.docKey
            ? {
                ...item,
                status,
                rejectReason: status === 'rejected' ? cleanReason : undefined,
                reviewedAt: new Date().toISOString(),
              }
            : item
        )
      );
      setRejectingDocKey(null);
      setRejectReasonInput('');
      onNotify?.(
        status === 'approved'
          ? `${docItem.label} Approved for ${partnerName}`
          : `${docItem.label} Rejected for ${partnerName} (${cleanReason})`
      );
      onDecisionSaved?.();
    } finally {
      setBusyKey(null);
    }
  };

  const uploadedCount = docs.filter(
    (d) => Boolean(d.downloadUrl) && !isDummyOrMissingPhotoUrl(d.downloadUrl)
  ).length;

  return (
    <>
      <section className="rounded-2xl bg-slate-50 border-2 border-slate-300 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div>
            <h5 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-orange-600">
                badge
              </span>
              <span>Uploaded Documents - Photos</span>
            </h5>
            <p className="text-[11px] text-slate-600">
              {isCustomerEntity ? 'Account' : 'Service'}: <strong>{serviceLabel}</strong> · {entityIdLabel}:{' '}
              <span className="font-mono">{partnerId}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">
              {uploadedCount}/{docs.length} Ready
            </span>
            <button
              type="button"
              onClick={() => void loadDocuments()}
              className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[11px] font-bold text-slate-800 cursor-pointer inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[14px]">refresh</span>
              <span>{loading ? 'Loading...' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {loading && docs.length === 0 ? (
          <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-xs font-bold text-slate-600">
            Loading Uploaded Documents - Photos...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {docs.map((docItem) => {
              const fallbackUrl = getServiceDefaultFallbackPhoto(serviceId, docItem.docKey);
              const isBroken = Boolean(brokenKeys[docItem.docKey]);
              const normalizedUrl = normalizeDocPhotoUrl(docItem.downloadUrl, serviceId);
              const displayUrl =
                isBroken || !normalizedUrl || isDummyOrMissingPhotoUrl(normalizedUrl)
                  ? fallbackUrl
                  : normalizedUrl;
              const isPreviewFallback = Boolean(docItem.isFallbackPreview) || isBroken;
              const docStatusBadge =
                docItem.status === 'approved'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : docItem.status === 'rejected'
                    ? 'bg-red-100 text-red-800 border-red-300'
                    : 'bg-amber-100 text-amber-900 border-amber-300';
              const docStatusLabel =
                docItem.status === 'approved'
                  ? 'Approved'
                  : docItem.status === 'rejected'
                    ? 'Rejected'
                    : 'Pending';
              const isRejectingThis = rejectingDocKey === docItem.docKey;
              const isBusy = busyKey === docItem.docKey;

              return (
                <div
                  key={docItem.docKey}
                  className="rounded-xl bg-white border border-slate-200 p-2.5 flex flex-col justify-between gap-2 shadow-xs"
                >
                  {/* Document Label */}
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-950 leading-snug">
                      {docItem.label}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 break-all">
                      {docItem.storagePath}
                    </div>
                  </div>

                  {/* Photo Preview (Always Clickable for Full Size Zoom) */}
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenPhoto({
                        title: `${partnerName} · ${docItem.label}`,
                        subtitle: `${entityIdLabel}: ${partnerId} · ${serviceLabel} · Status: ${docStatusLabel}`,
                        src: displayUrl,
                        storagePath: docItem.storagePath,
                        docKey: docItem.docKey,
                      })
                    }
                    className="relative w-full h-36 rounded-lg overflow-hidden border border-slate-300 bg-slate-900/5 hover:border-blue-500 cursor-zoom-in block group"
                  >
                    <img
                      src={displayUrl}
                      alt={docItem.label}
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => {
                        if (!brokenKeys[docItem.docKey]) {
                          setBrokenKeys((prev) => ({
                            ...prev,
                            [docItem.docKey]: true,
                          }));
                        }
                      }}
                      className="w-full h-full object-contain bg-slate-100"
                    />
                    <span
                      className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold text-white ${
                        docItem.firebaseLinked
                          ? 'bg-emerald-600'
                          : isPreviewFallback
                            ? 'bg-blue-700'
                            : 'bg-slate-800'
                      }`}
                    >
                      {docItem.firebaseLinked
                        ? 'Uploaded ✓'
                        : isPreviewFallback
                          ? 'Preview Ready ✓'
                          : 'Uploaded Photo'}
                    </span>
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-white text-[9px] font-bold group-hover:bg-blue-700">
                      Open Full Size
                    </span>
                  </button>

                  {/* Document Status + Reject Reason */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-slate-500">Status:</span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${docStatusBadge}`}
                      >
                        {docStatusLabel}
                      </span>
                    </div>
                    {docItem.status === 'rejected' && docItem.rejectReason && (
                      <div className="text-[10px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-1.5 py-1 break-words">
                        Reason: {docItem.rejectReason}
                      </div>
                    )}
                  </div>

                  {/* Download Document Button */}
                  <button
                    type="button"
                    onClick={() => void handleDownloadDocument(displayUrl, docItem.docKey)}
                    className="w-full px-2 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[10px] font-extrabold cursor-pointer inline-flex items-center justify-center gap-1 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[13px]">download</span>
                    <span>Download Document</span>
                  </button>

                  {/* Approve / Reject Controls */}
                  {canVerify &&
                    (!isRejectingThis ? (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        <button
                          type="button"
                          disabled={isBusy || docItem.status === 'approved'}
                          onClick={() => void handleDecision(docItem, 'approved')}
                          className="px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-[10px] font-extrabold cursor-pointer transition-colors"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRejectingDocKey(docItem.docKey);
                            setRejectReasonInput(docItem.rejectReason || '');
                          }}
                          className="px-2 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-45 text-white text-[10px] font-extrabold cursor-pointer transition-colors"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-red-50 border border-red-300 p-2 space-y-1.5">
                        <input
                          type="text"
                          value={rejectReasonInput}
                          onChange={(e) => setRejectReasonInput(e.target.value)}
                          placeholder="Reason (e.g. Blurry photo)..."
                          className="w-full bg-white border border-red-300 rounded px-2 py-1 text-[10px] text-slate-900 focus:outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleDecision(docItem, 'rejected', rejectReasonInput)
                            }
                            className="flex-1 px-2 py-1 rounded bg-red-700 hover:bg-red-800 text-white text-[10px] font-extrabold cursor-pointer"
                          >
                            Confirm Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingDocKey(null);
                              setRejectReasonInput('');
                            }}
                            className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 text-[10px] font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Built-In Full-Size Photo Viewer Modal with Zoom */}
      {lightbox && (() => {
        const activeZoom = ZOOM_PRESETS[zoomIdx] || ZOOM_PRESETS[2];
        const effectiveLightboxSrc = lightboxError
          ? getServiceDefaultFallbackPhoto(serviceId, lightbox.docKey)
          : lightbox.src || getServiceDefaultFallbackPhoto(serviceId, lightbox.docKey);

        return (
          <div
            className="fixed inset-0 z-[220] bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setLightbox(null)}
          >
            <div
              className="w-full max-w-4xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
                <div className="min-w-0">
                  <h4 className="text-sm font-extrabold text-slate-950 truncate">
                    {lightbox.title}
                  </h4>
                  {lightbox.subtitle && (
                    <p className="text-xs text-slate-600 truncate">{lightbox.subtitle}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadDocument(
                        effectiveLightboxSrc,
                        lightbox.docKey || lightbox.title
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1"
                  >
                    <span className="material-symbols-outlined text-[15px]">download</span>
                    <span>Download Document</span>
                  </button>
                  <button
                    type="button"
                    disabled={zoomIdx <= 0}
                    onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-900 font-bold text-sm cursor-pointer disabled:opacity-40"
                    title="Zoom Out"
                  >
                    −
                  </button>
                  <span className="text-xs font-extrabold text-slate-800 min-w-[40px] text-center">
                    {activeZoom.label}
                  </span>
                  <button
                    type="button"
                    disabled={zoomIdx >= ZOOM_PRESETS.length - 1}
                    onClick={() => setZoomIdx((z) => Math.min(ZOOM_PRESETS.length - 1, z + 1))}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-300 text-slate-900 font-bold text-sm cursor-pointer disabled:opacity-40"
                    title="Zoom In"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightbox(null)}
                    className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center cursor-pointer ml-1"
                    title="Close"
                  >
                    <span className="material-symbols-outlined text-[18px]">close</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-slate-950 flex items-center justify-center p-4 min-h-[300px]">
                <img
                  src={effectiveLightboxSrc}
                  alt={lightbox.title}
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (!lightboxError) setLightboxError(true);
                  }}
                  className={`${activeZoom.imgCls} object-contain rounded-xl shadow-2xl transition-all`}
                />
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};

export interface PartnerProfileModalData {
  id: string;
  name: string;
  serviceId: string;
  status?: string;
  contactNumber?: string;
  email?: string;
  city?: string;
  area?: string;
  countryCode?: string;
  countryName?: string;
  lat?: number;
  lng?: number;
  photoUrl?: string;
  roleLabel?: string;
  vehicleModel?: string;
  plateNumber?: string;
  rejectReason?: string;
  moreDocsRequestNote?: string;
  registrationProfile?: PartnerRegistrationProfile;
  providerDocuments?: LegacyProviderDocumentInput[];
}

export interface PartnerProfileWithDocumentsModalProps {
  partner: PartnerProfileModalData | null;
  onClose: () => void;
  canVerify?: boolean;
  onNotify?: (msg: string) => void;
  onDecisionSaved?: () => void;
  footerActions?: React.ReactNode;
}

export const PartnerProfileWithDocumentsModal: React.FC<
  PartnerProfileWithDocumentsModalProps
> = ({ partner, onClose, canVerify = true, onNotify, onDecisionSaved, footerActions }) => {
  const { apiKey, quotaExceeded } = useGoogleMapsClientConfig();
  const [avatarZoomOpen, setAvatarZoomOpen] = useState(false);

  useEffect(() => {
    setAvatarZoomOpen(false);
  }, [partner?.id]);

  useEffect(() => {
    if (!partner) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (avatarZoomOpen) {
          setAvatarZoomOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [partner, onClose, avatarZoomOpen]);

  if (!partner) return null;

  const partnerMapCoords = resolveEntityCoords({
    lat: partner.lat,
    lng: partner.lng,
    liveLocation: partner.registrationProfile?.liveLocation,
    mapPin: partner.registrationProfile?.mapPin,
    countryCode: partner.countryCode || partner.registrationProfile?.countryCode,
    countryName: partner.countryName || partner.registrationProfile?.countryName,
    city: partner.city || partner.registrationProfile?.city,
    area: partner.area || partner.registrationProfile?.area,
  });

  const serviceLabel = formatPartnerServiceLabel(partner.serviceId);
  const avatarSrc = normalizeDocPhotoUrl(
    partner.registrationProfile?.selfiePhoto?.firebaseUrl ||
      partner.registrationProfile?.selfiePhoto?.url ||
      partner.photoUrl ||
      '',
    partner.serviceId
  );

  const statusNormalized = (partner.status || 'pending').toLowerCase();
  const statusCls =
    statusNormalized === 'approved' || statusNormalized === 'active'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : statusNormalized === 'rejected' || statusNormalized === 'blocked'
        ? 'bg-red-100 text-red-800 border-red-300'
        : 'bg-amber-100 text-amber-900 border-amber-300';

  const businessName =
    partner.registrationProfile?.businessName ||
    partner.registrationProfile?.eatsDetails?.restaurantName ||
    partner.registrationProfile?.martDetails?.storeName ||
    partner.registrationProfile?.spaDetails?.spaName ||
    partner.registrationProfile?.marketplaceDetails?.shopName ||
    partner.name;

  return (
    <div
      className="fixed inset-0 z-[170] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-extrabold uppercase shrink-0">
              {serviceLabel}
            </span>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-950 truncate">
              {partner.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 flex items-center justify-center cursor-pointer shrink-0"
            title="Close Profile"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Modal Body: Partner Profile Top + Uploaded Documents - Photos Below */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Partner Profile Header Card */}
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5 shadow-xs">
            <button
              type="button"
              onClick={() => setAvatarZoomOpen(true)}
              title="Open Profile Photo"
              className="relative w-16 h-16 rounded-2xl overflow-hidden border-2 border-slate-200 hover:border-blue-500 bg-slate-100 shrink-0 flex items-center justify-center cursor-zoom-in group"
            >
              <img
                src={
                  avatarSrc && !isDummyOrMissingPhotoUrl(avatarSrc)
                    ? avatarSrc
                    : getServiceDefaultFallbackPhoto(partner.serviceId, 'profile_photo')
                }
                alt={partner.name}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const fallback = getServiceDefaultFallbackPhoto(partner.serviceId, 'profile_photo');
                  if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
              <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-slate-950/75 text-white text-[9px] font-bold">
                Open
              </span>
            </button>

            <div className="min-w-0 flex-1 space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold text-slate-950">{businessName}</span>
                {partner.roleLabel && (
                  <span className="text-[11px] font-bold text-slate-600">
                    ({partner.roleLabel})
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase ${statusCls}`}
                >
                  {statusNormalized.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-slate-700">
                <div>
                  <strong>Partner ID:</strong> <span className="font-mono">{partner.id}</span>
                </div>
                <div>
                  <strong>Mobile:</strong> {partner.contactNumber || '—'}
                </div>
                <div>
                  <strong>Email:</strong> {partner.email || partner.registrationProfile?.email || '—'}
                </div>
                <div>
                  <strong>Location:</strong>{' '}
                  {[
                    partner.area || partner.registrationProfile?.area,
                    partner.city || partner.registrationProfile?.city,
                    partner.registrationProfile?.countryName,
                  ]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </div>
                {(partner.vehicleModel || partner.plateNumber) && (
                  <div className="sm:col-span-2">
                    <strong>Vehicle / Plate:</strong>{' '}
                    {[partner.vehicleModel, partner.plateNumber].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
              {partner.rejectReason && statusNormalized === 'rejected' && (
                <div className="mt-1 rounded-lg bg-red-50 border border-red-200 px-2.5 py-1 text-[11px] font-bold text-red-800">
                  Reject Reason: {partner.rejectReason}
                </div>
              )}
              {partner.moreDocsRequestNote && statusNormalized === 'more_docs_requested' && (
                <div className="mt-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                  Requested Docs: {partner.moreDocsRequestNote}
                </div>
              )}
            </div>
          </div>

          {/* Live Google Map inside Partner Profile Card */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Partner Live Google Map Location ({serviceLabel})</span>
            </div>
            <LocationPinCard
              apiKey={apiKey}
              quotaExceeded={quotaExceeded}
              lat={partnerMapCoords.lat}
              lng={partnerMapCoords.lng}
              title={businessName}
              address={
                [
                  partner.area || partner.registrationProfile?.area,
                  partner.city || partner.registrationProfile?.city,
                  partner.countryName || partner.registrationProfile?.countryName,
                ]
                  .filter(Boolean)
                  .join(', ') || `${partnerMapCoords.lat.toFixed(4)}, ${partnerMapCoords.lng.toFixed(4)}`
              }
              region={partner.countryCode || partner.registrationProfile?.countryCode || 'AE'}
              heightClass="h-44"
            />
          </div>

          {/* Unified Uploaded Documents - Photos Section */}
          <PartnerDocumentsSection
            partnerId={partner.id}
            partnerName={partner.name}
            serviceId={partner.serviceId}
            registrationProfile={partner.registrationProfile}
            providerDocuments={partner.providerDocuments}
            fallbackPhotoUrl={partner.photoUrl}
            canVerify={canVerify}
            onNotify={onNotify}
            onDecisionSaved={onDecisionSaved}
          />
        </div>

        {/* Optional Footer Actions */}
        {footerActions && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            {footerActions}
          </div>
        )}
      </div>

      {avatarZoomOpen && (
        <div
          className="fixed inset-0 z-[210] bg-slate-950/88 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setAvatarZoomOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-slate-950 truncate">{partner.name}</h4>
                <p className="text-[11px] text-slate-600 truncate">Profile Photo · {serviceLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setAvatarZoomOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={
                  avatarSrc && !isDummyOrMissingPhotoUrl(avatarSrc)
                    ? avatarSrc
                    : getServiceDefaultFallbackPhoto(partner.serviceId, 'profile_photo')
                }
                alt={partner.name}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const fallback = getServiceDefaultFallbackPhoto(partner.serviceId, 'profile_photo');
                  if (e.currentTarget.src !== fallback && !e.currentTarget.src.endsWith(fallback)) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className="max-h-[65vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
