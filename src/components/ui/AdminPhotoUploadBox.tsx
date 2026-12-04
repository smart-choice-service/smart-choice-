import { ChangeEvent, useRef, useState } from 'react';
import { ResilientImage } from '../ResilientImage';
import { safeVibrate } from '../../utils/safeVibrate';

export function compressPhotoFile(file: File, maxDim = 800, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw) {
        reject(new Error('Empty image data'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const w = Math.max(1, Math.round((img.width || maxDim) * scale));
          const h = Math.max(1, Math.round((img.height || maxDim) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(raw);
        }
      };
      img.onerror = () => resolve(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export function triggerHaptic(pattern: number | number[] = 35): void {
  safeVibrate(pattern);
}

export interface AdminPhotoUploadBoxProps {
  value: string;
  onChange: (nextDataUrl: string) => void;
  onUploaded?: () => void;
  onZoom?: (url: string) => void;
  disabled?: boolean;
  label?: string;
  emptyText?: string;
  errorMsg?: string | null;
  variant?: '200' | 'compact';
  fallbackIcon?: string;
}

export function AdminPhotoUploadBox({
  value,
  onChange,
  onUploaded,
  onZoom,
  disabled = false,
  label,
  emptyText = '📷 Tap To Upload Photo',
  errorMsg,
  variant = '200',
  fallbackIcon = 'add_a_photo',
}: AdminPhotoUploadBoxProps) {
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const [showSourceMenu, setShowSourceMenu] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowSourceMenu(false);
    if (!file) return;
    setIsProcessing(true);
    try {
      const compressed = await compressPhotoFile(file);
      onChange(compressed);
      triggerHaptic(45);
      onUploaded?.();
    } catch {
      // ignore read failure
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = () => {
    triggerHaptic(30);
    setShowSourceMenu(false);
    onChange('');
  };

  const hasPhoto = Boolean(value && value.trim().length > 0);
  const boxSizeClass =
    variant === '200' ? 'w-[200px] h-[200px]' : 'w-full h-[140px]';

  return (
    <div className="space-y-2">
      {label && (
        <div className="text-xs font-extrabold text-slate-900">{label}</div>
      )}

      {/* Hidden Gallery & Camera Inputs */}
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={disabled}
        onChange={handleFileChange}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        disabled={disabled}
        onChange={handleFileChange}
      />

      <div className="flex flex-col items-start gap-2">
        <div
          className={`relative ${boxSizeClass} rounded-2xl overflow-hidden transition-all ${
            hasPhoto
              ? 'border-2 border-purple-400 bg-white shadow-sm'
              : errorMsg
                ? 'border-2 border-dashed border-[#EF4444] bg-red-50/70'
                : 'border-2 border-dashed border-slate-400 hover:border-[#7C3AED] bg-[#F8FAFC]'
          }`}
        >
          {hasPhoto ? (
            <>
              <button
                type="button"
                onClick={() => onZoom?.(value)}
                title="Click to Zoom Full Screen"
                className="w-full h-full block cursor-zoom-in focus:outline-none group"
              >
                <ResilientImage
                  src={value}
                  alt={label || 'Uploaded Preview'}
                  className="w-full h-full object-cover block"
                  fallbackIcon={fallbackIcon}
                  fallbackGradient="from-slate-100 to-slate-200"
                />
                {onZoom && (
                  <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-bold opacity-90 group-hover:opacity-100 shadow">
                    🔍 Zoom
                  </span>
                )}
              </button>

              {/* Top Overlay Quick Buttons (Change = PURPLE, Delete = RED) */}
              {!disabled && (
                <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1.5 z-10">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(25);
                      setShowSourceMenu((v) => !v);
                    }}
                    className="px-2 py-1 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-95 active:bg-[#5B21B6] text-white text-[10px] font-extrabold shadow-md cursor-pointer transition-all"
                  >
                    Change Photo
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-2 py-1 rounded-lg bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 active:bg-[#B91C1C] text-white text-[10px] font-extrabold shadow-md cursor-pointer transition-all"
                  >
                    Delete Photo
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={disabled || isProcessing}
              onClick={() => {
                triggerHaptic(20);
                setShowSourceMenu((v) => !v);
              }}
              className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 text-center cursor-pointer active:scale-95 transition-transform disabled:opacity-45"
            >
              <span className="w-12 h-12 rounded-2xl bg-purple-100 border border-purple-300 flex items-center justify-center text-2xl shadow-xs">
                📷
              </span>
              <span className="text-xs font-extrabold text-slate-800 leading-snug">
                {isProcessing ? 'Uploading...' : emptyText}
              </span>
              <span className="text-[10px] font-semibold text-slate-500">
                Gallery / Camera
              </span>
            </button>
          )}

          {/* Gallery / Camera Chooser Overlay */}
          {showSourceMenu && !disabled && (
            <div
              className="absolute inset-0 z-20 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center gap-2 p-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="text-[11px] font-extrabold text-white mb-0.5">
                Photo Select Karein
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(25);
                  galleryRef.current?.click();
                }}
                className="w-full py-2 px-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-95 active:bg-[#5B21B6] text-white text-xs font-extrabold shadow cursor-pointer transition-all flex items-center justify-center gap-1.5"
              >
                <span>🖼️</span>
                <span>Gallery Se Lo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(25);
                  cameraRef.current?.click();
                }}
                className="w-full py-2 px-3 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] active:scale-95 active:bg-[#15803D] text-white text-xs font-extrabold shadow cursor-pointer transition-all flex items-center justify-center gap-1.5"
              >
                <span>📸</span>
                <span>Camera Se Lo</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSourceMenu(false)}
                className="mt-0.5 text-[11px] font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {errorMsg && !hasPhoto && (
          <div className="px-3 py-1.5 rounded-lg bg-red-50 border border-[#EF4444] text-[#DC2626] text-xs font-extrabold flex items-center gap-1.5">
            <span>⚠️</span>
            <span>{errorMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminMultiPhotoUploadBox({
  photos,
  onChange,
  onUploaded,
  onZoom,
  disabled = false,
  maxPhotos = 4,
  errorMsg,
}: {
  photos: string[];
  onChange: (nextPhotos: string[]) => void;
  onUploaded?: () => void;
  onZoom?: (url: string) => void;
  disabled?: boolean;
  maxPhotos?: number;
  errorMsg?: string | null;
}) {
  const slots = Array.from({ length: maxPhotos }, (_, i) => photos[i] ?? '');

  const updateSlot = (index: number, nextUrl: string) => {
    const next = [...slots];
    next[index] = nextUrl;
    onChange(next.filter((u) => Boolean(u && u.trim())));
  };

  return (
    <div className="space-y-2">
      <div className="text-xs font-extrabold text-slate-900">
        Product Photos (Up to {maxPhotos} Photos)
      </div>
      <div className="flex flex-wrap items-start gap-3">
        {slots.map((slotVal, idx) => (
          <div key={idx} className="space-y-1">
            <div className="text-[11px] font-bold text-slate-600">
              {idx === 0 ? 'Main Photo *' : `Photo ${idx + 1} (Optional)`}
            </div>
            <AdminPhotoUploadBox
              value={slotVal}
              onChange={(url) => updateSlot(idx, url)}
              onUploaded={onUploaded}
              onZoom={onZoom}
              disabled={disabled}
              emptyText={idx === 0 ? '📷 Tap To Upload Photo' : `📷 Add Photo ${idx + 1}`}
              variant={idx === 0 ? '200' : 'compact'}
              errorMsg={idx === 0 ? errorMsg : null}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FullScreenPhotoZoomModal({
  photoUrl,
  title,
  subtitle,
  onClose,
}: {
  photoUrl: string | null;
  title?: string;
  subtitle?: string;
  onClose: () => void;
}) {
  if (!photoUrl) return null;
  return (
    <div
      className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-sm sm:text-base font-extrabold text-slate-950 break-words">
              {title || 'Photo Preview'}
            </h4>
            {subtitle && (
              <p className="text-xs font-semibold text-slate-600 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(20);
              onClose();
            }}
            className="w-9 h-9 rounded-full bg-[#EF4444] hover:bg-[#DC2626] active:scale-95 text-white flex items-center justify-center cursor-pointer shrink-0 shadow"
            aria-label="Close Full Screen Photo"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="w-full h-[68vh] rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center p-2 overflow-hidden">
          <ResilientImage
            src={photoUrl}
            alt={title || 'Zoomed Photo'}
            className="w-full h-full object-contain block"
            fallbackIcon="photo"
            fallbackGradient="from-slate-100 to-slate-200"
            fallbackImageSrc="/assets/services/svc_homeservices.jpg"
          />
        </div>
      </div>
    </div>
  );
}
