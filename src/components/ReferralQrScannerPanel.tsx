import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { useGlobalCurrency } from '../context/CurrencyContext';
import {
  recordReferralActivityEvent,
  useAdminReferralAmounts,
} from '../utils/adminPanelStore';

export interface ParsedQrReferral {
  code: string;
  uid?: string;
  role?: string;
  raw: string;
}

export function deriveAccountReferralCode(
  accountId: string,
  role: 'partner' | 'customer',
  explicitCode?: string
): string {
  const trimmed = (explicitCode || '').trim();
  if (trimmed) return trimmed.toUpperCase();
  const clean = (accountId || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(-8);
  const prefix = role === 'partner' ? 'SC-P' : 'SC-C';
  return clean ? `${prefix}-${clean}` : `${prefix}-MEMBER`;
}

export function parseScannedQrPayload(rawText: string): ParsedQrReferral | null {
  const raw = rawText.trim();
  if (!raw) return null;

  // 1. JSON payload
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as { ref?: string; code?: string; uid?: string; role?: string };
      const code = (parsed.ref || parsed.code || '').trim().toUpperCase();
      if (code) {
        return {
          code,
          uid: parsed.uid ? String(parsed.uid) : undefined,
          role: parsed.role ? String(parsed.role) : undefined,
          raw,
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. URL query params (?ref=...&uid=...&role=...)
  if (raw.includes('http://') || raw.includes('https://') || raw.includes('ref=')) {
    try {
      const normalized = raw.startsWith('http') ? raw : `https://smartchoice.local/?${raw.replace(/^\?/, '')}`;
      const url = new URL(normalized);
      const refParam = (url.searchParams.get('ref') || url.searchParams.get('referral') || '').trim();
      if (refParam) {
        return {
          code: refParam.toUpperCase(),
          uid: url.searchParams.get('uid') || undefined,
          role: url.searchParams.get('role') || undefined,
          raw,
        };
      }
    } catch {
      // fall through
    }
  }

  // 3. Plain code / ID
  const direct = raw.replace(/\s+/g, '').toUpperCase();
  if (direct.length >= 3) {
    return { code: direct, raw };
  }
  return null;
}

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  ownAccountId: string;
  ownReferralCode: string;
  onDetected: (result: ParsedQrReferral) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  open,
  onClose,
  ownAccountId,
  ownReferralCode,
  onDetected,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [camState, setCamState] = useState<'starting' | 'active' | 'error'>('starting');
  const [camMessage, setCamMessage] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [scanError, setScanError] = useState('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const handleDecodedValue = useCallback(
    (rawValue: string) => {
      const parsed = parseScannedQrPayload(rawValue);
      if (!parsed) {
        setScanError('Could not recognize a valid Referral or Account QR code.');
        return false;
      }
      if (
        parsed.code === ownReferralCode.toUpperCase() ||
        (parsed.uid && parsed.uid === ownAccountId)
      ) {
        setScanError('This is your own QR code. Please scan another user or partner QR code.');
        return false;
      }
      setScanError('');
      stopCamera();
      onDetected(parsed);
      onClose();
      return true;
    },
    [onClose, onDetected, ownAccountId, ownReferralCode, stopCamera]
  );

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    let cancelled = false;
    setScanError('');
    setCamState('starting');
    setCamMessage('');

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCamState('error');
        setCamMessage('Live camera unavailable here. Upload a QR image or enter code below.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCamState('active');

        const scanFrame = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'attemptBoth',
              });
              if (code?.data) {
                const ok = handleDecodedValue(code.data);
                if (ok) return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch {
        if (!cancelled) {
          setCamState('error');
          setCamMessage('Camera permission blocked or unavailable. Upload a QR image or enter code below.');
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, stopCamera, handleDecodedValue]);

  const handleImageFile = (file?: File) => {
    if (!file) return;
    setScanError('');
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width || 300;
        canvas.height = img.height || 300;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setScanError('Could not read image canvas.');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          handleDecodedValue(decoded.data);
        } else {
          setScanError('No QR code found in the selected photo. Please try a clearer QR image.');
        }
      };
      img.onerror = () => setScanError('Could not decode selected image.');
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-[20px] text-amber-400">qr_code_scanner</span>
            <h3 className="text-sm font-extrabold truncate">Scan QR Code</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="p-4 space-y-3 text-xs">
          <div className="relative rounded-2xl bg-slate-950 overflow-hidden aspect-[4/3] flex items-center justify-center border border-slate-200">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${camState === 'active' ? 'block' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />
            {camState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-44 h-44 rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
            )}
            {camState === 'starting' && (
              <div className="text-slate-300 font-semibold flex flex-col items-center gap-2 p-4 text-center">
                <span className="material-symbols-outlined text-[28px] animate-spin">progress_activity</span>
                <span>Starting camera scanner...</span>
              </div>
            )}
            {camState === 'error' && (
              <div className="text-slate-200 font-semibold flex flex-col items-center gap-2 p-4 text-center">
                <span className="material-symbols-outlined text-[32px] text-amber-400">no_photography</span>
                <span>{camMessage}</span>
              </div>
            )}
          </div>

          {scanError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 font-semibold">
              {scanError}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.currentTarget.value = '';
              handleImageFile(f);
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px] text-emerald-600">upload_file</span>
            <span>Upload QR Photo from Gallery</span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleDecodedValue(manualInput);
            }}
            className="flex items-center gap-2 pt-1"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Or enter / paste QR referral code..."
              className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3 font-mono text-xs text-slate-900"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer shrink-0"
            >
              Verify
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

interface ReferralQrScannerPanelProps {
  accountId: string;
  accountRole: 'partner' | 'customer';
  accountName: string;
  referralCode?: string;
  rewardAmountLabel?: string;
  compact?: boolean;
  onScannedResult?: (parsed: ParsedQrReferral) => void;
  onNotify?: (message: string) => void;
}

export const ReferralQrScannerPanel: React.FC<ReferralQrScannerPanelProps> = ({
  accountId,
  accountRole,
  accountName,
  referralCode,
  rewardAmountLabel,
  compact = false,
  onScannedResult,
  onNotify,
}) => {
  const { formatPrice } = useGlobalCurrency();
  const { customerAmount, partnerAmount } = useAdminReferralAmounts();
  const effectiveRewardLabel =
    rewardAmountLabel || formatPrice(accountRole === 'partner' ? partnerAmount : customerAmount);

  const resolvedCode = useMemo(
    () => deriveAccountReferralCode(accountId, accountRole, referralCode),
    [accountId, accountRole, referralCode]
  );

  const referralUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://smartchoice.app';
    return `${origin}/?ref=${encodeURIComponent(resolvedCode)}&uid=${encodeURIComponent(accountId)}&role=${accountRole}`;
  }, [resolvedCode, accountId, accountRole]);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastScanned, setLastScanned] = useState<ParsedQrReferral | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(referralUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [referralUrl]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText(resolvedCode);
      setCopied(true);
      onNotify?.(`Referral code ${resolvedCode} copied!`);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.(`Referral code: ${resolvedCode}`);
    }
    recordReferralActivityEvent({
      action: 'SEND',
      senderId: accountId,
      senderRole: accountRole,
      senderName: accountName,
      senderReferralCode: resolvedCode,
      referralLink: referralUrl,
      channel: 'Code Copy',
    });
  };

  const handleShare = async () => {
    const text = `Join Smart Choice using my Referral Code ${resolvedCode} (${referralUrl}) and earn up to ${effectiveRewardLabel}!`;
    let shared = false;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Smart Choice Referral QR', text, url: referralUrl });
        shared = true;
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
    }
    if (!shared) {
      try {
        await navigator.clipboard?.writeText(text);
        shared = true;
      } catch {
        // clipboard may be blocked; still surface code notification
      }
    }
    onNotify?.(
      shared
        ? 'Referral link & QR invite ready to share!'
        : `Share Referral Code: ${resolvedCode}`
    );
    recordReferralActivityEvent({
      action: 'SEND',
      senderId: accountId,
      senderRole: accountRole,
      senderName: accountName,
      senderReferralCode: resolvedCode,
      referralLink: referralUrl,
      channel: 'QR / Link Share',
    });
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `smartchoice-${accountRole}-qr-${resolvedCode}.png`;
    link.click();
    onNotify?.('QR Code downloaded!');
    recordReferralActivityEvent({
      action: 'SEND',
      senderId: accountId,
      senderRole: accountRole,
      senderName: accountName,
      senderReferralCode: resolvedCode,
      referralLink: referralUrl,
      channel: 'QR Download',
    });
  };

  return (
    <div
      className={
        compact
          ? 'rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5 text-xs'
          : 'rounded-2xl bg-white border border-slate-200 p-4 space-y-3 text-xs'
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-extrabold text-slate-900">
            {accountRole === 'partner' ? 'Partner Referral QR & Scanner' : 'Customer Referral QR & Scanner'}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            ID: <span className="font-mono font-semibold text-slate-700">{accountId}</span> · Code:{' '}
            <span className="font-mono font-extrabold text-slate-900">{resolvedCode}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="min-h-[40px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[16px] text-amber-400">qr_code_scanner</span>
          <span>Scan QR</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3.5 rounded-xl bg-slate-50 border border-slate-200 p-3">
        <div className="w-28 h-28 rounded-xl bg-white border border-slate-200 p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${accountName} Referral QR Code`}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="material-symbols-outlined text-[36px] text-slate-400">qr_code_2</span>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
          <div>
            <div className="text-xs font-extrabold text-slate-900 truncate">{accountName}</div>
            <div className="text-[11px] text-slate-600">
              Show this unique QR to refer &amp; earn up to{' '}
              <strong className="text-emerald-700">{effectiveRewardLabel}</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="min-h-[36px] px-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="min-h-[36px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[14px]">share</span>
              <span>Share</span>
            </button>
            {qrDataUrl && (
              <button
                type="button"
                onClick={handleDownloadQr}
                className="min-h-[36px] px-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">download</span>
                <span>Save QR</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {lastScanned && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between gap-2 text-emerald-900">
          <div className="min-w-0">
            <div className="font-extrabold truncate">Scanned Code: {lastScanned.code}</div>
            {lastScanned.uid && (
              <div className="text-[10px] text-emerald-700 font-mono truncate">
                Account ID: {lastScanned.uid}
              </div>
            )}
          </div>
          <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0">
            verified
          </span>
        </div>
      )}

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        ownAccountId={accountId}
        ownReferralCode={resolvedCode}
        onDetected={(parsed) => {
          setLastScanned(parsed);
          onScannedResult?.(parsed);
          recordReferralActivityEvent({
            action: 'JOIN',
            senderId: parsed.uid,
            senderRole:
              parsed.role === 'partner'
                ? 'partner'
                : parsed.role === 'customer'
                  ? 'customer'
                  : undefined,
            senderReferralCode: parsed.code,
            joinerId: accountId,
            joinerRole: accountRole,
            joinerName: accountName,
            channel: 'QR Scan',
          });
          if (!onScannedResult) {
            onNotify?.(`Scanned referral QR: ${parsed.code}`);
          }
        }}
      />
    </div>
  );
};
