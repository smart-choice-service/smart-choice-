import { PointerEvent, useEffect, useRef, useState } from 'react';
import { compressImageUrlForFirestore } from '../../utils/homeServiceConfigStore';

interface AdminImageCropModalProps {
  imageSrc: string | null;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

type AspectPreset = '4:3' | '1:1' | '16:9';

const ASPECT_RATIO_MAP: Record<AspectPreset, { w: number; h: number; label: string }> = {
  '4:3': { w: 4, h: 3, label: '4:3 Card' },
  '1:1': { w: 1, h: 1, label: '1:1 Square' },
  '16:9': { w: 16, h: 9, label: '16:9 Wide' },
};

export function AdminImageCropModal({
  imageSrc,
  onCancel,
  onApply,
}: AdminImageCropModalProps) {
  const [aspect, setAspect] = useState<AspectPreset>('4:3');
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const frameRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!imageSrc) return;
    setLoaded(false);
    setLoadError(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      imgRef.current = img;
      setImgSize({ w: img.naturalWidth || img.width || 1, h: img.naturalHeight || img.height || 1 });
      setLoaded(true);
    };
    img.onerror = () => {
      setLoadError('Unable to crop this external URL directly due to browser security. Keep original URL or upload from Gallery/Camera.');
    };
    img.src = imageSrc;
  }, [imageSrc]);

  const drawPreview = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !loaded) return;

    const preset = ASPECT_RATIO_MAP[aspect];
    const outW = 640;
    const outH = Math.round((outW * preset.h) / preset.w);
    if (canvas.width !== outW || canvas.height !== outH) {
      canvas.width = outW;
      canvas.height = outH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(0, 0, outW, outH);

    // Cover scaling
    const coverScale = Math.max(outW / imgSize.w, outH / imgSize.h) * zoom;
    const drawW = imgSize.w * coverScale;
    const drawH = imgSize.h * coverScale;

    const maxPanX = Math.max(0, (drawW - outW) / 2);
    const maxPanY = Math.max(0, (drawH - outH) / 2);
    const clampedX = Math.max(-maxPanX, Math.min(maxPanX, offset.x));
    const clampedY = Math.max(-maxPanY, Math.min(maxPanY, offset.y));

    const drawX = (outW - drawW) / 2 + clampedX;
    const drawY = (outH - drawH) / 2 + clampedY;

    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    // Subtle rule-of-thirds grid overlay for visual guidance
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(outW / 3, 0);
    ctx.lineTo(outW / 3, outH);
    ctx.moveTo((outW * 2) / 3, 0);
    ctx.lineTo((outW * 2) / 3, outH);
    ctx.moveTo(0, outH / 3);
    ctx.lineTo(outW, outH / 3);
    ctx.moveTo(0, (outH * 2) / 3);
    ctx.lineTo(outW, (outH * 2) / 3);
    ctx.stroke();
  };

  useEffect(() => {
    drawPreview();
  });

  if (!imageSrc) return null;

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!loaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !frameRef.current || !canvasRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const scaleFactor = canvasRef.current.width / Math.max(1, rect.width);
    const dx = (e.clientX - dragRef.current.startX) * scaleFactor;
    const dy = (e.clientY - dragRef.current.startY) * scaleFactor;
    setOffset({
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleApplyCrop = async () => {
    const img = imgRef.current;
    if (!img || !loaded) return;
    setApplying(true);
    setLoadError(null);
    try {
      const preset = ASPECT_RATIO_MAP[aspect];
      const outW = 560;
      const outH = Math.round((outW * preset.h) / preset.w);
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = outW;
      exportCanvas.height = outH;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);

      const previewW = 640;
      const ratioToExport = outW / previewW;
      const coverScale = Math.max(outW / imgSize.w, outH / imgSize.h) * zoom;
      const drawW = imgSize.w * coverScale;
      const drawH = imgSize.h * coverScale;
      const maxPanX = Math.max(0, (drawW - outW) / 2);
      const maxPanY = Math.max(0, (drawH - outH) / 2);
      const clampedX = Math.max(-maxPanX, Math.min(maxPanX, offset.x * ratioToExport));
      const clampedY = Math.max(-maxPanY, Math.min(maxPanY, offset.y * ratioToExport));

      ctx.drawImage(img, (outW - drawW) / 2 + clampedX, (outH - drawH) / 2 + clampedY, drawW, drawH);

      const rawDataUrl = exportCanvas.toDataURL('image/jpeg', 0.82);
      const compressed = await compressImageUrlForFirestore(rawDataUrl, 560, 220_000);
      onApply(compressed);
    } catch {
      setLoadError('Could not export cropped image (CORS restricted). You can still save the original URL.');
    } finally {
      setApplying(false);
    }
  };

  const aspectClass =
    aspect === '1:1' ? 'aspect-square' : aspect === '16:9' ? 'aspect-video' : 'aspect-[4/3]';

  return (
    <div
      className="fixed inset-0 z-[260] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Crop Service Photo</h3>
            <p className="text-[11px] text-slate-500">Drag image to reposition and adjust zoom</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
            aria-label="Close cropper"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Aspect Ratio Selector */}
          <div className="flex items-center justify-center gap-2">
            {(Object.keys(ASPECT_RATIO_MAP) as AspectPreset[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setAspect(key);
                  setOffset({ x: 0, y: 0 });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  aspect === key
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {ASPECT_RATIO_MAP[key].label}
              </button>
            ))}
          </div>

          {/* Crop Canvas Frame */}
          <div className="flex items-center justify-center bg-slate-100 rounded-xl p-2 border border-slate-200">
            {loadError ? (
              <div className="p-6 text-center space-y-2">
                <span className="material-symbols-outlined text-amber-600 text-3xl">warning</span>
                <p className="text-xs font-semibold text-slate-700">{loadError}</p>
              </div>
            ) : (
              <div
                ref={frameRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`w-full max-w-[400px] ${aspectClass} rounded-lg overflow-hidden bg-slate-200 cursor-grab active:cursor-grabbing touch-none select-none shadow-inner relative`}
              >
                <canvas ref={canvasRef} className="w-full h-full block" />
                {!loaded && (
                  <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-500">
                    Loading image...
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Zoom Slider */}
          {loaded && !loadError && (
            <div className="flex items-center gap-3 px-1">
              <span className="material-symbols-outlined text-[18px] text-slate-500">zoom_out</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-emerald-600 cursor-pointer"
                aria-label="Zoom image"
              />
              <span className="material-symbols-outlined text-[18px] text-slate-500">zoom_in</span>
              <span className="text-xs font-bold text-slate-700 w-10 text-right tabular-nums">
                {zoom.toFixed(1)}x
              </span>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyCrop}
            disabled={!loaded || Boolean(loadError) || applying}
            className="px-4 py-2 rounded-xl bg-[#00A651] hover:bg-[#008f45] disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">crop</span>
            <span>{applying ? 'Cropping...' : 'Apply Crop'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
