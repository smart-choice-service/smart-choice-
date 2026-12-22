import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ALL_COUNTRIES, CountryItem, findCountryByCode } from '../data/countriesData';
import { getDefaultCoordsForCountry } from '../data/countryCityAreasData';
import {
  getCitiesForDistrict,
  getDistrictCoords,
  getDistrictsForCountry,
} from '../data/countryDistrictCityData';
import { ServiceItem } from '../data/servicesData';
import {
  PartnerPayoutMethodType,
  PartnerRegistrationProfile,
  UploadedMediaAsset,
  normalizeLocalDigits,
} from '../utils/authStorage';
import { getCountryBankingConfig } from '../utils/i18nAndCurrency';
import {
  isBankYesNoEnabledForService,
  useAutoVerifyDocumentsForService,
  useSuperAdminPanel,
} from '../utils/adminPanelStore';
import type { ConfirmationResult } from 'firebase/auth';
import { auth, syncAuthenticatedUserDoc } from '../firebase';
import { clearRecaptchaVerifier, sendRealPhoneOtp, verifyRealPhoneOtp } from '../utils/phoneOtpAuth';
import {
  SLOW_NETWORK_UPLOAD_ERROR,
  isServerOrRemoteUploadedUrl,
  sanitizeFirestoreKey,
  uploadPartnerDocumentPhotoToFirebase,
} from '../utils/partnerDocumentsFirebase';
import {
  CUSTOMER_PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_BYTES,
  PARTNER_PHOTO_MAX_DIM,
  compressPartnerPhoto,
  validateCustomerOrPartnerPhotoFile,
} from '../utils/fastImageCompress';
import { analyzeImageFileQuality } from '../utils/documentSharpness';
import { MapPinCoords, PartnerMapPicker, WorkingAreaItem } from './PartnerMapPicker';
import { CountrySelector } from './CountrySelector';
import { translateDynamicMessage, useAppTranslations } from '../utils/appTranslations';
import riderMotorbikePhoto from '../assets/images/rider_motorbike_photo_1796114431861.jpg';
import riderScooterPhoto from '../assets/images/rider_scooter_photo_1796114433117.jpg';
import riderEbikePhoto from '../assets/images/rider_ebike_photo_1796114433153.jpg';
import riderBicyclePhoto from '../assets/images/rider_bicycle_photo_1796114433913.jpg';
import riderCarPhoto from '../assets/images/rider_car_photo_1796114433461.jpg';
import taxiCarPhoto from '../assets/images/taxi_car_photo_1796114450805.jpg';
import taxiBikePhoto from '../assets/images/taxi_bike_photo_1796114451679.jpg';

interface PartnerProfileRegistrationProps {
  service: ServiceItem;
  selectedCountry: CountryItem | null;
  onSelectCountry: (country: CountryItem) => void;
  onSubmitted: (result: {
    name: string;
    mobile: string;
    whatsappNumber?: string;
    password: string;
    photoUrl: string;
    photoFilePath: string;
    registrationProfile: PartnerRegistrationProfile;
  }) => void | boolean | Promise<void | boolean>;
  externalError?: string | null;
}

const EMPTY_ASSET: UploadedMediaAsset = { url: '', filePath: '' };
const MAX_UPLOAD_BYTES = CUSTOMER_PARTNER_PHOTO_MAX_BYTES; // Accept any Customer/Partner photo 50KB to 8MB (8MP)

const TAXI_VEHICLE_TYPES = [
  {
    value: 'Car' as const,
    numberLabel: '1. Car',
    subtitle: '4-Wheeler Taxi / Sedan',
    icon: 'directions_car',
    image: taxiCarPhoto,
    alt: 'Yellow and white taxi sedan car account option',
  },
  {
    value: 'Bike' as const,
    numberLabel: '2. Bike',
    subtitle: '2-Wheeler Bike Taxi',
    icon: 'two_wheeler',
    image: taxiBikePhoto,
    alt: 'Yellow and black motorbike taxi account option',
  },
] as const;

const DRIVE_VEHICLE_TYPES = [
  'Bike',
  'Car',
  '1 Ton Pickup',
  '1.5 Ton Pickup',
  '2 Ton Pickup',
  '3 Ton Pickup',
  'Recovery',
] as const;

const DELIVERY_VEHICLE_TYPES = [
  {
    value: 'Motorbike' as const,
    label: 'Motorbike',
    icon: 'two_wheeler',
    image: riderMotorbikePhoto,
    alt: 'Delivery rider motorbike',
    note: 'License & Plate Req.',
  },
  {
    value: 'Scooter' as const,
    label: 'Scooter',
    icon: 'electric_moped',
    image: riderScooterPhoto,
    alt: 'Delivery rider scooter',
    note: 'No License Photo',
  },
  {
    value: 'E-Bike' as const,
    label: 'E-Bike',
    icon: 'electric_bike',
    image: riderEbikePhoto,
    alt: 'Delivery rider electric bicycle',
    note: 'No License Photo',
  },
  {
    value: 'Bicycle' as const,
    label: 'Bicycle',
    icon: 'pedal_bike',
    image: riderBicyclePhoto,
    alt: 'Delivery rider pedal bicycle',
    note: 'No License Photo',
  },
  {
    value: 'Car' as const,
    label: 'Car',
    icon: 'directions_car',
    image: riderCarPhoto,
    alt: 'Delivery courier car',
    note: 'License & Plate Req.',
  },
] as const;

type DeliveryVehicleType = (typeof DELIVERY_VEHICLE_TYPES)[number]['value'];

function isDeliveryPlateAndLicenseRequired(vehicleType: DeliveryVehicleType): boolean {
  return vehicleType === 'Motorbike' || vehicleType === 'Car';
}

const HOME_SERVICE_CHOICES = [
  'Plumber',
  'Electrician',
  'AC Technician',
  'Cleaner',
  'Carpenter',
  'Painter',
  'Appliance Repair',
  'Other',
] as const;

const LIGHT_INPUT_CLS =
  'w-full bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-3 py-2 text-xs text-[#000000] placeholder-[#777777] focus:outline-none focus:border-[#000000] disabled:opacity-55';
const YELLOW_BTN_CLS =
  'sc-yellow-btn bg-[#FACC15] hover:bg-[#EAB308] border border-[#EAB308] text-[#000000] font-bold cursor-pointer transition-all';

async function validateAndCompressImageFile(
  file: File,
  serviceId: string,
  onProgress?: (percent: number) => void
): Promise<UploadedMediaAsset> {
  const check = validateCustomerOrPartnerPhotoFile(file);
  if (!check.ok || file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      check.error || 'Photo exceeds 8MB (8MP) limit. Please upload any photo from 50KB to 8MB.'
    );
  }
  const cleanName = (file.name || 'document.jpg').replace(/\.[^.]+$/, '').replace(/\s+/g, '_');
  const cleanPath = `partner-uploads/${serviceId}/${Date.now()}_${cleanName}.jpg`;
  const compressed = await compressPartnerPhoto(file, {
    maxDim: PARTNER_PHOTO_MAX_DIM,
    maxBytes: PARTNER_PHOTO_MAX_BYTES,
    originalBytesHint: file.size,
    onProgress,
  });
  const quality = await analyzeImageFileQuality(file, compressed.dataUrl);
  return {
    url: compressed.dataUrl,
    filePath: cleanPath,
    firebaseLinked: false,
    originalBytes: compressed.originalBytes,
    compressedBytes: compressed.compressedBytes,
    sizeSummary: compressed.sizeMessage,
    width: quality.width,
    height: quality.height,
    blurScore: quality.blurScore,
  };
}

function CameraCaptureModal({
  title,
  preferredFacing,
  onCapture,
  onClose,
}: {
  title: string;
  preferredFacing: 'user' | 'environment';
  onCapture: (asset: UploadedMediaAsset) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(preferredFacing);
  const [camError, setCamError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const stopCurrent = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const startCam = async () => {
      stopCurrent();
      setReady(false);
      setCamError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCamError('Live browser camera not available here. Use Device Camera / Photo Upload below.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setReady(true);
      } catch {
        if (active) {
          setCamError('Camera permission denied or unavailable. Use Device Camera / Photo Upload below.');
        }
      }
    };

    void startCam();
    return () => {
      active = false;
      stopCurrent();
    };
  }, [facingMode]);

  const handleSnap = async () => {
    const video = videoRef.current;
    if (!video || !ready) return;
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const scale = Math.min(1, PARTNER_PHOTO_MAX_DIM / Math.max(vw, vh));
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const rawDataUrl = canvas.toDataURL('image/jpeg', 0.78);
    try {
      const compressed = await compressPartnerPhoto(rawDataUrl, {
        maxDim: PARTNER_PHOTO_MAX_DIM,
        maxBytes: PARTNER_PHOTO_MAX_BYTES,
      });
      const quality = await analyzeImageFileQuality(compressed.dataUrl);
      onCapture({
        url: compressed.dataUrl,
        filePath: `camera-capture/cam_${Date.now()}.jpg`,
        firebaseLinked: false,
        originalBytes: compressed.originalBytes,
        compressedBytes: compressed.compressedBytes,
        sizeSummary: compressed.sizeMessage,
        width: quality.width,
        height: quality.height,
        blurScore: quality.blurScore,
      });
    } catch {
      const quality = await analyzeImageFileQuality(rawDataUrl);
      onCapture({
        url: rawDataUrl,
        filePath: `camera-capture/cam_${Date.now()}.jpg`,
        firebaseLinked: false,
        width: quality.width,
        height: quality.height,
        blurScore: quality.blurScore,
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[95] bg-black/85 flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold text-slate-950">{title}</div>
            <div className="text-[10px] text-slate-500">Live Camera Capture (JPG · Max 5MB)</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="p-3 space-y-3 bg-slate-950">
          {!camError ? (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!ready && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-white/80 font-semibold">
                  Starting camera...
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900 font-semibold">
              {camError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!camError && (
              <>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={handleSnap}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                  <span>Capture Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                  className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]">flip_camera_android</span>
                  <span>Flip</span>
                </button>
              </>
            )}

            <input
              ref={fallbackInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              capture={preferredFacing}
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const asset = await validateAndCompressImageFile(file, 'camera');
                  onCapture(asset);
                } catch (err) {
                  setCamError(err instanceof Error ? err.message : 'Invalid file.');
                }
              }}
            />
            <button
              type="button"
              onClick={() => fallbackInputRef.current?.click()}
              className="w-full min-h-[38px] rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">add_a_photo</span>
              <span>Device Camera / Select JPG or PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function UploadTile({
  label,
  badgeText,
  required = true,
  asset,
  serviceId,
  docKey,
  documentName,
  partnerUploadId,
  cameraFacing = 'environment',
  onChange,
  onZoom,
  onClear,
  onOpenCamera,
}: {
  label: string;
  badgeText?: string;
  required?: boolean;
  asset: UploadedMediaAsset;
  serviceId: string;
  docKey?: string;
  documentName?: string;
  partnerUploadId?: string;
  cameraFacing?: 'user' | 'environment';
  onChange: (next: UploadedMediaAsset) => void;
  onZoom: (title: string, asset: UploadedMediaAsset) => void;
  onClear?: () => void;
  onOpenCamera: (title: string, facing: 'user' | 'environment', cb: (a: UploadedMediaAsset) => void) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const uploadRunRef = useRef(0);
  const lastCompressedSourceRef = useRef<string>('');
  const lastOriginalBytesRef = useRef<number | undefined>(asset.originalBytes);
  const [tileError, setTileError] = useState<string | null>(null);
  const [uploadingFirebase, setUploadingFirebase] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [sizeNotice, setSizeNotice] = useState<string | null>(asset.sizeSummary || null);
  const [uploadStatusNote, setUploadStatusNote] = useState<string | null>(null);

  const resolvedDocKey = sanitizeFirestoreKey(
    docKey || label.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
    'document'
  );
  const resolvedDocName = documentName || `${resolvedDocKey}.jpg`;

  const uploadToFirebaseAndEmit = async (loaded: UploadedMediaAsset) => {
    // Show compressed preview immediately with "Upload Ho Rahi Hai" status (NEVER "Photo Ready" until 100%)
    onChange({
      ...loaded,
      firebaseLinked: Boolean(loaded.firebaseLinked && isServerOrRemoteUploadedUrl(loaded.url)),
    });
    lastCompressedSourceRef.current = loaded.url;
    if (loaded.originalBytes) {
      lastOriginalBytesRef.current = loaded.originalBytes;
    }
    if (loaded.sizeSummary) {
      setSizeNotice(loaded.sizeSummary);
    }

    // If photo is already uploaded to server or HTTPS URL, skip re-upload
    if (loaded.firebaseLinked && isServerOrRemoteUploadedUrl(loaded.url)) {
      setUploadingFirebase(false);
      setUploadPercent(100);
      setUploadFailed(false);
      setUploadStatusNote(null);
      return;
    }

    const runId = ++uploadRunRef.current;
    const pid = partnerUploadId || auth.currentUser?.uid || `draft_${serviceId}`;
    setUploadingFirebase(true);
    setUploadFailed(false);
    setTileError(null);
    setUploadStatusNote(null);
    setUploadPercent(18);

    try {
      const fbRes = await uploadPartnerDocumentPhotoToFirebase({
        partnerId: pid,
        serviceId,
        docKey: resolvedDocKey,
        documentName: resolvedDocName,
        label,
        source: loaded.url,
        originalBytesHint: loaded.originalBytes ?? lastOriginalBytesRef.current,
        timeoutMs: 35_000,
        onProgress: (pct) => {
          if (uploadRunRef.current !== runId) return;
          setUploadPercent(pct);
        },
        onStatus: (msg) => {
          if (uploadRunRef.current !== runId) return;
          if (msg.includes('Chota karke')) {
            setSizeNotice(msg);
          } else {
            setUploadStatusNote(msg);
          }
        },
      });
      if (uploadRunRef.current !== runId) return;
      if (fbRes.ok && fbRes.downloadUrl) {
        setUploadPercent(100);
        setUploadFailed(false);
        setTileError(null);
        setUploadStatusNote(null);
        const finalSizeSummary = fbRes.sizeNotice || loaded.sizeSummary || sizeNotice || undefined;
        if (finalSizeSummary) setSizeNotice(finalSizeSummary);
        onChange({
          url: fbRes.downloadUrl,
          filePath: fbRes.storagePath,
          firebaseUrl: fbRes.downloadUrl,
          storagePath: fbRes.storagePath,
          firebaseLinked: true,
          originalBytes: fbRes.originalBytes ?? loaded.originalBytes,
          compressedBytes: fbRes.compressedBytes ?? loaded.compressedBytes,
          sizeSummary: finalSizeSummary,
          width: loaded.width,
          height: loaded.height,
          blurScore: loaded.blurScore,
        });
      } else {
        setUploadPercent(0);
        setUploadFailed(true);
        const errText = fbRes.error || SLOW_NETWORK_UPLOAD_ERROR;
        setTileError(errText);
        onChange({
          ...loaded,
          storagePath: fbRes.storagePath,
          firebaseLinked: false,
          uploadError: errText,
        });
      }
    } finally {
      if (uploadRunRef.current === runId) {
        setUploadingFirebase(false);
      }
    }
  };

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setTileError(null);
    setUploadStatusNote(null);
    setUploadFailed(false);
    setUploadingFirebase(true);
    setUploadPercent(10);
    try {
      const loaded = await validateAndCompressImageFile(file, serviceId, (pct) => {
        setUploadPercent(Math.min(25, pct));
      });
      if (loaded.sizeSummary) {
        setSizeNotice(loaded.sizeSummary);
      }
      await uploadToFirebaseAndEmit(loaded);
    } catch (err) {
      setUploadingFirebase(false);
      setUploadPercent(0);
      setUploadFailed(true);
      setTileError(err instanceof Error ? err.message : 'Only JPG / PNG images allowed.');
    }
  };

  const hasPhoto = Boolean(asset.url);
  const isReallyUploaded = Boolean(
    hasPhoto &&
      !uploadingFirebase &&
      !uploadFailed &&
      (asset.firebaseLinked || isServerOrRemoteUploadedUrl(asset.url))
  );

  return (
    <div
      className={`rounded-xl bg-[#FFFFFF] border p-2.5 space-y-2 ${
        required && !hasPhoto ? 'border-amber-300' : 'border-[#E0E0E0]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-bold text-[#111111] break-words whitespace-normal">
            {label} {required && <span className="text-rose-600">*</span>}
          </span>
          {badgeText && (
            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold uppercase">
              {badgeText}
            </span>
          )}
        </div>
        {hasPhoto && onClear && (
          <button
            type="button"
            onClick={() => {
              uploadRunRef.current += 1;
              lastCompressedSourceRef.current = '';
              lastOriginalBytesRef.current = undefined;
              setUploadingFirebase(false);
              setUploadPercent(0);
              setUploadFailed(false);
              setSizeNotice(null);
              setUploadStatusNote(null);
              setTileError(null);
              onClear();
            }}
            className="text-[10px] font-bold text-rose-600 hover:underline shrink-0 cursor-pointer"
          >
            Remove
          </button>
        )}
      </div>

      {/* Preview Box */}
      {hasPhoto ? (
        <button
          type="button"
          onClick={() => onZoom(label, asset)}
          className={`relative w-full h-28 rounded-lg overflow-hidden border bg-slate-50 cursor-zoom-in block ${
            isReallyUploaded ? 'border-emerald-400' : 'border-blue-400'
          }`}
        >
          <img
            src={asset.url}
            alt={label}
            className="w-full h-full object-contain block"
          />
          <span
            className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-white text-[9px] font-bold ${
              uploadingFirebase
                ? 'bg-blue-600'
                : isReallyUploaded
                  ? 'bg-emerald-600'
                  : uploadFailed
                    ? 'bg-amber-600'
                    : 'bg-blue-600'
            }`}
          >
            {uploadingFirebase
              ? `Upload Ho Rahi Hai ${uploadPercent}%`
              : isReallyUploaded
                ? 'Photo Ready ✓'
                : uploadFailed
                  ? 'Upload Ruki · Retry'
                  : 'Upload Ho Rahi Hai...'}
          </span>
          {uploadingFirebase && (
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-slate-200/90">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${Math.max(10, Math.min(100, uploadPercent))}%` }}
              />
            </div>
          )}
          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold">
            Preview / Zoom
          </span>
        </button>
      ) : (
        <div className="w-full h-16 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-[10px] text-slate-500">
          <span className="material-symbols-outlined text-[18px] text-slate-400">image</span>
          <span>
            {uploadingFirebase
              ? `Upload Ho Rahi Hai ${uploadPercent}%...`
              : 'Any Photo 50KB – 8MB (8MP) Allowed · Fast Upload'}
          </span>
        </div>
      )}

      {(sizeNotice || asset.sizeSummary) && (
        <div className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
          {sizeNotice || asset.sizeSummary}
        </div>
      )}

      {uploadingFirebase && uploadStatusNote && (
        <div className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
          {uploadStatusNote}
        </div>
      )}

      {/* Upload Button + Camera Option */}
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/*"
        className="hidden"
        onChange={handleFile}
      />
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={uploadingFirebase}
          onClick={() => {
            if (uploadFailed && hasPhoto && lastCompressedSourceRef.current) {
              setTileError(null);
              void uploadToFirebaseAndEmit({
                ...asset,
                url: lastCompressedSourceRef.current,
              });
              return;
            }
            inputRef.current?.click();
          }}
          className="sc-yellow-btn min-h-[36px] px-2 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] border border-[#EAB308] text-black text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
        >
          {uploadingFirebase ? (
            <>
              <span className="inline-block w-3.5 h-3.5 rounded-full border-2 border-black border-t-transparent animate-spin shrink-0" />
              <span>Upload Ho Rahi Hai {uploadPercent}%</span>
            </>
          ) : uploadFailed ? (
            <>
              <span className="material-symbols-outlined text-[14px]">refresh</span>
              <span>Dobara Try Karein</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-[14px]">upload_file</span>
              <span>{isReallyUploaded ? 'Re-Upload ✓' : 'Upload'}</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() =>
            onOpenCamera(label, cameraFacing, (captured) => {
              setTileError(null);
              void uploadToFirebaseAndEmit(captured);
            })
          }
          className="sc-pressable min-h-[36px] px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-950 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <span className="material-symbols-outlined text-[14px]">photo_camera</span>
          <span>Camera</span>
        </button>
      </div>

      {tileError && (
        <div className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded px-2 py-1 flex items-center justify-between gap-2">
          <span>{tileError}</span>
          {hasPhoto && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="underline text-slate-900 shrink-0 cursor-pointer"
            >
              Change Photo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function PartnerProfileRegistration({
  service,
  selectedCountry,
  onSelectCountry,
  onSubmitted,
  externalError,
}: PartnerProfileRegistrationProps) {
  const { t: at, language } = useAppTranslations();
  const sid = service.id;
  const activeCountryCode = selectedCountry?.code ?? 'AE';
  const activeCountryName = selectedCountry?.name ?? 'United Arab Emirates';
  const isUae = activeCountryCode.toUpperCase() === 'AE';
  const bankingConfig = getCountryBankingConfig(activeCountryCode);
  const countryDistricts = useMemo(
    () => getDistrictsForCountry(activeCountryCode, activeCountryName),
    [activeCountryCode, activeCountryName]
  );
  const draftUploadSaltRef = useRef(Math.random().toString(36).slice(2, 7));

  // Common Account + WhatsApp + OTP
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [whatsappSameAsMobile, setWhatsappSameAsMobile] = useState(true);
  const [whatsappCountry, setWhatsappCountry] = useState<CountryItem | null>(selectedCountry);
  const effectiveWhatsappCountry = (whatsappSameAsMobile ? selectedCountry : whatsappCountry) ?? selectedCountry;
  const effectiveWhatsappRaw = whatsappSameAsMobile ? mobile : whatsappNumber;
  const [otpCodeSent, setOtpCodeSent] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSendingBusy, setOtpSendingBusy] = useState(false);
  const [otpVerifyingBusy, setOtpVerifyingBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const otpConfirmRef = useRef<ConfirmationResult | null>(null);
  const otpE164Ref = useRef<string>('');

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [area, setArea] = useState('');
  const [referralCodeInput, setReferralCodeInput] = useState<string>(() => {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem('smartdrive_pending_ref') || '' : '';
    } catch {
      return '';
    }
  });

  const districtCities = useMemo(
    () =>
      district
        ? getCitiesForDistrict(activeCountryCode, district, activeCountryName)
        : [],
    [activeCountryCode, activeCountryName, district]
  );

  // Common Mandatory KYC Documents (Passport Photo removed; Driving License/Visa omitted for Home Services)
  const [idNumber, setIdNumber] = useState('');
  const [idExpiry, setIdExpiry] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [idFrontPhoto, setIdFrontPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [idBackPhoto, setIdBackPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [drivingLicenseOrVisaPhoto, setDrivingLicenseOrVisaPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [selfiePhoto, setSelfiePhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);

  // Common Mandatory Bank / IBAN + Service-Wise YES/NO Control
  const { panel: adminPanel } = useSuperAdminPanel();
  const autoVerifyForService = useAutoVerifyDocumentsForService(sid);
  const showBankYesNoToggle = isBankYesNoEnabledForService(adminPanel, sid);
  const [hasBankAccount, setHasBankAccount] = useState<boolean | null>(null);
  const [payoutMethod, setPayoutMethod] = useState<PartnerPayoutMethodType>('bank');
  const [bankName, setBankName] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [iban, setIban] = useState('');
  const [branchName, setBranchName] = useState('');

  const bankDropdownOptions = useMemo(() => {
    const commonBanks = [
      'HBL',
      'Meezan Bank',
      'Bank Al Habib',
      'UBL',
      'MCB',
      'Allied Bank',
      'Bank Alfalah',
      'Emirates NBD',
      'ADCB',
      'Dubai Islamic Bank',
      'First Abu Dhabi Bank (FAB)',
      'Mashreq Bank',
      'Al Rajhi Bank',
      'HDFC Bank',
      'State Bank of India (SBI)',
      'Dutch-Bangla Bank',
    ];
    const countryBanks = bankingConfig.banks.map((b) => b.name);
    return Array.from(new Set([...countryBanks, ...commonBanks, 'Other']));
  }, [bankingConfig.banks]);

  // Map & Address (used by Eats & Home Service)
  const [fullAddress, setFullAddress] = useState('');
  const [mapPin, setMapPin] = useState<MapPinCoords>(() => getDefaultCoordsForCountry(activeCountryCode));
  const [liveLocation, setLiveLocation] = useState<(MapPinCoords & { capturedAt: string }) | null>(null);
  const [mapPinConfirmed, setMapPinConfirmed] = useState(false);

  // 1. TAXI & 2. SMART DRIVE
  const [dlNumber, setDlNumber] = useState('');
  const [dlExpiry, setDlExpiry] = useState('');
  const [dlFrontPhoto, setDlFrontPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [dlBackPhoto, setDlBackPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [mulkiyaFront, setMulkiyaFront] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [mulkiyaBack, setMulkiyaBack] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [carFrontPhoto, setCarFrontPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [carBackPhoto, setCarBackPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [carInsidePhoto, setCarInsidePhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [plateNumber, setPlateNumber] = useState('');
  const [taxiVehicleType, setTaxiVehicleType] = useState<'Car' | 'Bike' | ''>('');
  const [driveVehicleType, setDriveVehicleType] =
    useState<(typeof DRIVE_VEHICLE_TYPES)[number]>('Car');

  // 3. EATS
  const [eatsShopName, setEatsShopName] = useState('');
  const [eatsShopLicense, setEatsShopLicense] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [eatsOutside1, setEatsOutside1] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [eatsOutside2, setEatsOutside2] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [eatsInside1, setEatsInside1] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [eatsInside2, setEatsInside2] = useState<UploadedMediaAsset>(EMPTY_ASSET);

  // 4. MART
  const [martShopName, setMartShopName] = useState('');
  const [martTradeLicense, setMartTradeLicense] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [martOutsidePhoto, setMartOutsidePhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [martInsidePhoto, setMartInsidePhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);

  // 5. HOME SERVICE
  const [homeExperience, setHomeExperience] = useState('');
  const [homeSelectedServices, setHomeSelectedServices] = useState<string[]>([]);
  const [homeOtherService, setHomeOtherService] = useState('');
  const [homeServiceLimitError, setHomeServiceLimitError] = useState<string | null>(null);

  // 6. SPA CENTER
  const [spaTradeLicense, setSpaTradeLicense] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [spaInside1, setSpaInside1] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [spaInside2, setSpaInside2] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [spaInside3, setSpaInside3] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [spaInside4, setSpaInside4] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [spaOutside1, setSpaOutside1] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [spaOutside2, setSpaOutside2] = useState<UploadedMediaAsset>(EMPTY_ASSET);

  // 7. MARKETPLACE (SELLER / SHOP)
  const [mktShopName, setMktShopName] = useState('');
  const [mktTradeLicense, setMktTradeLicense] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [mktOutsidePhoto, setMktOutsidePhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [mktInsidePhoto, setMktInsidePhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);

  // 8. DELIVERY BOY (RIDER)
  const [deliveryVehicleType, setDeliveryVehicleType] =
    useState<DeliveryVehicleType>('Motorbike');
  const [deliveryDlNumber, setDeliveryDlNumber] = useState('');
  const [deliveryDlPhoto, setDeliveryDlPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const [deliveryBikePapersPhoto, setDeliveryBikePapersPhoto] = useState<UploadedMediaAsset>(EMPTY_ASSET);
  const deliveryRequiresPlateAndLicense = isDeliveryPlateAndLicenseRequired(deliveryVehicleType);

  const handleDeliveryVehicleTypeChange = (nextType: DeliveryVehicleType) => {
    setDeliveryVehicleType(nextType);
    setSubmitAttemptError(null);
    if (!isDeliveryPlateAndLicenseRequired(nextType)) {
      setPlateNumber('');
      setDeliveryDlNumber('');
      setDrivingLicenseOrVisaPhoto(EMPTY_ASSET);
      setDeliveryDlPhoto(EMPTY_ASSET);
      setDeliveryBikePapersPhoto(EMPTY_ASSET);
    }
  };

  // Modal states
  const [zoomAsset, setZoomAsset] = useState<{ title: string; asset: UploadedMediaAsset } | null>(
    null
  );
  const [cameraModal, setCameraModal] = useState<{
    title: string;
    facing: 'user' | 'environment';
    onDone: (asset: UploadedMediaAsset) => void;
  } | null>(null);
  const [submitAttemptError, setSubmitAttemptError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    setDistrict('');
    setCity('');
    setArea('');
    setMapPinConfirmed(false);
    setMapPin(getDefaultCoordsForCountry(activeCountryCode));
    if (!showBankYesNoToggle) {
      setBankName(getCountryBankingConfig(activeCountryCode).defaultBank);
    } else {
      setBankName('');
    }
  }, [activeCountryCode, showBankYesNoToggle]);

  useEffect(() => {
    setHasBankAccount(null);
    setBranchName('');
    setAccountHolderName('');
    setIban('');
    setTaxiVehicleType('');
    setBankName(showBankYesNoToggle ? '' : getCountryBankingConfig(activeCountryCode).defaultBank);
  }, [sid, showBankYesNoToggle, activeCountryCode]);

  const handleSendOtp = async () => {
    if (otpSendingBusy) return;
    const cleanDigits = normalizeLocalDigits(mobile, selectedCountry);
    if (cleanDigits.length < 6) {
      setOtpMessage('Please enter a valid mobile number first.');
      return;
    }
    setOtpSendingBusy(true);
    setOtpMessage(null);
    try {
      const smsRes = await sendRealPhoneOtp({
        rawMobile: mobile,
        dialCode: selectedCountry?.dialCode || '+971',
        containerId: 'partner-reg-otp-recaptcha',
      });
      if (!smsRes.ok || !smsRes.confirmationResult) {
        otpConfirmRef.current = null;
        setOtpCodeSent(null);
        setOtpVerified(false);
        setOtpMessage(smsRes.error || 'Could not send 6-digit SMS OTP.');
        return;
      }
      otpConfirmRef.current = smsRes.confirmationResult;
      otpE164Ref.current = smsRes.e164Phone;
      setOtpCodeSent(smsRes.e164Phone);
      setOtpVerified(false);
      setOtpInput('');
      setOtpMessage(`6-digit SMS OTP sent to ${smsRes.e164Phone}. Enter the SMS code below.`);
    } finally {
      setOtpSendingBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otpVerifyingBusy) return;
    if (!otpCodeSent || !otpConfirmRef.current) {
      setOtpMessage('Tap Send OTP first.');
      return;
    }
    const cleanCode = otpInput.replace(/\D/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setOtpMessage('Please enter the 6-digit SMS OTP code.');
      return;
    }
    setOtpVerifyingBusy(true);
    try {
      const res = await verifyRealPhoneOtp({
        confirmationResult: otpConfirmRef.current,
        otpCode: cleanCode,
        phoneE164: otpE164Ref.current,
      });
      if (!res.ok) {
        setOtpVerified(false);
        setOtpMessage(res.error || 'Incorrect 6-digit SMS OTP code.');
        return;
      }
      if (res.user) {
        const cleanPartnerName = (
          fullName.trim() ||
          eatsShopName.trim() ||
          martShopName.trim() ||
          mktShopName.trim() ||
          ''
        ).trim();
        const formattedMobile =
          otpE164Ref.current ||
          (mobile.trim().startsWith('+')
            ? mobile.trim()
            : `${selectedCountry?.dialCode || '+971'} ${normalizeLocalDigits(mobile, selectedCountry)}`);
        const cleanPartnerEmail = email.trim().toLowerCase();
        const resolvedPartnerName =
          cleanPartnerName ||
          (cleanPartnerEmail ? cleanPartnerEmail.split('@')[0] : '') ||
          `Partner ${formattedMobile.replace(/\D/g, '').slice(-4) || 'User'}`;
        void syncAuthenticatedUserDoc(res.user, 'partner', {
          name: resolvedPartnerName,
          fullName: resolvedPartnerName,
          mobileNumber: formattedMobile,
          ...(cleanPartnerEmail ? { email: cleanPartnerEmail } : {}),
          country: activeCountryCode.toUpperCase() === 'AE' ? 'UAE' : activeCountryName,
          countryCode: activeCountryCode,
          currency: selectedCountry?.currency || 'AED',
          serviceId: sid,
          status: 'approved',
          profileCompleted: true,
        }).catch((err) => {
          console.warn('[PartnerProfileRegistration] Firestore users sync warning:', err);
        });
      }
      setOtpVerified(true);
      setOtpMessage('Mobile Number SMS OTP Verified ✓');
    } finally {
      setOtpVerifyingBusy(false);
    }
  };

  const handleToggleHomeService = (item: string) => {
    setHomeServiceLimitError(null);
    if (homeSelectedServices.includes(item)) {
      setHomeSelectedServices((prev) => prev.filter((x) => x !== item));
      return;
    }
    if (homeSelectedServices.length >= 3) {
      setHomeServiceLimitError('Max 3 Services Select Kar Sakte Hain');
      return;
    }
    setHomeSelectedServices((prev) => [...prev, item]);
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const isDlExpired = Boolean(dlExpiry && dlExpiry < todayIso);
  const isIdExpired = Boolean(idExpiry && idExpiry < todayIso);

  // Strict Service-Wise Mandatory Checklist
  const missingMandatoryItems = useMemo(() => {
    const missing: string[] = [];

    // Common Account + OTP
    if (!selectedCountry) missing.push('Country selection');
    if (!district.trim()) missing.push('District / Zila');
    if (!city.trim()) missing.push('City / Tehsil');
    if (sid !== 'eats' && sid !== 'mart' && sid !== 'marketplace' && !fullName.trim()) {
      missing.push('Full Name');
    } else if ((sid === 'eats' || sid === 'mart' || sid === 'marketplace') && !fullName.trim()) {
      missing.push('Owner / Partner Name');
    }
    if (!email.trim() || !email.includes('@')) missing.push('Valid Email Address');
    if (normalizeLocalDigits(mobile, selectedCountry).length < 7) missing.push('Mobile Number');
    if (normalizeLocalDigits(effectiveWhatsappRaw, effectiveWhatsappCountry).length < 7) {
      missing.push('WhatsApp Number');
    }
    if (password.length < 6) missing.push('Password (min 6 characters)');
    if (password !== confirmPassword) missing.push('Confirm Password must match');

    // Common Documents (Passport Photo omitted; Driving License / Visa omitted for Home Services, SPA Center, Eats, Mart & Delivery non-motorized/scooter; Selfie with ID omitted for Home Services, SPA Center, Eats, Mart, Smart Drive, Taxi & Delivery)
    if (!profilePhoto.url) missing.push('Profile Photo');
    if (!idNumber.trim()) missing.push('ID / CNIC Number');
    if (!idExpiry) missing.push('ID / CNIC Expiry Date');
    if (isIdExpired) missing.push('ID / CNIC is expired');
    if (!idFrontPhoto.url) missing.push('ID Front Photo');
    if (!idBackPhoto.url) missing.push('ID Back Photo');
    const requiresCommonDrivingLicense =
      sid !== 'homeservices' &&
      sid !== 'spa' &&
      sid !== 'eats' &&
      sid !== 'mart' &&
      !(sid === 'delivery' && !deliveryRequiresPlateAndLicense);
    if (
      requiresCommonDrivingLicense &&
      !drivingLicenseOrVisaPhoto.url &&
      !dlFrontPhoto.url &&
      !(sid === 'delivery' && deliveryDlPhoto.url)
    ) {
      missing.push('Driving License / Visa Photo');
    }
    if (
      sid !== 'homeservices' &&
      sid !== 'spa' &&
      sid !== 'eats' &&
      sid !== 'mart' &&
      sid !== 'drive' &&
      sid !== 'taxi' &&
      sid !== 'delivery' &&
      !selfiePhoto.url
    ) {
      missing.push('Selfie with ID');
    }

    // Bank Account / IBAN (YES/NO toggle when enabled for this service, otherwise mandatory)
    if (showBankYesNoToggle) {
      if (hasBankAccount === null) {
        missing.push(at.pleaseSelectYesNoBank);
      } else if (hasBankAccount === true) {
        if (!bankName.trim()) missing.push(at.bankNameLabel);
        if (!accountHolderName.trim()) missing.push(at.accountHolderLabel);
        if (!iban.trim()) missing.push(at.accountIbanLabel);
      }
    } else {
      if (!bankName.trim()) missing.push('Bank Name');
      if (!accountHolderName.trim()) missing.push('Bank Account Holder Name');
      if (!iban.trim()) missing.push('Bank Account / IBAN');
    }

    // Service-Wise Only
    if (sid === 'taxi') {
      if (!taxiVehicleType) missing.push('Taxi Vehicle Type (Select 1. Car or 2. Bike)');
      if (!dlFrontPhoto.url) missing.push('Driving License Front Photo');
      if (!dlBackPhoto.url) missing.push('Driving License Back Photo');
      if (!dlExpiry) missing.push('Driving License Expiry Date');
      if (isDlExpired) missing.push('Driving License is expired (renew before submitting)');
      if (!mulkiyaFront.url) missing.push('Vehicle Registration Card / Mulkiya Photo');
      if (!carFrontPhoto.url) missing.push('Vehicle Front Photo');
      if (!carBackPhoto.url) missing.push('Vehicle Back Photo');
      if (!carInsidePhoto.url) missing.push('Vehicle Inside Photo');
      if (!plateNumber.trim()) missing.push('Vehicle Number Plate Number');
    } else if (sid === 'drive') {
      if (!dlFrontPhoto.url) missing.push('Driving License Photo');
      if (!dlExpiry) missing.push('Driving License Expiry Date');
      if (isDlExpired) missing.push('Driving License is expired');
      if (!driveVehicleType) missing.push('Vehicle Selection (Select 1 Vehicle)');
      if (!mulkiyaFront.url) missing.push('Vehicle Registration / Mulkiya Photo');
      if (!carFrontPhoto.url) missing.push('Vehicle Front Photo');
      if (!carBackPhoto.url) missing.push('Vehicle Back Photo');
      if (!carInsidePhoto.url) missing.push('Vehicle Inside Photo');
    } else if (sid === 'eats') {
      if (!eatsShopName.trim()) missing.push('Shop Name');
      if (!eatsShopLicense.url) missing.push('Shop License Photo');
      if (!eatsOutside1.url) missing.push('Shop Outside Photo 1');
      if (!eatsOutside2.url) missing.push('Shop Outside Photo 2');
      if (!eatsInside1.url) missing.push('Shop Inside Photo 1');
      if (!eatsInside2.url) missing.push('Shop Inside Photo 2');
      if (!fullAddress.trim()) missing.push('Shop Full Address');
      if (!mapPinConfirmed) missing.push('Shop Location Map Pin');
    } else if (sid === 'mart') {
      if (!martTradeLicense.url) missing.push('Trade License / Shop License Photo');
      if (!martOutsidePhoto.url) missing.push('Shop Outside Photo');
      if (!martInsidePhoto.url) missing.push('Shop Inside Photo');
    } else if (sid === 'homeservices') {
      if (!fullAddress.trim()) missing.push('Full Address');
      if (!mapPinConfirmed) missing.push('Location Map Pin');
      if (!homeExperience.trim()) missing.push('Experience ("Apna Experience Likhen")');
      if (homeSelectedServices.length < 1) {
        missing.push('Select at least 1 Service (Max 3)');
      }
      if (homeSelectedServices.includes('Other') && !homeOtherService.trim()) {
        missing.push('Enter Other Service Name');
      }
    } else if (sid === 'spa') {
      if (!spaTradeLicense.url) missing.push('Spa / Salon Trade License Photo');
      if (!spaInside1.url) missing.push('Spa Inside Photo 1');
      if (!spaInside2.url) missing.push('Spa Inside Photo 2');
      if (!spaInside3.url) missing.push('Spa Inside Photo 3');
      if (!spaInside4.url) missing.push('Spa Inside Photo 4');
      if (!spaOutside1.url) missing.push('Spa Outside Photo 1');
      if (!spaOutside2.url) missing.push('Spa Outside Photo 2');
    } else if (sid === 'marketplace') {
      if (!mktShopName.trim()) missing.push('Seller / Shop Name');
      if (!mktTradeLicense.url) missing.push('Trade License / Seller ID Photo');
      if (!mktOutsidePhoto.url) missing.push('Shop / Storefront Photo');
      if (!mktInsidePhoto.url) missing.push('Shop / Warehouse Inside Photo');
    } else if (sid === 'delivery') {
      if (isDeliveryPlateAndLicenseRequired(deliveryVehicleType)) {
        if (!plateNumber.trim()) missing.push('Plate Number Required');
        if (!deliveryDlNumber.trim()) missing.push('License Number Required');
      }
      if (!fullAddress.trim()) missing.push('Base Working Area / Street Address');
      if (!area.trim()) missing.push('Area Name');
      if (!mapPinConfirmed) missing.push('Rider Stand / Active Area Pin');
    }

    return missing;
  }, [
    selectedCountry,
    district,
    city,
    area,
    sid,
    fullName,
    email,
    mobile,
    whatsappNumber,
    whatsappSameAsMobile,
    effectiveWhatsappRaw,
    effectiveWhatsappCountry,
    otpVerified,
    password,
    confirmPassword,
    idNumber,
    idExpiry,
    isIdExpired,
    profilePhoto.url,
    idFrontPhoto.url,
    idBackPhoto.url,
    drivingLicenseOrVisaPhoto.url,
    selfiePhoto.url,
    showBankYesNoToggle,
    hasBankAccount,
    bankName,
    accountHolderName,
    iban,
    dlFrontPhoto.url,
    dlBackPhoto.url,
    dlExpiry,
    isDlExpired,
    mulkiyaFront.url,
    carFrontPhoto.url,
    carBackPhoto.url,
    carInsidePhoto.url,
    plateNumber,
    taxiVehicleType,
    driveVehicleType,
    eatsShopName,
    eatsShopLicense.url,
    eatsOutside1.url,
    eatsOutside2.url,
    eatsInside1.url,
    eatsInside2.url,
    fullAddress,
    mapPinConfirmed,
    martTradeLicense.url,
    martOutsidePhoto.url,
    martInsidePhoto.url,
    homeExperience,
    homeSelectedServices,
    homeOtherService,
    spaTradeLicense.url,
    spaInside1.url,
    spaInside2.url,
    spaInside3.url,
    spaInside4.url,
    spaOutside1.url,
    spaOutside2.url,
    mktShopName,
    mktTradeLicense.url,
    mktOutsidePhoto.url,
    mktInsidePhoto.url,
    deliveryVehicleType,
    deliveryRequiresPlateAndLicense,
    deliveryDlNumber,
    deliveryDlPhoto.url,
  ]);

  const workingAreas: WorkingAreaItem[] = useMemo(() => {
    const cityTrim = city.trim();
    const areaTrim = area.trim();
    if (!cityTrim && !areaTrim) return [];
    return [
      {
        name: areaTrim || cityTrim || 'Main Area',
        lat: mapPin.lat,
        lng: mapPin.lng,
      },
    ];
  }, [city, area, mapPin.lat, mapPin.lng]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    if (missingMandatoryItems.length > 0) {
      const deliveryMissingSpecifics =
        sid === 'delivery'
          ? missingMandatoryItems.filter(
              (item) => item === 'Plate Number Required' || item === 'License Number Required'
            )
          : [];
      setSubmitAttemptError(
        deliveryMissingSpecifics.length > 0
          ? deliveryMissingSpecifics.join(' / ')
          : 'Please upload required document'
      );
      return;
    }
    setSubmitAttemptError(null);
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitSuccess(false);

    const displayName =
      sid === 'eats'
        ? eatsShopName.trim() || fullName.trim()
        : sid === 'mart'
          ? martShopName.trim() || fullName.trim()
          : sid === 'marketplace'
            ? mktShopName.trim() || fullName.trim()
            : fullName.trim();

    const resolvedDlOrVisa = drivingLicenseOrVisaPhoto.url
      ? drivingLicenseOrVisaPhoto
      : sid === 'delivery' && deliveryDlPhoto.url
        ? deliveryDlPhoto
        : dlFrontPhoto.url
          ? dlFrontPhoto
          : EMPTY_ASSET;

    const registrationProfile: PartnerRegistrationProfile = {
      businessName: displayName,
      shopAddress: fullAddress.trim(),
      fullAddress: fullAddress.trim(),
      profilePhoto,
      selfiePhoto:
        sid === 'homeservices' ||
        sid === 'spa' ||
        sid === 'eats' ||
        sid === 'mart' ||
        sid === 'drive' ||
        sid === 'taxi' ||
        sid === 'delivery'
          ? EMPTY_ASSET
          : selfiePhoto,
      drivingLicenseOrVisaPhoto:
        sid === 'homeservices' ||
        sid === 'spa' ||
        sid === 'eats' ||
        sid === 'mart' ||
        (sid === 'delivery' && !deliveryRequiresPlateAndLicense)
          ? EMPTY_ASSET
          : resolvedDlOrVisa,
      email: email.trim().toLowerCase(),
      whatsappNumber: `${effectiveWhatsappCountry?.dialCode || selectedCountry?.dialCode || '+971'} ${normalizeLocalDigits(effectiveWhatsappRaw, effectiveWhatsappCountry)}`,
      countryCode: activeCountryCode,
      countryName: activeCountryName,
      district: district.trim(),
      city: city.trim(),
      area: area.trim() || fullAddress.trim(),
      mapPin,
      liveLocation,
      otpVerified,
      idNumber: idNumber.trim(),
      idExpiryDate: idExpiry,
      idFrontPhoto,
      idBackPhoto,
      tradeLicensePhoto:
        sid === 'eats'
          ? eatsShopLicense
          : sid === 'mart'
            ? martTradeLicense
            : sid === 'spa'
              ? spaTradeLicense
              : sid === 'marketplace'
                ? mktTradeLicense
                : undefined,
      defaultPayoutMethod: payoutMethod,
      ...(referralCodeInput.trim()
        ? { referralCode: referralCodeInput.trim().toUpperCase() }
        : {}),
      hasBankAccount: showBankYesNoToggle ? Boolean(hasBankAccount) : true,
      bankDetails:
        showBankYesNoToggle && hasBankAccount === false
          ? {
              bankName: '',
              accountHolderName: '',
              accountNumber: '',
              iban: '',
              branchName: '',
            }
          : {
              bankName: bankName.trim() || bankingConfig.defaultBank,
              accountHolderName: accountHolderName.trim(),
              accountNumber: iban.trim(),
              iban: iban.trim(),
              ...(branchName.trim() ? { branchName: branchName.trim() } : {}),
            },
      taxiDetails:
        sid === 'taxi'
          ? {
              drivingLicenseNumber: dlNumber.trim() || plateNumber.trim() || 'DL-VERIFIED',
              drivingLicenseExpiryDate: dlExpiry,
              drivingLicenseFrontPhoto: dlFrontPhoto,
              drivingLicenseBackPhoto: dlBackPhoto,
              mulkiyaFrontPhoto: mulkiyaFront,
              mulkiyaBackPhoto: mulkiyaBack.url ? mulkiyaBack : EMPTY_ASSET,
              carModel: taxiVehicleType || 'Car',
              carYear: String(new Date().getFullYear()),
              carColor: 'Standard',
              plateNumber: plateNumber.trim(),
              vehiclePhotos: {
                front: carFrontPhoto,
                back: carBackPhoto,
                left: carFrontPhoto,
                right: carBackPhoto,
                inside: carInsidePhoto,
              },
              taxiMeterDetails: {
                meterNumber: plateNumber.trim() || 'MTR-01',
                meterType: 'Digital RTA / Municipal',
                calibrated: true,
              },
            }
          : undefined,
      driveDetails:
        sid === 'drive'
          ? {
              selfiePhotos: [],
              drivingLicenseNumber: dlNumber.trim() || plateNumber.trim() || 'DL-VERIFIED',
              drivingLicenseExpiryDate: dlExpiry,
              drivingLicenseFrontPhoto: dlFrontPhoto,
              drivingLicenseBackPhoto: dlBackPhoto.url ? dlBackPhoto : EMPTY_ASSET,
              vehicleType: driveVehicleType,
              vehiclePhotos: {
                front: carFrontPhoto,
                back: carBackPhoto,
                inside: carInsidePhoto,
              },
              carModel: driveVehicleType,
              carColor: 'Standard',
              plateNumber: plateNumber.trim(),
              carYear: String(new Date().getFullYear()),
              mulkiyaFrontPhoto: mulkiyaFront,
              mulkiyaBackPhoto: mulkiyaBack.url ? mulkiyaBack : EMPTY_ASSET,
              selfieWithCarPhoto: EMPTY_ASSET,
              drivingCityArea: city.trim() || district.trim() || '',
              vehicleCategory: 'Economy',
            }
          : undefined,
      eatsDetails:
        sid === 'eats'
          ? {
              restaurantName: eatsShopName.trim(),
              logo: eatsOutside1,
              frontPhoto: eatsOutside1,
              kitchenPhoto: eatsInside1,
              shopOutsidePhotos: [eatsOutside1, eatsOutside2],
              shopInsidePhotos: [eatsInside1, eatsInside2],
              photos: [eatsOutside1, eatsOutside2, eatsInside1, eatsInside2],
              tradeLicenseNumber: idNumber.trim(),
              tradeLicenseExpiryDate: idExpiry,
              tradeLicensePhoto: eatsShopLicense,
              menuList: [],
              openTime: '09:00',
              closeTime: '23:00',
              deliveryAvailable: 'Yes',
              deliveryRadiusKm: 15,
              address: fullAddress.trim(),
            }
          : undefined,
      martDetails:
        sid === 'mart'
          ? {
              storeName: martShopName.trim() || displayName,
              logo: martOutsidePhoto,
              storeFrontPhoto: martOutsidePhoto,
              storeInsidePhoto: martInsidePhoto,
              photos: [martOutsidePhoto, martInsidePhoto],
              tradeLicenseNumber: idNumber.trim(),
              tradeLicenseExpiryDate: idExpiry,
              tradeLicensePhoto: martTradeLicense,
              address: area.trim() || city.trim(),
              openTime: '08:00',
              closeTime: '23:00',
              categories: ['Grocery'],
              deliveryType: 'Delivery Available',
            }
          : undefined,
      homeServiceDetails:
        sid === 'homeservices'
          ? {
              skills: homeSelectedServices.map((s) =>
                s === 'Other' ? homeOtherService.trim() || 'Other' : s
              ),
              experienceYears: '1+',
              experienceText: homeExperience.trim(),
              personalPhoto: profilePhoto,
              workPhotos: [],
              toolsPhoto: EMPTY_ASSET,
              workingAreas,
              serviceAreaCity: city.trim(),
              visitCharge: 50,
              perHourCharge: 90,
            }
          : undefined,
      spaDetails:
        sid === 'spa'
          ? {
              spaName: displayName,
              photos: [spaInside1, spaInside2, spaInside3, spaInside4, spaOutside1, spaOutside2],
              insidePhotos: [spaInside1, spaInside2, spaInside3, spaInside4],
              outsidePhotos: [spaOutside1, spaOutside2],
              tradeLicenseNumber: idNumber.trim(),
              tradeLicenseExpiryDate: idExpiry,
              tradeLicensePhoto: spaTradeLicense,
              address: area.trim() || city.trim(),
              openTime: '10:00',
              closeTime: '22:00',
              servicesOffered: ['Facial', 'Massage'],
              customServices: [],
              staffList: [
                {
                  id: `staff-${Date.now()}`,
                  name: fullName.trim() || 'Primary Staff',
                  photo: profilePhoto,
                  service: 'Spa Specialist',
                  timing: '10:00 - 22:00',
                },
              ],
              genderType: 'Both',
            }
          : undefined,
      marketplaceDetails:
        sid === 'marketplace'
          ? {
              shopName: mktShopName.trim() || displayName,
              logo: mktOutsidePhoto,
              photos: [mktOutsidePhoto, mktInsidePhoto],
              tradeLicenseNumber: idNumber.trim(),
              tradeLicenseExpiryDate: idExpiry,
              tradeLicensePhoto: mktTradeLicense,
              categories: ['Electronics', 'General'],
              shopAddress: area.trim() || city.trim(),
              homeAddress: area.trim() || city.trim(),
              returnAccepted: true,
              returnDays: 7,
              initialProducts: [],
            }
          : undefined,
      deliveryDetails:
        sid === 'delivery'
          ? {
              vehicleType: deliveryVehicleType,
              plateNumber: isDeliveryPlateAndLicenseRequired(deliveryVehicleType)
                ? plateNumber.trim() || undefined
                : undefined,
              drivingLicenseNumber: isDeliveryPlateAndLicenseRequired(deliveryVehicleType)
                ? deliveryDlNumber.trim() || undefined
                : undefined,
              drivingLicenseExpiryDate: isDeliveryPlateAndLicenseRequired(deliveryVehicleType)
                ? dlExpiry || undefined
                : undefined,
              drivingLicenseFrontPhoto: isDeliveryPlateAndLicenseRequired(deliveryVehicleType)
                ? deliveryDlPhoto.url
                  ? deliveryDlPhoto
                  : undefined
                : undefined,
              bikePapersPhoto: isDeliveryPlateAndLicenseRequired(deliveryVehicleType)
                ? deliveryBikePapersPhoto.url
                  ? deliveryBikePapersPhoto
                  : undefined
                : undefined,
              deliveryCityArea: area.trim() || city.trim() || fullAddress.trim(),
            }
          : undefined,
    };

    let slowTimer: number | undefined;
    try {
      const outcome = await Promise.race([
        Promise.resolve(
          onSubmitted({
            name: displayName,
            mobile: normalizeLocalDigits(mobile, selectedCountry),
            whatsappNumber: registrationProfile.whatsappNumber,
            password,
            photoUrl: profilePhoto.firebaseUrl || profilePhoto.url || selfiePhoto.url || idFrontPhoto.url,
            photoFilePath: profilePhoto.storagePath || profilePhoto.filePath || selfiePhoto.filePath || idFrontPhoto.filePath,
            registrationProfile,
          })
        ),
        new Promise<false>((resolve) => {
          slowTimer = window.setTimeout(() => {
            setSubmitAttemptError(SLOW_NETWORK_UPLOAD_ERROR);
            resolve(false);
          }, 15000);
        }),
      ]);
      if (outcome !== false) {
        setSubmitSuccess(true);
      }
    } catch (err) {
      setSubmitAttemptError(
        err instanceof Error
          ? err.message
          : 'Unable to create partner account. Please check your details and try again.'
      );
    } finally {
      if (slowTimer !== undefined) {
        window.clearTimeout(slowTimer);
      }
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const docSectionTitle =
    sid === 'taxi'
      ? 'TAXI SERVICE Documents'
      : sid === 'drive'
        ? 'SMART DRIVE Documents'
        : sid === 'eats'
          ? 'EATS Restaurant / Shop Documents'
          : sid === 'mart'
            ? 'MART Shop Partner Documents'
            : sid === 'homeservices'
              ? 'HOME SERVICE Technician Documents'
              : sid === 'spa'
                ? 'SPA CENTER Documents'
                : sid === 'marketplace'
                  ? 'MARKETPLACE Seller / Store Documents'
                  : sid === 'delivery'
                    ? 'DELIVERY BOY RIDER & BIKE DETAILS'
                    : `${service.title} Documents`;

  return (
    <form className="space-y-4 text-left" autoComplete="off" onSubmit={handleSubmit}>
      {/* Top 3-Step Progress Banner */}
      <div className="rounded-xl bg-slate-950 text-white p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Partner Verification Progress
            </div>
            <div className="text-sm font-extrabold text-white">
              Step 2 of 3 - Documents ({service.title})
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
              missingMandatoryItems.length === 0
                ? 'bg-emerald-500 text-white'
                : 'bg-[#FACC15] text-black'
            }`}
          >
            {missingMandatoryItems.length === 0
              ? 'All Documents Ready ✓'
              : `${missingMandatoryItems.length} Required Left`}
          </span>
        </div>

        {autoVerifyForService && (
          <div className="rounded-lg bg-emerald-950/80 border border-emerald-500/50 px-2.5 py-1.5 text-[11px] text-emerald-200 font-semibold flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px] text-emerald-400 shrink-0">
              verified_user
            </span>
            <span>
              AUTO VERIFY is ON — Clear &amp; valid documents will be Auto Verified instantly with no manual wait.
            </span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold">
          <div className="rounded-lg px-2 py-1.5 bg-slate-800 text-emerald-300 flex items-center justify-between">
            <span>1. Account &amp; OTP</span>
            <span>{otpVerified ? '✓' : '•'}</span>
          </div>
          <div className="rounded-lg px-2 py-1.5 bg-[#FACC15] text-black font-extrabold flex items-center justify-between">
            <span>Step 2 of 3 - Documents</span>
            <span>{missingMandatoryItems.length === 0 ? '✓' : '…'}</span>
          </div>
          <div
            className={`rounded-lg px-2 py-1.5 bg-slate-800 flex items-center justify-between ${
              (
                showBankYesNoToggle
                  ? hasBankAccount === false ||
                    (hasBankAccount === true &&
                      Boolean(bankName.trim() && accountHolderName.trim() && iban.trim()))
                  : Boolean(bankName.trim() && accountHolderName.trim() && iban.trim())
              )
                ? 'text-emerald-300'
                : 'text-slate-300'
            }`}
          >
            <span>3. Bank &amp; Submit</span>
            <span>
              {(
                showBankYesNoToggle
                  ? hasBankAccount === false ||
                    (hasBankAccount === true &&
                      Boolean(bankName.trim() && accountHolderName.trim() && iban.trim()))
                  : Boolean(bankName.trim() && accountHolderName.trim() && iban.trim())
              )
                ? '✓'
                : '•'}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 1: COMMON ACCOUNT & OTP VERIFICATION */}
      <div className="rounded-xl bg-[#FFFFFF] border border-[#E0E0E0] p-3.5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="text-xs font-extrabold uppercase tracking-wide text-[#000000]">
            Common Mandatory Account &amp; OTP (All Partners)
          </div>
          <span className="text-[10px] font-bold text-rose-600">* Required</span>
        </div>

        {/* 3-LEVEL MANDATORY LOCATION HIERARCHY: Country -> District / Zila -> City / Tehsil */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              Country *
            </label>
            <select
              aria-label="Country *"
              value={selectedCountry?.code ?? ''}
              onChange={(e) => {
                const next = findCountryByCode(e.target.value);
                setDistrict('');
                setCity('');
                setArea('');
                setMapPinConfirmed(false);
                setMobile('');
                setOtpVerified(false);
                setOtpCodeSent(null);
                setOtpInput('');
                setOtpMessage(null);
                if (next) {
                  onSelectCountry(next);
                  setMapPin(getDefaultCoordsForCountry(next.code, next.name));
                }
              }}
              className={LIGHT_INPUT_CLS}
            >
              <option value="">Select Country</option>
              <optgroup label="Featured Countries">
                {(['PK', 'AE', 'IN', 'BD', 'SA'] as const).map((code) => {
                  const item = findCountryByCode(code);
                  if (!item) return null;
                  return (
                    <option key={`feat-${item.code}`} value={item.code}>
                      {item.flag} {item.code === 'AE' ? 'UAE (United Arab Emirates)' : item.name} ({item.currency}) {item.dialCode}
                    </option>
                  );
                })}
              </optgroup>
              <optgroup label="All Countries">
                {ALL_COUNTRIES.filter(
                  (c) => !['PK', 'AE', 'IN', 'BD', 'SA'].includes(c.code)
                ).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.name} ({c.currency}) {c.dialCode}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              District / Zila *
            </label>
            <select
              aria-label="District / Zila *"
              value={district}
              disabled={!selectedCountry}
              onChange={(e) => {
                const nextDistrict = e.target.value;
                setDistrict(nextDistrict);
                setCity('');
                setArea('');
                setMapPinConfirmed(false);
                setMapPin(getDistrictCoords(activeCountryCode, nextDistrict, activeCountryName));
              }}
              className={LIGHT_INPUT_CLS}
            >
              <option value="">
                {!selectedCountry
                  ? 'Select Country First'
                  : isUae
                    ? 'Select Emirate / District *'
                    : 'Select District / Zila *'}
              </option>
              {countryDistricts.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              City / Tehsil *
            </label>
            <select
              aria-label="City / Tehsil *"
              value={city}
              disabled={!district}
              onChange={(e) => setCity(e.target.value)}
              className={LIGHT_INPUT_CLS}
            >
              <option value="">
                {!district ? 'Select District First' : 'Select City / Tehsil *'}
              </option>
              {districtCities.map((cName) => (
                <option key={cName} value={cName}>
                  {cName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[#333333] mb-1">
            {sid === 'homeservices' ? 'Name *' : 'Full Name *'}
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Enter full legal name"
            className={LIGHT_INPUT_CLS}
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[#333333] mb-1">
            Referral Code (Optional)
          </label>
          <input
            type="text"
            value={referralCodeInput}
            onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
            placeholder="Enter Friend or Partner Referral Code (Optional)"
            className={`${LIGHT_INPUT_CLS} font-mono uppercase`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              Email Address *
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setSubmitAttemptError(null);
              }}
              placeholder="partner@example.com"
              className={LIGHT_INPUT_CLS}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              Mobile Number (OTP Required) *
            </label>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 flex items-center bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-1.5">
                <CountrySelector
                  selectedCountry={selectedCountry}
                    onSelect={(next) => {
                    setDistrict('');
                    setCity('');
                    setArea('');
                    setMapPinConfirmed(false);
                    setMobile('');
                    setOtpVerified(false);
                    setOtpCodeSent(null);
                    otpConfirmRef.current = null;
                    otpE164Ref.current = '';
                    clearRecaptchaVerifier();
                    setOtpInput('');
                    setOtpMessage(null);
                    onSelectCountry(next);
                    setMapPin(getDefaultCoordsForCountry(next.code, next.name));
                  }}
                  variant="partner"
                  theme="light"
                  renderTrigger={({ open, country }) => (
                    <button
                      type="button"
                      onClick={open}
                      aria-label="Select Country Code"
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-slate-200/70 text-xs font-bold text-slate-800 border-r border-slate-300 shrink-0 cursor-pointer transition-colors"
                    >
                      <span>{country.flag}</span>
                      <span>{country.dialCode}</span>
                      <span className="material-symbols-outlined text-[14px] text-slate-600">
                        expand_more
                      </span>
                    </button>
                  )}
                />
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value);
                    setOtpVerified(false);
                    setOtpCodeSent(null);
                    otpConfirmRef.current = null;
                    clearRecaptchaVerifier();
                    setSubmitAttemptError(null);
                  }}
                  placeholder="Enter Mobile Number"
                  className="w-full bg-transparent px-2 py-2 text-xs text-black placeholder:text-[#9CA3AF] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={otpSendingBusy}
                className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-60"
              >
                {otpSendingBusy ? 'Sending...' : otpCodeSent ? 'Resend OTP' : 'Send OTP'}
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="block text-[11px] font-bold text-[#333333]">
                WhatsApp Number (Automatic New Order Alerts) *
              </label>
              <button
                type="button"
                onClick={() => {
                  const nextSame = !whatsappSameAsMobile;
                  setWhatsappSameAsMobile(nextSame);
                  if (nextSame) {
                    setWhatsappNumber(mobile);
                    setWhatsappCountry(selectedCountry);
                  } else if (!whatsappNumber.trim() && mobile.trim()) {
                    setWhatsappNumber(mobile);
                    setWhatsappCountry(selectedCountry);
                  }
                  setSubmitAttemptError(null);
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold cursor-pointer transition-colors ${
                  whatsappSameAsMobile
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                    : 'bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                <span className="material-symbols-outlined text-[13px]">
                  {whatsappSameAsMobile ? 'check_box' : 'check_box_outline_blank'}
                </span>
                <span>Same as Mobile Number</span>
              </button>
            </div>
            <div className="flex items-center bg-[#F5F5F5] border border-[#E0E0E0] rounded-xl px-1.5">
              <CountrySelector
                selectedCountry={effectiveWhatsappCountry}
                onSelect={(next) => {
                  setWhatsappSameAsMobile(false);
                  setWhatsappCountry(next);
                  setSubmitAttemptError(null);
                }}
                variant="partner"
                theme="light"
                renderTrigger={({ open, country }) => (
                  <button
                    type="button"
                    onClick={open}
                    aria-label="Select WhatsApp Country Code"
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-slate-200/70 text-xs font-bold text-slate-800 border-r border-slate-300 shrink-0 cursor-pointer transition-colors"
                  >
                    <span>{country.flag}</span>
                    <span>{country.dialCode}</span>
                    <span className="material-symbols-outlined text-[14px] text-slate-600">
                      expand_more
                    </span>
                  </button>
                )}
              />
              <input
                type="tel"
                value={effectiveWhatsappRaw}
                onChange={(e) => {
                  setWhatsappSameAsMobile(false);
                  setWhatsappNumber(e.target.value);
                  if (!whatsappCountry) setWhatsappCountry(selectedCountry);
                  setSubmitAttemptError(null);
                }}
                placeholder="Enter WhatsApp Number for automatic order alerts"
                className="w-full bg-transparent px-2 py-2 text-xs text-black placeholder:text-[#9CA3AF] focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[10px] font-medium text-emerald-700">
              Every new order is automatically sent to this WhatsApp number — no manual setting required.
            </p>
          </div>
        </div>

        {/* OTP Verification Box */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-900">
              Mobile SMS OTP Verification (Optional)
            </span>
            {otpVerified ? (
              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">
                OTP Verified ✓
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                Optional
              </span>
            )}
          </div>
          <div id="partner-reg-otp-recaptcha" className="flex justify-center" />
          {!otpVerified && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit SMS OTP"
                className="flex-1 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-black font-mono tracking-widest"
              />
              <button
                type="button"
                onClick={handleVerifyOtp}
                disabled={otpVerifyingBusy}
                className="min-h-[32px] px-3 rounded-lg bg-[#FACC15] hover:bg-[#EAB308] text-black text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {otpVerifyingBusy ? 'Verifying...' : 'Verify OTP'}
              </button>
            </div>
          )}
          {otpMessage && (
            <div
              className={`text-[11px] font-bold ${
                otpVerified ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {otpMessage}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              Password *
            </label>
            <div className="relative">
              <input
                type="text"
                name={`sc-partner-reg-secret-${sid}`}
                autoComplete="off"
                aria-autocomplete="none"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setSubmitAttemptError(null);
                }}
                placeholder="Min 6 characters"
                className={`${LIGHT_INPUT_CLS} pr-9 ${!showPassword ? 'sc-secret-mask' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#000000] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
            {password.length > 0 && password.length < 6 && (
              <div className="text-[10px] font-bold text-rose-700 mt-1">
                Password must be at least 6 characters.
              </div>
            )}
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              Confirm Password *
            </label>
            <div className="relative">
              <input
                type="text"
                name={`sc-partner-reg-confirm-secret-${sid}`}
                autoComplete="off"
                aria-autocomplete="none"
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-form-type="other"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setSubmitAttemptError(null);
                }}
                placeholder="Re-enter password"
                className={`${LIGHT_INPUT_CLS} pr-9 ${!showConfirmPassword ? 'sc-secret-mask' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#333333] hover:text-[#000000] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[17px]">
                  {showConfirmPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
            {confirmPassword.length > 0 && password !== confirmPassword && (
              <div className="text-[10px] font-bold text-rose-700 mt-1">
                Passwords do not match.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: COMMON MANDATORY IDENTITY & SELFIE (ALL PARTNERS) */}
      <div className="rounded-xl bg-[#FFFFFF] border border-[#E0E0E0] p-3.5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wide text-[#000000]">
              Step 2 of 3 - Documents · Common Mandatory KYC
            </div>
            <div className="text-[10px] text-slate-600">
              {sid === 'homeservices' ||
              sid === 'spa' ||
              sid === 'eats' ||
              sid === 'mart' ||
              (sid === 'delivery' && !deliveryRequiresPlateAndLicense)
                ? 'Required KYC Photos: Profile Photo, ID Front & Back (JPG/PNG, Max 5MB)'
                : sid === 'drive' || sid === 'taxi' || sid === 'delivery'
                  ? 'Required KYC Photos: Profile Photo, ID Front & Back & Driving License / Visa (JPG/PNG, Max 5MB)'
                  : 'Required KYC Photos: Profile Photo, ID Front & Back, Driving License / Visa & Selfie with ID (JPG/PNG, Max 5MB)'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              ID / CNIC Number *
            </label>
            <input
              type="text"
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              placeholder={isUae ? '784-XXXX-XXXXXXX-X' : 'XXXXX-XXXXXXX-X'}
              className={LIGHT_INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#333333] mb-1">
              ID Expiry Date *
            </label>
            <input
              type="date"
              value={idExpiry}
              onChange={(e) => setIdExpiry(e.target.value)}
              className={LIGHT_INPUT_CLS}
            />
            {isIdExpired && (
              <div className="text-[10px] font-bold text-rose-700 mt-1">
                ID / CNIC is expired.
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <UploadTile
            label="1. Profile Photo"
            docKey="profile_photo"
            documentName="profile_photo.jpg"
            partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
            asset={profilePhoto}
            serviceId={sid}
            cameraFacing="user"
            onChange={setProfilePhoto}
            onZoom={(title, asset) => setZoomAsset({ title, asset })}
            onClear={() => setProfilePhoto(EMPTY_ASSET)}
            onOpenCamera={(title, facing, cb) =>
              setCameraModal({ title, facing, onDone: cb })
            }
          />
          <UploadTile
            label="2. ID Front Photo"
            docKey="emirates_id_front"
            documentName="emirates_id_front.jpg"
            partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
            asset={idFrontPhoto}
            serviceId={sid}
            onChange={setIdFrontPhoto}
            onZoom={(title, asset) => setZoomAsset({ title, asset })}
            onClear={() => setIdFrontPhoto(EMPTY_ASSET)}
            onOpenCamera={(title, facing, cb) =>
              setCameraModal({ title, facing, onDone: cb })
            }
          />
          <UploadTile
            label="3. ID Back Photo"
            docKey="emirates_id_back"
            documentName="emirates_id_back.jpg"
            partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
            asset={idBackPhoto}
            serviceId={sid}
            onChange={setIdBackPhoto}
            onZoom={(title, asset) => setZoomAsset({ title, asset })}
            onClear={() => setIdBackPhoto(EMPTY_ASSET)}
            onOpenCamera={(title, facing, cb) =>
              setCameraModal({ title, facing, onDone: cb })
            }
          />
          {sid !== 'homeservices' &&
            sid !== 'spa' &&
            sid !== 'eats' &&
            sid !== 'mart' &&
            !(sid === 'delivery' && !deliveryRequiresPlateAndLicense) && (
              <UploadTile
                label="4. Driving License / Visa Photo"
                docKey="driving_license_or_visa"
                documentName="driving_license_or_visa.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={drivingLicenseOrVisaPhoto}
                serviceId={sid}
                onChange={setDrivingLicenseOrVisaPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setDrivingLicenseOrVisaPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            )}
          {sid !== 'homeservices' &&
            sid !== 'spa' &&
            sid !== 'eats' &&
            sid !== 'mart' &&
            sid !== 'drive' &&
            sid !== 'taxi' &&
            sid !== 'delivery' && (
              <UploadTile
                label="5. Selfie with ID"
                docKey="live_selfie"
                documentName="live_selfie.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={selfiePhoto}
                serviceId={sid}
                cameraFacing="user"
                onChange={setSelfiePhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSelfiePhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            )}
        </div>
      </div>

      {/* SECTION 3: SERVICE-WISE DOCUMENTS (STRICTLY SELECTED SERVICE ONLY) */}
      <div className="rounded-xl bg-[#FFFFFF] border-2 border-[#FACC15] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wide text-[#000000]">
              {docSectionTitle}
            </div>
            <div className="text-[10px] text-slate-600">
              Showing documents strictly required for <strong>{service.title}</strong> only.
            </div>
          </div>
          <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 text-[10px] font-bold">
            {service.title} ONLY
          </span>
        </div>

        {/* 1. TAXI SERVICE DOCUMENTS */}
        {sid === 'taxi' && (
          <div className="space-y-3">
            {/* Taxi Vehicle Type Selection: 1. Car | 2. Bike */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-950">
                  Taxi Vehicle Option — Select Account Type *
                </div>
                <span className="text-[10px] font-bold text-slate-600">
                  {taxiVehicleType
                    ? `Selected: ${taxiVehicleType} Account`
                    : 'Choose 1. Car or 2. Bike'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TAXI_VEHICLE_TYPES.map((opt) => {
                  const selected = taxiVehicleType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setTaxiVehicleType(opt.value)}
                      className={`sc-pressable group flex flex-col overflow-hidden rounded-2xl border-2 text-left cursor-pointer transition-all ${
                        selected
                          ? 'bg-[#FACC15] border-slate-950 ring-2 ring-emerald-500/45 text-black shadow-md'
                          : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400 hover:shadow-sm'
                      }`}
                    >
                      <div className="relative w-full aspect-[4/3] bg-slate-100 overflow-hidden border-b border-slate-200/80">
                        <img
                          src={opt.image}
                          alt={opt.alt}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        <span
                          className={`absolute top-2.5 right-2.5 inline-flex items-center justify-center w-7 h-7 rounded-full border shadow-sm ${
                            selected
                              ? 'bg-emerald-600 border-white text-white'
                              : 'bg-white/90 border-slate-300 text-transparent'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px] font-bold">check</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2.5 px-3.5 py-3">
                        <div className="min-w-0">
                          <div className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                            {opt.numberLabel}
                          </div>
                          <div
                            className={`text-[11px] font-semibold truncate ${
                              selected ? 'text-slate-900' : 'text-slate-600'
                            }`}
                          >
                            {opt.subtitle}
                          </div>
                        </div>
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            selected ? 'bg-slate-950 text-[#FACC15]' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[20px]">{opt.icon}</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Vehicle Number Plate Number {taxiVehicleType ? `(${taxiVehicleType})` : ''} *
                </label>
                <input
                  type="text"
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. DXB A-48291"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Driving License Expiry Date *
                </label>
                <input
                  type="date"
                  value={dlExpiry}
                  onChange={(e) => setDlExpiry(e.target.value)}
                  className={LIGHT_INPUT_CLS}
                />
                {isDlExpired && (
                  <div className="text-[10px] font-bold text-rose-700 mt-1">
                    Driving License is expired! Please upload valid license.
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Driving License Number
                </label>
                <input
                  type="text"
                  value={dlNumber}
                  onChange={(e) => setDlNumber(e.target.value)}
                  placeholder="Optional DL number"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <UploadTile
                label="Driving License Front Photo"
                docKey="driving_license_front"
                documentName="driving_license_front.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={dlFrontPhoto}
                serviceId={sid}
                onChange={setDlFrontPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setDlFrontPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Driving License Back Photo"
                docKey="driving_license_back"
                documentName="driving_license_back.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={dlBackPhoto}
                serviceId={sid}
                onChange={setDlBackPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setDlBackPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Vehicle Registration Card / Mulkiya Photo"
                docKey="vehicle_registration_front"
                documentName="vehicle_registration_mulkiya_front.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={mulkiyaFront}
                serviceId={sid}
                onChange={setMulkiyaFront}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setMulkiyaFront(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="text-[11px] font-extrabold text-slate-900">
              Vehicle Photos (Front, Back, Inside — 3 Photos Mandatory) *
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <UploadTile
                label="Vehicle Photo - Front"
                docKey="vehicle_front"
                documentName="vehicle_front.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={carFrontPhoto}
                serviceId={sid}
                onChange={setCarFrontPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setCarFrontPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Vehicle Photo - Back"
                docKey="vehicle_back"
                documentName="vehicle_back.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={carBackPhoto}
                serviceId={sid}
                onChange={setCarBackPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setCarBackPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Vehicle Photo - Inside"
                docKey="vehicle_inside"
                documentName="vehicle_inside.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={carInsidePhoto}
                serviceId={sid}
                onChange={setCarInsidePhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setCarInsidePhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 flex items-center justify-between">
              <span>Mobile Number: {mobile || 'Not entered'}</span>
              <span className={otpVerified ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                {otpVerified ? 'OTP Verified ✓' : 'Verify OTP above'}
              </span>
            </div>
          </div>
        )}

        {/* 2. SMART DRIVE (RIDES & CARGO) DOCUMENTS */}
        {sid === 'drive' && (
          <div className="space-y-3">
            {/* Radio Button Vehicle Selection (ONLY 1 allowed) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="text-xs font-extrabold text-slate-950">
                Vehicle Selection — Select ONLY 1 Vehicle *
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DRIVE_VEHICLE_TYPES.map((vt) => {
                  const selected = driveVehicleType === vt;
                  return (
                    <label
                      key={vt}
                      className={`sc-pressable flex items-center justify-between gap-1.5 rounded-xl border-2 px-2.5 py-2.5 text-xs font-extrabold cursor-pointer transition-all ${
                        selected
                          ? 'bg-[#FACC15] border-slate-950 ring-2 ring-emerald-500/45 text-black shadow-sm'
                          : 'bg-white border-slate-200 text-slate-600 opacity-75 hover:opacity-100 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <input
                          type="radio"
                          name="smartDriveVehicleSelection"
                          value={vt}
                          checked={selected}
                          onChange={() => setDriveVehicleType(vt)}
                          className="accent-black shrink-0"
                        />
                        <span className="truncate">{vt}</span>
                      </span>
                      {selected && (
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-600 text-white shrink-0">
                          <span className="material-symbols-outlined text-[12px] font-bold">check</span>
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Driving License Expiry Date *
                </label>
                <input
                  type="date"
                  value={dlExpiry}
                  onChange={(e) => setDlExpiry(e.target.value)}
                  className={LIGHT_INPUT_CLS}
                />
                {isDlExpired && (
                  <div className="text-[10px] font-bold text-rose-700 mt-1">
                    Driving License is expired!
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Plate Number ({driveVehicleType})
                </label>
                <input
                  type="text"
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                  placeholder="Optional plate number"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <UploadTile
                label="Driving License - Front Photo"
                docKey="driving_license_front"
                documentName="driving_license_front.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={dlFrontPhoto}
                serviceId={sid}
                onChange={setDlFrontPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setDlFrontPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Driving License - Back Photo"
                docKey="driving_license_back"
                documentName="driving_license_back.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                required={false}
                asset={dlBackPhoto}
                serviceId={sid}
                onChange={setDlBackPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setDlBackPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label={`Vehicle Registration Photo (${driveVehicleType})`}
                docKey="vehicle_registration_front"
                documentName="vehicle_registration_mulkiya_front.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={mulkiyaFront}
                serviceId={sid}
                onChange={setMulkiyaFront}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setMulkiyaFront(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="text-[11px] font-extrabold text-slate-900">
              Vehicle Photos (Front, Back, Inside — 3 Photos Mandatory) *
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <UploadTile
                label="Vehicle Photo - Front"
                docKey="vehicle_front"
                documentName="vehicle_front.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={carFrontPhoto}
                serviceId={sid}
                onChange={setCarFrontPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setCarFrontPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Vehicle Photo - Back"
                docKey="vehicle_back"
                documentName="vehicle_back.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={carBackPhoto}
                serviceId={sid}
                onChange={setCarBackPhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setCarBackPhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Vehicle Photo - Inside"
                docKey="vehicle_inside"
                documentName="vehicle_inside.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={carInsidePhoto}
                serviceId={sid}
                onChange={setCarInsidePhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setCarInsidePhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 flex items-center justify-between">
              <span>Mobile Number: {mobile || 'Not entered'}</span>
              <span className={otpVerified ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                {otpVerified ? 'OTP Verified ✓' : 'Verify OTP above'}
              </span>
            </div>
          </div>
        )}

        {/* 3. EATS DOCUMENTS */}
        {sid === 'eats' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Shop Name *
                </label>
                <input
                  type="text"
                  value={eatsShopName}
                  onChange={(e) => setEatsShopName(e.target.value)}
                  placeholder="Enter Restaurant / Shop Name"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Location / Full Address *
                </label>
                <input
                  type="text"
                  value={fullAddress}
                  onChange={(e) => {
                    setFullAddress(e.target.value);
                    setArea(e.target.value);
                  }}
                  placeholder="Street, Building, Area, City"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
            </div>

            <PartnerMapPicker
              country={selectedCountry}
              district={district}
              city={city}
              area={area}
              pin={mapPin}
              liveLocation={liveLocation}
              onCityChange={setCity}
              onAreaChange={setArea}
              onPinChange={(nextPin) => {
                setMapPin(nextPin);
                setMapPinConfirmed(true);
              }}
              onLiveLocationCapture={(loc) => {
                setLiveLocation(loc);
                setMapPin({ lat: loc.lat, lng: loc.lng });
                setMapPinConfirmed(true);
              }}
              workingAreas={workingAreas}
              onWorkingAreasChange={() => {}}
              areaLabel="Map Pin Location *"
            />

            <UploadTile
              label="Shop License Photo"
              docKey="trade_license"
              documentName="trade_license.jpg"
              partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
              asset={eatsShopLicense}
              serviceId={sid}
              onChange={setEatsShopLicense}
              onZoom={(title, asset) => setZoomAsset({ title, asset })}
              onClear={() => setEatsShopLicense(EMPTY_ASSET)}
              onOpenCamera={(title, facing, cb) =>
                setCameraModal({ title, facing, onDone: cb })
              }
            />

            <div className="text-[11px] font-extrabold text-slate-900">
              Shop Photos (Outside 2 Photos + Inside 2 Photos — Total 4 Photos Mandatory) *
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <UploadTile
                label="Shop Outside Photo 1"
                docKey="shop_outside_1"
                documentName="shop_outside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={eatsOutside1}
                serviceId={sid}
                onChange={setEatsOutside1}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setEatsOutside1(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Shop Outside Photo 2"
                docKey="shop_outside_2"
                documentName="shop_outside_2.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={eatsOutside2}
                serviceId={sid}
                onChange={setEatsOutside2}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setEatsOutside2(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Shop Inside Photo 1"
                docKey="shop_inside_1"
                documentName="shop_inside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={eatsInside1}
                serviceId={sid}
                onChange={setEatsInside1}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setEatsInside1(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Shop Inside Photo 2"
                docKey="shop_inside_2"
                documentName="shop_inside_2.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={eatsInside2}
                serviceId={sid}
                onChange={setEatsInside2}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setEatsInside2(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>Partner ID / CNIC: {idNumber || 'Enter above'} · Mobile: {mobile || 'Enter above'}</span>
              <span className={idFrontPhoto.url && otpVerified ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                {idFrontPhoto.url && otpVerified ? 'ID & Mobile Ready ✓' : 'Complete Common KYC & OTP above'}
              </span>
            </div>
          </div>
        )}

        {/* 4. MART (SHOP PARTNER) DOCUMENTS */}
        {sid === 'mart' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-[#333333] mb-1">
                Shop / Store Name
              </label>
              <input
                type="text"
                value={martShopName}
                onChange={(e) => setMartShopName(e.target.value)}
                placeholder="Enter Shop / Mart Name"
                className={LIGHT_INPUT_CLS}
              />
            </div>

            <UploadTile
              label="Trade License / Shop License Photo"
              docKey="trade_license"
              documentName="trade_license.jpg"
              partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
              asset={martTradeLicense}
              serviceId={sid}
              onChange={setMartTradeLicense}
              onZoom={(title, asset) => setZoomAsset({ title, asset })}
              onClear={() => setMartTradeLicense(EMPTY_ASSET)}
              onOpenCamera={(title, facing, cb) =>
                setCameraModal({ title, facing, onDone: cb })
              }
            />

            <div className="text-[11px] font-extrabold text-slate-900">
              Shop Photos (Outside + Inside — 2 Photos Mandatory) *
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <UploadTile
                label="Shop Photo - Outside"
                docKey="shop_outside_1"
                documentName="shop_outside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={martOutsidePhoto}
                serviceId={sid}
                onChange={setMartOutsidePhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setMartOutsidePhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Shop Photo - Inside"
                docKey="shop_inside_1"
                documentName="shop_inside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={martInsidePhoto}
                serviceId={sid}
                onChange={setMartInsidePhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setMartInsidePhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 space-y-1">
              <div className="flex items-center justify-between">
                <span>Owner ID / CNIC Photo + Number ({idNumber || '—'}):</span>
                <span className={idFrontPhoto.url && idBackPhoto.url && idNumber ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                  {idFrontPhoto.url && idBackPhoto.url && idNumber ? 'Verified above ✓' : 'Required above *'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Mobile Number ({mobile || '—'}):</span>
                <span className={otpVerified ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  {otpVerified ? 'OTP Verified ✓' : 'Verify OTP above *'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 5. HOME SERVICE DOCUMENTS */}
        {sid === 'homeservices' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-[#333333] mb-1">
                Location / Full Address *
              </label>
              <input
                type="text"
                value={fullAddress}
                onChange={(e) => {
                  setFullAddress(e.target.value);
                  setArea(e.target.value);
                }}
                placeholder="House / Street / Area / City"
                className={LIGHT_INPUT_CLS}
              />
            </div>

            <PartnerMapPicker
              country={selectedCountry}
              district={district}
              city={city}
              area={area}
              pin={mapPin}
              liveLocation={liveLocation}
              onCityChange={setCity}
              onAreaChange={setArea}
              onPinChange={(nextPin) => {
                setMapPin(nextPin);
                setMapPinConfirmed(true);
              }}
              onLiveLocationCapture={(loc) => {
                setLiveLocation(loc);
                setMapPin({ lat: loc.lat, lng: loc.lng });
                setMapPinConfirmed(true);
              }}
              workingAreas={workingAreas}
              onWorkingAreasChange={() => {}}
              areaLabel="Map Pin Location *"
            />

            <div>
              <label className="block text-[11px] font-bold text-[#333333] mb-1">
                Experience — Apna Experience Likhen *
              </label>
              <textarea
                rows={3}
                value={homeExperience}
                onChange={(e) => setHomeExperience(e.target.value)}
                placeholder="Apna Experience Likhen (e.g. 5 years AC, Plumbing & Electrical work)"
                className={LIGHT_INPUT_CLS}
              />
            </div>

            {/* Service Select (Min 1 Max 3 Checkboxes) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-950">
                  Service Select (Min 1, Max 3 Services) *
                </span>
                <span className="text-[11px] font-bold text-slate-700">
                  Selected: {homeSelectedServices.length} / 3
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {HOME_SERVICE_CHOICES.map((srv) => {
                  const checked = homeSelectedServices.includes(srv);
                  return (
                    <label
                      key={srv}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-bold cursor-pointer ${
                        checked
                          ? 'bg-[#FACC15] border-[#EAB308] text-black'
                          : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleHomeService(srv)}
                        className="accent-black"
                      />
                      <span>{srv}</span>
                    </label>
                  );
                })}
              </div>
              <div className="pt-1">
                <label className="block text-[11px] font-bold text-slate-900 mb-1">
                  Other Service (Apni Service Likhen){homeSelectedServices.includes('Other') ? ' *' : ''}
                </label>
                <input
                  type="text"
                  value={homeOtherService}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHomeOtherService(val);
                    if (val.trim() && !homeSelectedServices.includes('Other')) {
                      if (homeSelectedServices.length < 3) {
                        setHomeServiceLimitError(null);
                        setHomeSelectedServices((prev) => [...prev, 'Other']);
                      } else {
                        setHomeServiceLimitError('Max 3 Services Select Kar Sakte Hain');
                      }
                    }
                  }}
                  placeholder="Apni Service Likhen (e.g. Solar Repair, Welding, Gardening)"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
              {homeServiceLimitError && (
                <div className="text-xs font-extrabold text-rose-700 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-1.5">
                  {homeServiceLimitError}
                </div>
              )}
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>Name: {fullName || 'Enter above'} · Phone: {mobile || 'Enter above'}</span>
              <span className={idFrontPhoto.url && idBackPhoto.url ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                {idFrontPhoto.url && idBackPhoto.url ? 'ID Ready ✓' : 'Profile & ID Required above *'}
              </span>
            </div>
          </div>
        )}

        {/* 6. SPA CENTER DOCUMENTS */}
        {sid === 'spa' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5">
              <UploadTile
                label="Trade License - Spa / Salon License Photo"
                badgeText="Most Important"
                docKey="trade_license"
                documentName="trade_license.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={spaTradeLicense}
                serviceId={sid}
                onChange={setSpaTradeLicense}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSpaTradeLicense(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="text-[11px] font-extrabold text-slate-900">
              Work / Spa Center Photos — Inside 4 Photos + Outside 2 Photos (Total 6 Photos Mandatory) *
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <UploadTile
                label="Spa Inside Photo 1"
                docKey="spa_inside_1"
                documentName="spa_inside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={spaInside1}
                serviceId={sid}
                onChange={setSpaInside1}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSpaInside1(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Spa Inside Photo 2"
                docKey="spa_inside_2"
                documentName="spa_inside_2.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={spaInside2}
                serviceId={sid}
                onChange={setSpaInside2}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSpaInside2(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Spa Inside Photo 3"
                docKey="spa_inside_3"
                documentName="spa_inside_3.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={spaInside3}
                serviceId={sid}
                onChange={setSpaInside3}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSpaInside3(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Spa Inside Photo 4"
                docKey="spa_inside_4"
                documentName="spa_inside_4.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={spaInside4}
                serviceId={sid}
                onChange={setSpaInside4}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSpaInside4(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Spa Outside Photo 1"
                docKey="spa_outside_1"
                documentName="spa_outside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={spaOutside1}
                serviceId={sid}
                onChange={setSpaOutside1}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSpaOutside1(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Spa Outside Photo 2"
                docKey="spa_outside_2"
                documentName="spa_outside_2.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={spaOutside2}
                serviceId={sid}
                onChange={setSpaOutside2}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setSpaOutside2(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>Owner ID / CNIC: {idNumber || 'Enter above'} · Mobile: {mobile || 'Enter above'}</span>
              <span className={idFrontPhoto.url && otpVerified ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                {idFrontPhoto.url && otpVerified ? 'Owner ID & Mobile Ready ✓' : 'Complete Common KYC & OTP above'}
              </span>
            </div>
          </div>
        )}

        {/* 7. MARKETPLACE (SELLER / SHOP) DOCUMENTS */}
        {sid === 'marketplace' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-[#333333] mb-1">
                Seller / Shop Name *
              </label>
              <input
                type="text"
                value={mktShopName}
                onChange={(e) => setMktShopName(e.target.value)}
                placeholder="Enter Seller / Store Name"
                className={LIGHT_INPUT_CLS}
              />
            </div>

            <UploadTile
              label="Trade License / Seller Business License Photo"
              docKey="trade_license"
              documentName="trade_license.jpg"
              partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
              asset={mktTradeLicense}
              serviceId={sid}
              onChange={setMktTradeLicense}
              onZoom={(title, asset) => setZoomAsset({ title, asset })}
              onClear={() => setMktTradeLicense(EMPTY_ASSET)}
              onOpenCamera={(title, facing, cb) =>
                setCameraModal({ title, facing, onDone: cb })
              }
            />

            <div className="text-[11px] font-extrabold text-slate-900">
              Store Photos (Outside / Storefront + Inside / Warehouse — 2 Photos Mandatory) *
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <UploadTile
                label="Shop / Storefront Photo"
                docKey="shop_outside_1"
                documentName="shop_outside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={mktOutsidePhoto}
                serviceId={sid}
                onChange={setMktOutsidePhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setMktOutsidePhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
              <UploadTile
                label="Warehouse / Inside Photo"
                docKey="shop_inside_1"
                documentName="shop_inside_1.jpg"
                partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                asset={mktInsidePhoto}
                serviceId={sid}
                onChange={setMktInsidePhoto}
                onZoom={(title, asset) => setZoomAsset({ title, asset })}
                onClear={() => setMktInsidePhoto(EMPTY_ASSET)}
                onOpenCamera={(title, facing, cb) =>
                  setCameraModal({ title, facing, onDone: cb })
                }
              />
            </div>
          </div>
        )}

        {/* 8. DELIVERY BOY (RIDER) DOCUMENTS */}
        {sid === 'delivery' && (
          <div className="space-y-3">
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-slate-950">
                  Select Rider Vehicle Type *
                </div>
                <span className="text-[10px] font-bold text-slate-600">
                  Selected: {deliveryVehicleType}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {DELIVERY_VEHICLE_TYPES.map((opt) => {
                  const selected = deliveryVehicleType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleDeliveryVehicleTypeChange(opt.value)}
                      className={`sc-pressable group flex flex-col overflow-hidden rounded-2xl border-2 text-left cursor-pointer transition-all ${
                        selected
                          ? 'bg-[#FACC15] border-slate-950 ring-2 ring-emerald-500/45 text-black shadow-md'
                          : 'bg-white border-slate-300 text-slate-800 hover:border-slate-500 hover:shadow-sm'
                      }`}
                    >
                      <div className="relative w-full aspect-[4/3] bg-slate-100 overflow-hidden border-b border-slate-200/80">
                        <img
                          src={opt.image}
                          alt={opt.alt}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                        <span
                          className={`absolute top-2 right-2 inline-flex items-center justify-center w-6 h-6 rounded-full border shadow-sm ${
                            selected
                              ? 'bg-emerald-600 border-white text-white'
                              : 'bg-white/90 border-slate-300 text-transparent'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px] font-bold">check</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1.5 px-2.5 py-2">
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold truncate">{opt.label}</div>
                          <div
                            className={`text-[10px] font-semibold truncate ${
                              selected ? 'text-slate-900' : 'text-slate-500'
                            }`}
                          >
                            {opt.note}
                          </div>
                        </div>
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            selected ? 'bg-slate-950 text-[#FACC15]' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">{opt.icon}</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {!deliveryRequiresPlateAndLicense && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-300 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-emerald-700 shrink-0">
                    info
                  </span>
                  <span>
                    For Scooter / E-Bike / Bicycle, Driving License photo and Plate Number are not required
                  </span>
                </div>
              )}
            </div>

            {deliveryRequiresPlateAndLicense && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#333333] mb-1">
                    Bike / Vehicle Plate Number <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={plateNumber}
                    onChange={(e) => {
                      setPlateNumber(e.target.value.toUpperCase());
                      setSubmitAttemptError(null);
                    }}
                    placeholder="e.g. DXB M 48219"
                    className={LIGHT_INPUT_CLS}
                  />
                  {!plateNumber.trim() && (
                    <div className="text-[10px] font-bold text-rose-600 mt-1">
                      Plate Number Required
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#333333] mb-1">
                    Driving License Number <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={deliveryDlNumber}
                    onChange={(e) => {
                      setDeliveryDlNumber(e.target.value);
                      setSubmitAttemptError(null);
                    }}
                    placeholder="Enter License Number"
                    className={LIGHT_INPUT_CLS}
                  />
                  {!deliveryDlNumber.trim() && (
                    <div className="text-[10px] font-bold text-rose-600 mt-1">
                      License Number Required
                    </div>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-[#333333] mb-1">
                Base Working Area / Street Address <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                placeholder="e.g. Deira, Al Rigga / Gulshan Block 13"
                className={LIGHT_INPUT_CLS}
              />
            </div>

            <PartnerMapPicker
              country={selectedCountry}
              district={district}
              city={city}
              area={area}
              pin={mapPin}
              liveLocation={liveLocation}
              onCityChange={setCity}
              onAreaChange={setArea}
              onPinChange={(nextPin) => {
                setMapPin(nextPin);
                setMapPinConfirmed(true);
              }}
              onLiveLocationCapture={(loc) => {
                setLiveLocation(loc);
                setMapPin({ lat: loc.lat, lng: loc.lng });
                setMapPinConfirmed(true);
              }}
              workingAreas={workingAreas}
              onWorkingAreasChange={() => {}}
              areaLabel="Rider Stand / Active Area Pin *"
            />

            {deliveryRequiresPlateAndLicense && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <UploadTile
                  label="Upload License Photo"
                  required={false}
                  docKey="rider_license"
                  documentName="rider_license.jpg"
                  partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                  asset={deliveryDlPhoto}
                  serviceId={sid}
                  onChange={setDeliveryDlPhoto}
                  onZoom={(title, asset) => setZoomAsset({ title, asset })}
                  onClear={() => setDeliveryDlPhoto(EMPTY_ASSET)}
                  onOpenCamera={(title, facing, cb) =>
                    setCameraModal({ title, facing, onDone: cb })
                  }
                />
                <UploadTile
                  label="Upload Vehicle Registration Photo (Mulkiya)"
                  required={false}
                  docKey="bike_papers"
                  documentName="bike_papers.jpg"
                  partnerUploadId={auth.currentUser?.uid || `draft_${sid}_${normalizeLocalDigits(mobile) || draftUploadSaltRef.current}`}
                  asset={deliveryBikePapersPhoto}
                  serviceId={sid}
                  onChange={setDeliveryBikePapersPhoto}
                  onZoom={(title, asset) => setZoomAsset({ title, asset })}
                  onClear={() => setDeliveryBikePapersPhoto(EMPTY_ASSET)}
                  onOpenCamera={(title, facing, cb) =>
                    setCameraModal({ title, facing, onDone: cb })
                  }
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 4: STEP 3 · BANK ACCOUNT DETAILS & SUBMIT */}
      <div className="rounded-xl bg-[#FFFFFF] border border-[#E0E0E0] p-3.5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="text-xs font-extrabold uppercase tracking-wide text-[#000000]">
            Step 3 · Bank Account Details &amp; Submit
          </div>
          {showBankYesNoToggle && hasBankAccount === false ? (
            <span className="text-[10px] font-bold text-amber-700">{at.cashPaymentSelectedBadge}</span>
          ) : (
            <span className="text-[10px] font-bold text-rose-600">*</span>
          )}
        </div>

        {showBankYesNoToggle ? (
          <div className="space-y-3">
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-[#000000]">
                {at.hasBankQuestion} <span className="text-rose-600">*</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  aria-pressed={hasBankAccount === true}
                  onClick={() => setHasBankAccount(true)}
                  className={`sc-pressable min-h-[54px] px-2.5 sm:px-3 py-2.5 rounded-xl border-2 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 text-center cursor-pointer transition-all ${
                    hasBankAccount === true
                      ? 'bg-emerald-600 border-slate-950 ring-2 ring-emerald-500/45 text-white shadow-md'
                      : hasBankAccount === false
                        ? 'bg-slate-50 border-slate-200 text-slate-500 opacity-60 hover:opacity-95 hover:border-emerald-500 hover:bg-emerald-50/60'
                        : 'bg-white border-slate-300 text-slate-900 hover:border-emerald-500 hover:bg-emerald-50'
                  }`}
                >
                  {hasBankAccount === true ? (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white text-emerald-700 shadow-xs shrink-0">
                      <span className="material-symbols-outlined text-[15px] font-bold">check</span>
                    </span>
                  ) : (
                    <span className="material-symbols-outlined text-[18px] shrink-0">
                      account_balance
                    </span>
                  )}
                  <span>{at.hasBankYes}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={hasBankAccount === false}
                  onClick={() => {
                    setHasBankAccount(false);
                    setBankName('');
                    setAccountHolderName('');
                    setIban('');
                    setBranchName('');
                  }}
                  className={`sc-pressable min-h-[54px] px-2.5 sm:px-3 py-2.5 rounded-xl border-2 text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1.5 sm:gap-2 text-center cursor-pointer transition-all ${
                    hasBankAccount === false
                      ? 'bg-amber-500 border-slate-950 ring-2 ring-emerald-500/45 text-slate-950 shadow-md'
                      : hasBankAccount === true
                        ? 'bg-slate-50 border-slate-200 text-slate-500 opacity-60 hover:opacity-95 hover:border-amber-500 hover:bg-amber-50/60'
                        : 'bg-white border-slate-300 text-slate-900 hover:border-amber-500 hover:bg-amber-50'
                  }`}
                >
                  {hasBankAccount === false ? (
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white shadow-xs shrink-0">
                      <span className="material-symbols-outlined text-[15px] font-bold">check</span>
                    </span>
                  ) : (
                    <span className="material-symbols-outlined text-[18px] shrink-0">
                      payments
                    </span>
                  )}
                  <span>{at.hasBankNo}</span>
                </button>
              </div>
            </div>

            {hasBankAccount === true && (
              <div className="rounded-xl bg-emerald-50/50 border border-emerald-200 p-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#333333] mb-1">
                      {at.bankNameLabel} *
                    </label>
                    <select
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      className={LIGHT_INPUT_CLS}
                    >
                      <option value="">{at.selectBankOption}</option>
                      {bankDropdownOptions.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#333333] mb-1">
                      {at.accountHolderLabel} *
                    </label>
                    <input
                      type="text"
                      value={accountHolderName}
                      onChange={(e) => setAccountHolderName(e.target.value)}
                      placeholder={at.accountHolderLabel}
                      className={LIGHT_INPUT_CLS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#333333] mb-1">
                      {at.accountIbanLabel} *
                    </label>
                    <input
                      type="text"
                      value={iban}
                      onChange={(e) => setIban(e.target.value.toUpperCase())}
                      placeholder={bankingConfig.defaultAccountPlaceholder}
                      className={LIGHT_INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#333333] mb-1">
                      {at.branchOptionalLabel}
                    </label>
                    <input
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder={at.branchOptionalLabel}
                      className={LIGHT_INPUT_CLS}
                    />
                  </div>
                </div>
              </div>
            )}

            {hasBankAccount === false && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2.5 text-xs font-bold text-amber-950 flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0">
                  payments
                </span>
                <span>{at.noBankCashNote}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Payout Method
                </label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as PartnerPayoutMethodType)}
                  className={LIGHT_INPUT_CLS}
                >
                  <option value="bank">Bank Account / IBAN</option>
                  <option value="mobile">Mobile Wallet / Bank</option>
                  <option value="wallet">Digital Wallet</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Account Holder Name *
                </label>
                <input
                  type="text"
                  value={accountHolderName}
                  onChange={(e) => setAccountHolderName(e.target.value)}
                  placeholder="Name on Bank Account"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Bank Name *
                </label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className={LIGHT_INPUT_CLS}
                >
                  <option value="">Select Bank Name *</option>
                  {bankDropdownOptions.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Bank Account / IBAN *
                </label>
                <input
                  type="text"
                  value={iban}
                  onChange={(e) => setIban(e.target.value.toUpperCase())}
                  placeholder={bankingConfig.defaultAccountPlaceholder}
                  className={LIGHT_INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#333333] mb-1">
                  Branch Name (Optional)
                </label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Enter Branch Name (Optional)"
                  className={LIGHT_INPUT_CLS}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MISSING DOCUMENT RED ALERT */}
      {missingMandatoryItems.length > 0 && (
        <div className="rounded-xl bg-rose-50 border border-rose-300 p-3 space-y-1.5 text-xs text-rose-900">
          <div className="font-extrabold text-rose-700 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px]">error</span>
            <span>Please upload required document</span>
          </div>
          <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-rose-800 break-words whitespace-normal">
            {missingMandatoryItems.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {(submitAttemptError || externalError) && (
        <div className="rounded-xl bg-red-50 border border-red-300 p-2.5 text-xs font-bold text-red-800">
          {translateDynamicMessage(submitAttemptError || externalError || '', language)}
        </div>
      )}

      {/* SUBMIT BUTTON (Disabled when submitting or any mandatory field/document is missing) */}
      <button
        type="submit"
        disabled={isSubmitting || submitSuccess || missingMandatoryItems.length > 0}
        aria-busy={isSubmitting}
        className={`w-full min-h-[48px] px-3 py-2.5 ${
          submitSuccess ? 'sc-btn-success-flash' : YELLOW_BTN_CLS
        } disabled:opacity-55 disabled:cursor-not-allowed text-xs sm:text-sm rounded-xl shadow-md flex items-center justify-center gap-2 transition-all`}
        style={{ fontFamily: 'Space Grotesk, sans-serif' }}
      >
        {isSubmitting ? (
          <>
            <span className="inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" />
            <span>{at.loadingWait}</span>
          </>
        ) : submitSuccess ? (
          <>
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            <span>{at.partnerAccountCreated}</span>
          </>
        ) : (
          <>
            <span>{at.createPartnerAccountBtn} ({service.title})</span>
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
          </>
        )}
      </button>

      {/* CAMERA MODAL */}
      {cameraModal && (
        <CameraCaptureModal
          title={cameraModal.title}
          preferredFacing={cameraModal.facing}
          onCapture={(asset) => {
            cameraModal.onDone(asset);
            setCameraModal(null);
          }}
          onClose={() => setCameraModal(null)}
        />
      )}

      {/* FULL SCREEN ZOOM MODAL */}
      {zoomAsset && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[90] bg-black/90 flex flex-col"
          onClick={() => setZoomAsset(null)}
        >
          <div
            className="flex items-center justify-between gap-2 px-4 py-3 bg-[#FFFFFF] border-b border-[#E0E0E0]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-bold text-[#000000] break-words whitespace-normal">
              {zoomAsset.title}
            </div>
            <button
              type="button"
              onClick={() => setZoomAsset(null)}
              className="px-3 py-1 rounded bg-rose-600 text-white text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
          <div
            className="flex-1 overflow-auto flex items-center justify-center p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={zoomAsset.asset.url}
              alt={zoomAsset.title}
              className="max-h-[78vh] max-w-full object-contain rounded-lg"
            />
          </div>
          <div
            className="px-4 py-2.5 bg-[#FFFFFF] border-t border-[#E0E0E0] text-[11px] font-mono text-[#333333] break-all whitespace-normal"
            onClick={(e) => e.stopPropagation()}
          >
            File Path: {zoomAsset.asset.filePath}
          </div>
        </div>
      )}
    </form>
  );
}
