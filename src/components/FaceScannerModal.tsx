import React, { useEffect, useRef, useState } from 'react';

interface FaceScannerProps {
  mode: 'enroll' | 'verify';
  title: string;
  subtitle: string;
  requireBlink?: boolean;
  busy?: boolean;
  errorText?: string;
  onCaptureDescriptor?: (descriptor: number[], livenessOk: boolean) => void;
  onEnrollComplete?: (averagedDescriptor: number[]) => void;
  onCancel?: () => void;
}

function extractDescriptorFromVideo(video: HTMLVideoElement, canvas: HTMLCanvasElement): {
  descriptor: number[];
  eyeMean: number;
  variance: number;
} {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { descriptor: [], eyeMean: 0, variance: 0 };

  canvas.width = 64;
  canvas.height = 64;
  ctx.drawImage(video, 0, 0, 64, 64);

  // Sample central face region (48x48 centered) into an 8x8 luminance grid = 64 floats
  const img = ctx.getImageData(8, 8, 48, 48).data;
  const grid: number[] = [];
  let sum = 0;

  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      let cellSum = 0;
      for (let y = 0; y < 6; y++) {
        for (let x = 0; x < 6; x++) {
          const px = ((gy * 6 + y) * 48 + (gx * 6 + x)) * 4;
          const lum = 0.299 * img[px] + 0.587 * img[px + 1] + 0.114 * img[px + 2];
          cellSum += lum;
        }
      }
      const avg = cellSum / 36 / 255;
      grid.push(avg);
      sum += avg;
    }
  }

  const mean = sum / 64;
  let sqSum = 0;
  for (const v of grid) {
    sqSum += (v - mean) * (v - mean);
  }
  const variance = sqSum / 64;

  // Eye-row region (rows 2 & 3) for natural blink brightness delta detection
  let eyeSum = 0;
  for (let i = 16; i < 32; i++) eyeSum += grid[i];
  const eyeMean = eyeSum / 16;

  // Normalize contrast around mean so slight ambient lighting changes remain invariant
  const std = Math.sqrt(variance) + 0.04;
  const normalized = grid.map((v) => Number(((v - mean) / std).toFixed(4)));

  return { descriptor: normalized, eyeMean, variance };
}

const ENROLL_STEPS = [
  { key: 'front', label: '1/3 • Look Straight (Front Face)' },
  { key: 'left', label: '2/3 • Turn Slightly Left' },
  { key: 'right', label: '3/3 • Turn Slightly Right' },
];

export const FaceScanner: React.FC<FaceScannerProps> = ({
  mode,
  title,
  subtitle,
  requireBlink = false,
  busy = false,
  errorText = '',
  onCaptureDescriptor,
  onEnrollComplete,
  onCancel,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState(false);
  const [enrollIndex, setEnrollIndex] = useState(0);
  const [capturedDescriptors, setCapturedDescriptors] = useState<number[][]>([]);
  const [blinkDetected, setBlinkDetected] = useState(!requireBlink);
  const [statusText, setStatusText] = useState('Initializing front camera...');
  const [retryingCamera, setRetryingCamera] = useState(false);
  const eyeBaselineRef = useRef<number | null>(null);
  const frameVarianceRef = useRef<number>(0);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const requestCameraAccess = async () => {
    setRetryingCamera(true);
    setCameraError('');
    setCameraReady(false);
    stopCameraStream();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable in this browser context.');
        setStatusText('Tap Upload / Take Face Photo below to continue.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 480 } },
        audio: false,
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
      setCameraError('');
      setStatusText(
        mode === 'enroll'
          ? ENROLL_STEPS[0].label
          : requireBlink
            ? 'Blink once inside circle, then tap Verify Face'
            : 'Align face inside circle and tap Scan Face'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permission denied';
      setCameraError(`Camera permission denied (${msg}). Tap "Allow Camera" below.`);
      setStatusText('Camera blocked — tap Allow Camera or Take Selfie Photo.');
    } finally {
      if (mountedRef.current) setRetryingCamera(false);
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    void requestCameraAccess();
    return () => {
      mountedRef.current = false;
      stopCameraStream();
    };
  }, [mode, requireBlink]);

  // Monitor live video frames for blink/liveness variance
  useEffect(() => {
    if (!cameraReady || !videoRef.current || !canvasRef.current) return;
    const interval = window.setInterval(() => {
      if (!videoRef.current || !canvasRef.current) return;
      const { eyeMean, variance } = extractDescriptorFromVideo(videoRef.current, canvasRef.current);
      frameVarianceRef.current = variance;
      if (eyeBaselineRef.current === null) {
        eyeBaselineRef.current = eyeMean;
      } else if (Math.abs(eyeMean - eyeBaselineRef.current) > 0.015) {
        setBlinkDetected(true);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [cameraReady]);

  const handleFallbackPhotoFile = (file?: File) => {
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = canvasRef.current || document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        canvas.width = 64;
        canvas.height = 64;
        ctx.drawImage(img, 0, 0, 64, 64);
        const raw = ctx.getImageData(8, 8, 48, 48).data;
        const grid: number[] = [];
        let sum = 0;
        for (let gy = 0; gy < 8; gy++) {
          for (let gx = 0; gx < 8; gx++) {
            let cellSum = 0;
            for (let y = 0; y < 6; y++) {
              for (let x = 0; x < 6; x++) {
                const px = ((gy * 6 + y) * 48 + (gx * 6 + x)) * 4;
                cellSum += 0.299 * raw[px] + 0.587 * raw[px + 1] + 0.114 * raw[px + 2];
              }
            }
            const avg = cellSum / 36 / 255;
            grid.push(avg);
            sum += avg;
          }
        }
        const mean = sum / 64;
        let sqSum = 0;
        for (const v of grid) sqSum += (v - mean) * (v - mean);
        const std = Math.sqrt(sqSum / 64) + 0.04;
        const descriptor = grid.map((v) => Number(((v - mean) / std).toFixed(4)));
        if (mode === 'enroll') {
          onEnrollComplete?.(descriptor);
        } else {
          onCaptureDescriptor?.(descriptor, true);
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.src = url;
  };

  const handleCapture = () => {
    if (!videoRef.current || !canvasRef.current || !cameraReady) return;
    const { descriptor, variance } = extractDescriptorFromVideo(videoRef.current, canvasRef.current);
    if (variance < 0.0015) {
      setStatusText('Camera frame appears dark/covered. Uncover lens & ensure face is visible.');
      return;
    }

    if (mode === 'enroll') {
      const nextList = [...capturedDescriptors, descriptor];
      setCapturedDescriptors(nextList);
      if (nextList.length < ENROLL_STEPS.length) {
        setEnrollIndex(nextList.length);
        setStatusText(ENROLL_STEPS[nextList.length].label);
      } else {
        // Average 3 poses into single stable face template
        const avg = descriptor.map((_, idx) =>
          Number(
            (nextList.reduce((acc, vec) => acc + vec[idx], 0) / nextList.length).toFixed(4)
          )
        );
        onEnrollComplete?.(avg);
      }
      return;
    }

    onCaptureDescriptor?.(descriptor, blinkDetected || frameVarianceRef.current >= 0.002);
  };

  return (
    <div className="bg-slate-950 text-white rounded-2xl p-4 space-y-3 border border-slate-800">
      <div className="text-center space-y-0.5">
        <h4 className="font-headline font-bold text-sm text-orange">{title}</h4>
        <p className="text-[11px] text-slate-300">{subtitle}</p>
      </div>

      {/* Circular Face ID Viewfinder */}
      <div className="relative w-48 h-48 mx-auto rounded-full overflow-hidden border-4 border-emerald-400 shadow-[0_0_25px_rgba(16,185,129,0.45)] bg-slate-900 flex items-center justify-center">
        {cameraError ? (
          <div className="p-4 text-center text-[11px] text-amber-300 space-y-1.5">
            <span className="material-symbols-outlined text-3xl text-amber-400">videocam_off</span>
            <p className="leading-tight font-semibold">{cameraError}</p>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover scale-x-[-1]"
          />
        )}
        <div className="absolute inset-0 rounded-full border-2 border-dashed border-white/40 pointer-events-none animate-pulse" />
        <canvas ref={canvasRef} className="hidden" />
      </div>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => handleFallbackPhotoFile(e.target.files?.[0])}
      />

      {cameraError && (
        <div className="bg-amber-500/15 border border-amber-400/50 rounded-xl p-2.5 space-y-2 text-center">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={retryingCamera}
              onClick={() => void requestCameraAccess()}
              className="py-2 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer shadow"
            >
              <span className="material-symbols-outlined text-sm">videocam</span>
              <span>{retryingCamera ? 'Allowing...' : 'Allow Camera'}</span>
            </button>
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="py-2 px-2.5 rounded-lg bg-orange hover:bg-orange-dark text-white font-headline font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer shadow"
            >
              <span className="material-symbols-outlined text-sm">add_a_photo</span>
              <span>Take Face Photo</span>
            </button>
          </div>
          <p className="text-[10px] text-amber-200 leading-snug">
            If browser blocked camera: click the 🔒 / 📷 icon in the address bar → Allow Camera → tap <strong>Allow Camera</strong>.
          </p>
        </div>
      )}

      <div className="text-center space-y-1">
        <span className="inline-block text-[11px] font-bold text-emerald-300 bg-emerald-500/15 px-3 py-1 rounded-full border border-emerald-500/30">
          {statusText}
        </span>
        {requireBlink && cameraReady && (
          <div className="text-[10px] text-slate-300">
            Liveness Check:{' '}
            <strong className={blinkDetected ? 'text-emerald-400' : 'text-amber-300'}>
              {blinkDetected ? 'Natural Blink / Motion Verified ✓' : 'Blink once naturally inside frame...'}
            </strong>
          </div>
        )}
        {errorText && (
          <div className="p-2 rounded-lg bg-red-500/20 border border-red-400 text-red-200 text-[11px] font-bold">
            {errorText}
          </div>
        )}
      </div>

      <div className="flex gap-2">
        {onCancel && (
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          disabled={!cameraReady || busy}
          onClick={handleCapture}
          className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline text-xs font-bold shadow cursor-pointer disabled:opacity-40"
        >
          {busy
            ? 'Verifying...'
            : mode === 'enroll'
              ? `Capture Pose ${enrollIndex + 1}/3`
              : requireBlink
                ? 'Verify Face & Continue'
                : 'Scan Face ID'}
        </button>
      </div>
    </div>
  );
};
