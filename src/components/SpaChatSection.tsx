import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatTimerMMSS,
  pickSupportedAudioMimeType,
  requestMicrophoneAccess,
} from '../utils/microphonePermission';
import { LocationPinCard } from './GoogleMapsWidgets';
import { MicPermissionModal } from './MicPermissionModal';

export const SPA_CHAT_KEY = 'sc_spa_chat_v1';

export interface SpaChatMessage {
  id: string;
  sender: 'user' | 'concierge';
  topic: string;
  msgType?: 'text' | 'image' | 'voice' | 'location';
  text: string;
  mediaData?: string;
  durationSec?: number;
  lat?: number;
  lng?: number;
  address?: string;
  time: string;
}

export interface SpaActiveOrderSummary {
  id: string;
  serviceName: string;
  dateLabel: string;
  timeSlot: string;
  totalLabel: string;
  statusLabel: string;
  therapistName?: string;
  therapistPhoto?: string;
  address?: string;
}

interface SpaChatSectionProps {
  currentAddress: string;
  countryCode: string;
  countryName: string;
  partnerName?: string;
  partnerPhoto?: string;
  activeOrderSummary?: SpaActiveOrderSummary | null;
  onUseLocationForBooking: (formattedAddress: string) => void;
  onToast: (message: string) => void;
}

const WAVE_BARS = [
  'h-1.5',
  'h-2.5',
  'h-4',
  'h-3',
  'h-5',
  'h-2',
  'h-3.5',
  'h-6',
  'h-3',
  'h-4',
  'h-2.5',
  'h-5',
  'h-3.5',
  'h-2',
  'h-4',
  'h-3',
  'h-5',
  'h-2.5',
];

function formatSecs(secs: number): string {
  return formatTimerMMSS(secs);
}

function dataUrlToBlobUrl(dataUrl: string): { url: string; isObjectUrl: boolean } {
  try {
    if (!dataUrl.startsWith('data:')) return { url: dataUrl, isObjectUrl: false };
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return { url: dataUrl, isObjectUrl: false };
    const header = dataUrl.slice(5, commaIdx);
    const mimeType = header.split(';')[0] || 'audio/webm';
    const base64 = dataUrl.slice(commaIdx + 1);
    const bin = window.atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return { url: URL.createObjectURL(new Blob([bytes], { type: mimeType })), isObjectUrl: true };
  } catch {
    return { url: dataUrl, isObjectUrl: false };
  }
}

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty image data'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 960;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function getFallbackCoordsForCountry(countryCode: string): { lat: number; lng: number } {
  switch (countryCode.toUpperCase()) {
    case 'PK':
      return { lat: 24.8607, lng: 67.0011 };
    case 'SA':
      return { lat: 24.7136, lng: 46.6753 };
    case 'GB':
      return { lat: 51.5072, lng: -0.1276 };
    case 'US':
      return { lat: 40.7128, lng: -74.006 };
    default:
      return { lat: 25.2048, lng: 55.2708 };
  }
}

const SpaVoiceBubble: React.FC<{
  msg: SpaChatMessage;
  isActive: boolean;
  onPlay: (id: string) => void;
  onPause: (id: string) => void;
}> = ({ msg, isActive, onPlay, onPause }) => {
  const initialDur = Math.max(1, msg.durationSec || 1);
  const [totalDur, setTotalDur] = useState(initialDur);
  const [elapsed, setElapsed] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [errorMsg, setErrorMsg] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const blobInfo = useMemo(() => {
    if (!msg.mediaData) return { url: '', isObjectUrl: false };
    return dataUrlToBlobUrl(msg.mediaData);
  }, [msg.mediaData]);

  useEffect(() => {
    return () => {
      if (blobInfo.isObjectUrl && blobInfo.url) {
        URL.revokeObjectURL(blobInfo.url);
      }
    };
  }, [blobInfo]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!isActive && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [isActive]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !blobInfo.url) {
      setErrorMsg('Audio unavailable');
      return;
    }
    setErrorMsg('');
    if (isActive && !el.paused) {
      el.pause();
      onPause(msg.id);
      return;
    }
    if (elapsed >= totalDur - 0.1) {
      setElapsed(0);
      el.currentTime = 0;
    }
    onPlay(msg.id);
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        setErrorMsg('Tap again to play audio');
        onPause(msg.id);
      });
    }
  };

  const progress = totalDur > 0 ? Math.min(1, Math.max(0, elapsed / totalDur)) : 0;
  const filledCount = Math.round(progress * WAVE_BARS.length);

  return (
    <div className="flex flex-col items-end">
      <div className="max-w-[85%] w-[270px] rounded-2xl rounded-br-sm bg-primary-container text-white p-3 space-y-2 shadow-md">
        {blobInfo.url && (
          <audio
            ref={audioRef}
            src={blobInfo.url}
            preload="auto"
            playsInline
            className="hidden"
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setTotalDur(Math.max(1, Math.round(d)));
            }}
            onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
            onEnded={() => {
              setElapsed(0);
              onPause(msg.id);
            }}
            onError={() => {
              setErrorMsg('Audio format unsupported');
              onPause(msg.id);
            }}
          />
        )}

        <div className="flex items-center justify-between gap-2 text-[10px] font-bold opacity-90">
          <span>You · {msg.topic}</span>
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
            className="px-1.5 py-0.5 rounded bg-black/25 hover:bg-black/35 text-white cursor-pointer"
          >
            {speed}x
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isActive ? 'Pause voice note' : 'Play voice note'}
            className="w-9 h-9 rounded-full bg-white text-primary-container flex items-center justify-center shrink-0 shadow cursor-pointer active:scale-95 transition-transform"
          >
            <span className="material-symbols-outlined text-[22px]">
              {isActive ? 'pause' : 'play_arrow'}
            </span>
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-[2px] h-6">
              {WAVE_BARS.map((hCls, idx) => (
                <div
                  key={idx}
                  className={`flex-1 rounded-full ${hCls} ${
                    idx < filledCount ? 'bg-white' : 'bg-white/35'
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono opacity-95">
              <span>
                {isActive || elapsed > 0
                  ? `${formatSecs(elapsed)} / ${formatSecs(totalDur)}`
                  : formatSecs(totalDur)}
              </span>
              <span className="inline-flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[11px]">mic</span>
                <span>Voice</span>
              </span>
            </div>
            {errorMsg && <div className="text-[10px] text-amber-200 font-semibold">{errorMsg}</div>}
          </div>
        </div>
      </div>
      <span className="text-[10px] text-tertiary mt-1 px-1">{msg.time}</span>
    </div>
  );
};

export function SpaChatSection({
  currentAddress,
  countryCode,
  countryName,
  partnerName,
  partnerPhoto,
  activeOrderSummary,
  onUseLocationForBooking,
  onToast,
}: SpaChatSectionProps) {
  const displayPartnerName =
    activeOrderSummary?.therapistName || partnerName || 'Amina Al-Mansoor · Spa Partner';
  const displayPartnerPhoto =
    activeOrderSummary?.therapistPhoto ||
    partnerPhoto ||
    '/src/assets/images/amina_therapist_1795793267228.jpg';
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || ''
  );
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(
    () => Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded)
  );

  useEffect(() => {
    let active = true;
    fetch('/api/config/maps')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: { apiKey?: string } | null) => {
        if (active && cfg?.apiKey) setMapsApiKey(cfg.apiKey);
      })
      .catch(() => {});
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => {
      active = false;
      window.removeEventListener('gmp-quota-exceeded', onQuota);
    };
  }, []);

  const [chatTopic, setChatTopic] = useState('At-Home Therapist');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<SpaChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(SPA_CHAT_KEY);
      if (raw) return JSON.parse(raw) as SpaChatMessage[];
    } catch {
      // ignore
    }
    return [
      {
        id: 'spa-msg-1',
        sender: 'concierge',
        topic: 'Spa Concierge',
        msgType: 'text',
        text: 'Welcome to SPA CENTER + HOME 24/7 Concierge! Send a message, Gallery/Camera photo, Voice note, or your Current Location below.',
        time: 'Now',
      },
    ];
  });

  // Preview Lightbox for images
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Location fetching state
  const [locatingGps, setLocatingGps] = useState(false);

  // Voice recording state
  const [activeVoiceId, setActiveVoiceId] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVoiceDraft, setRecordedVoiceDraft] = useState<{
    dataUrl: string;
    durationSec: number;
  } | null>(null);
  const [recordSecs, setRecordSecs] = useState(0);
  const [micModalOpen, setMicModalOpen] = useState(false);
  const [micErrorText, setMicErrorText] = useState('');
  const [micRequesting, setMicRequesting] = useState(false);
  const isRecordingRef = useRef(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);

  // Live Camera Modal state
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  // Hidden File Inputs
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);
  const threadScrollRef = useRef<HTMLDivElement | null>(null);

  // Persist chat safely (prune oldest media if quota exceeded)
  useEffect(() => {
    const trySave = (list: SpaChatMessage[]): boolean => {
      try {
        localStorage.setItem(SPA_CHAT_KEY, JSON.stringify(list));
        return true;
      } catch {
        return false;
      }
    };
    if (!trySave(chatMessages)) {
      const trimmed = chatMessages.slice(-15);
      trySave(trimmed);
    }
  }, [chatMessages]);

  useEffect(() => {
    if (threadScrollRef.current) {
      threadScrollRef.current.scrollTop = threadScrollRef.current.scrollHeight;
    }
  }, [chatMessages.length]);

  const stopMicStream = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  };

  const stopCameraStream = () => {
    setCameraReady(false);
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopMicStream();
      stopCameraStream();
    };
  }, []);

  const appendUserAndAutoReply = (
    userPartial: Omit<SpaChatMessage, 'id' | 'sender' | 'topic' | 'time'>,
    autoReplyText: string
  ) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: SpaChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: 'user',
      topic: chatTopic,
      time: nowTime,
      ...userPartial,
    };
    const conciergeMsg: SpaChatMessage = {
      id: `c-${Date.now() + 1}-${Math.random().toString(36).slice(2, 6)}`,
      sender: 'concierge',
      topic: chatTopic,
      msgType: 'text',
      text: autoReplyText,
      time: nowTime,
    };
    setChatMessages((prev) => [...prev, userMsg, conciergeMsg]);
  };

  const handleSendText = (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text) return;
    if (!overrideText) setChatInput('');
    const reply =
      chatTopic === 'At-Home Therapist'
        ? 'Verified male & female spa therapists arrive in 35 mins with full sanitized massage bed, oils & linens.'
        : chatTopic === 'In-Center Suite'
          ? 'Private VIP suites, Moroccan bath & steam rooms are ready at all 3 Partner Spa Centers.'
          : chatTopic === 'Booking & Promo'
            ? 'Use code RELAX20 for 20% off or SMART25 for 25% off right in the Service checkout.'
            : 'Our aromatherapy team customizes Light, Medium, or Firm pressure with organic essential oils.';
    appendUserAndAutoReply({ msgType: 'text', text }, reply);
    onToast('Message sent to Spa Concierge.');
  };

  const handleImageSelected = async (file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      appendUserAndAutoReply(
        {
          msgType: 'image',
          text: file.name || 'Shared Spa Photo',
          mediaData: compressed,
        },
        'Photo received! Our Spa Specialist has reviewed your image and attached it to your booking notes.'
      );
      onToast('Photo sent in Spa Chat.');
    } catch {
      onToast('Could not read the selected image.');
    }
  };

  // Start live webcam modal for Camera button
  const openLiveCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    setCameraModalOpen(true);
    setCameraError('');
    stopCameraStream();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live browser camera is unavailable here. Use "Choose / Capture File" below.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      cameraStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access or tap "Take / Upload Photo" below.'
          : 'No live camera detected on this preview. Tap "Take / Upload Photo" below.';
      setCameraError(msg);
    }
  };

  const captureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || !cameraReady) return;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);

    stopCameraStream();
    setCameraModalOpen(false);
    appendUserAndAutoReply(
      {
        msgType: 'image',
        text: 'Camera Snapshot',
        mediaData: dataUrl,
      },
      'Camera photo received! Our Spa Concierge has logged your snapshot.'
    );
    onToast('Camera photo captured and sent!');
  };

  // Real Voice Recording
  const startVoiceRecording = async () => {
    if (isRecordingRef.current || micRequesting) return;
    setActiveVoiceId(null);
    setRecordedVoiceDraft(null);
    setMicErrorText('');
    stopMicStream();
    audioChunksRef.current = [];

    setMicRequesting(true);
    const perm = await requestMicrophoneAccess();
    setMicRequesting(false);

    if (!perm.ok || !perm.stream) {
      setMicErrorText(
        perm.message ||
          'Microphone access was blocked. Open Settings > App Permissions > Microphone to allow access.'
      );
      setMicModalOpen(true);
      return;
    }

    setMicModalOpen(false);
    const stream = perm.stream;
    micStreamRef.current = stream;

    let rec: MediaRecorder;
    const mime = pickSupportedAudioMimeType();
    try {
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      rec = new MediaRecorder(stream);
    }

    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        audioChunksRef.current.push(ev.data);
      }
    };

    recorderRef.current = rec;
    try {
      rec.start(250);
    } catch {
      rec.start();
    }
    isRecordingRef.current = true;
    setIsRecording(true);
    setRecordSecs(0);
    recordStartMsRef.current = Date.now();

    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSecs(Math.max(0, Math.floor((Date.now() - recordStartMsRef.current) / 1000)));
    }, 250);
  };

  const cancelVoiceRecording = () => {
    isRecordingRef.current = false;
    setIsRecording(false);
    setRecordedVoiceDraft(null);
    setRecordSecs(0);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    audioChunksRef.current = [];
    stopMicStream();
    onToast('Voice recording deleted.');
  };

  const stopOrSendVoice = (mode: 'send' | 'stopOnly') => {
    if (!isRecordingRef.current && recordedVoiceDraft && mode === 'send') {
      const { dataUrl, durationSec } = recordedVoiceDraft;
      setRecordedVoiceDraft(null);
      appendUserAndAutoReply(
        {
          msgType: 'voice',
          text: `Voice Message (${durationSec}s)`,
          mediaData: dataUrl,
          durationSec,
        },
        'Voice note received! Our Spa Concierge has listened to your request and will arrange everything accordingly.'
      );
      onToast(`Voice note (${durationSec}s) sent!`);
      return;
    }
    if (!isRecordingRef.current || !recorderRef.current) return;
    isRecordingRef.current = false;
    setIsRecording(false);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const activeRec = recorderRef.current;
    recorderRef.current = null;
    const dur = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));
    setRecordSecs(0);

    const finish = () => {
      stopMicStream();
      const recordedMime = activeRec.mimeType || audioChunksRef.current[0]?.type || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: recordedMime });
      audioChunksRef.current = [];
      if (blob.size === 0) {
        onToast('No audio captured. Please speak closer to the microphone.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          if (mode === 'stopOnly') {
            setRecordedVoiceDraft({ dataUrl: reader.result, durationSec: dur });
          } else {
            appendUserAndAutoReply(
              {
                msgType: 'voice',
                text: `Voice Message (${dur}s)`,
                mediaData: reader.result,
                durationSec: dur,
              },
              'Voice note received! Our Spa Concierge has listened to your request and will arrange everything accordingly.'
            );
            onToast(`Voice note (${dur}s) sent!`);
          }
        }
      };
      reader.readAsDataURL(blob);
    };

    if (activeRec.state === 'inactive') {
      finish();
      return;
    }

    const safety = window.setTimeout(finish, 1200);
    activeRec.onstop = () => {
      window.clearTimeout(safety);
      finish();
    };
    try {
      activeRec.stop();
    } catch {
      window.clearTimeout(safety);
      finish();
    }
  };

  // Current Location (GPS + clean fallback)
  const handleSendCurrentLocation = () => {
    if (locatingGps) return;
    setLocatingGps(true);

    const pushLocation = (lat: number, lng: number, label: string, isLiveGps: boolean) => {
      setLocatingGps(false);
      appendUserAndAutoReply(
        {
          msgType: 'location',
          text: isLiveGps ? 'Current Live GPS Location' : 'Current Service Location',
          lat,
          lng,
          address: label,
        },
        `Location pin received (${lat.toFixed(4)}, ${lng.toFixed(4)}). Nearest At-Home Spa Therapist dispatch time: ~30 mins.`
      );
      onToast(isLiveGps ? 'Current GPS Location shared in chat!' : 'Current Location shared in chat!');
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          pushLocation(
            lat,
            lng,
            `Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)}) · ${countryName}`,
            true
          );
        },
        () => {
          const fallback = getFallbackCoordsForCountry(countryCode);
          pushLocation(
            fallback.lat,
            fallback.lng,
            `${currentAddress || `${countryName} City Center`}`,
            false
          );
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      const fallback = getFallbackCoordsForCountry(countryCode);
      pushLocation(
        fallback.lat,
        fallback.lng,
        `${currentAddress || `${countryName} City Center`}`,
        false
      );
    }
  };

  return (
    <section className="space-y-3.5">
      {/* Partner / Therapist Chat Header (No Company WhatsApp Banner) */}
      <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <img
                src={displayPartnerPhoto}
                alt={displayPartnerName}
                className="w-11 h-11 rounded-full object-cover border-2 border-primary-container"
              />
              <span
                className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#050d25]"
                title="Online"
              />
            </div>
            <div className="min-w-0">
              <h3
                className="text-sm font-bold text-white truncate"
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                {displayPartnerName}
              </h3>
              <p className="text-[11px] text-tertiary truncate">
                {activeOrderSummary
                  ? `#${activeOrderSummary.id} · ${activeOrderSummary.serviceName}`
                  : 'Text, Gallery, Camera Photo, Voice Note & Current Location'}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold shrink-0">
            Online
          </span>
        </div>

        {activeOrderSummary && (
          <div className="rounded-xl bg-surface-container-lowest border border-surface-container-highest px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="min-w-0">
              <div className="font-bold text-white truncate">
                #{activeOrderSummary.id} · {activeOrderSummary.serviceName}
              </div>
              <div className="text-tertiary truncate">
                {activeOrderSummary.dateLabel} · {activeOrderSummary.timeSlot}
                {activeOrderSummary.address ? ` · ${activeOrderSummary.address}` : ''}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-extrabold text-secondary tabular-nums">
                {activeOrderSummary.totalLabel}
              </div>
              <div className="text-[10px] text-emerald-300 font-bold">
                {activeOrderSummary.statusLabel}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {['At-Home Therapist', 'In-Center Suite', 'Aroma & Pressure', 'Booking & Promo'].map(
            (t) => (
              <button
                key={t}
                type="button"
                onClick={() => setChatTopic(t)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap border cursor-pointer transition-colors ${
                  chatTopic === t
                    ? 'bg-primary-container border-primary-container text-white'
                    : 'bg-surface-container-lowest border-surface-container-highest text-tertiary hover:text-white'
                }`}
              >
                {t}
              </button>
            )
          )}
        </div>
      </div>

      {/* Hidden File Inputs for Gallery and Device Camera Fallback */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.currentTarget.value = '';
          void handleImageSelected(f);
        }}
      />
      <input
        ref={cameraFileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.currentTarget.value = '';
          setCameraModalOpen(false);
          stopCameraStream();
          void handleImageSelected(f);
        }}
      />

      {/* Chat Thread + Composer */}
      <div className="rounded-2xl bg-surface-container-high border border-outline-variant/40 flex flex-col min-h-[340px] max-h-[58vh] overflow-hidden shadow-lg">
        <div ref={threadScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
          {chatMessages.map((m) => {
            const type = m.msgType || 'text';

            if (type === 'image' && m.mediaData) {
              return (
                <div key={m.id} className="flex flex-col items-end">
                  <div className="max-w-[78%] rounded-2xl rounded-br-sm bg-primary-container p-2 text-white space-y-1.5 shadow">
                    <div className="text-[10px] font-bold opacity-90 px-1">
                      You · {m.topic}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewImageUrl(m.mediaData ?? null)}
                      className="block rounded-xl overflow-hidden bg-black/20 cursor-pointer"
                    >
                      <img
                        src={m.mediaData}
                        alt={m.text}
                        className="max-h-56 w-full object-cover block"
                      />
                    </button>
                    <div className="text-[10px] opacity-90 px-1 truncate">{m.text}</div>
                  </div>
                  <span className="text-[10px] text-tertiary mt-1 px-1">{m.time}</span>
                </div>
              );
            }

            if (type === 'voice') {
              return (
                <SpaVoiceBubble
                  key={m.id}
                  msg={m}
                  isActive={activeVoiceId === m.id}
                  onPlay={(id) => setActiveVoiceId(id)}
                  onPause={(id) => setActiveVoiceId((curr) => (curr === id ? null : curr))}
                />
              );
            }

            if (type === 'location' && typeof m.lat === 'number' && typeof m.lng === 'number') {
              return (
                <div key={m.id} className="flex flex-col items-end">
                  <div className="max-w-[88%] w-[300px] space-y-1.5">
                    <LocationPinCard
                      apiKey={mapsApiKey}
                      quotaExceeded={quotaExceeded}
                      lat={m.lat}
                      lng={m.lng}
                      title="Current Spa Location"
                      address={m.address || m.text}
                      region={countryCode}
                      heightClass="h-32"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUseLocationForBooking(
                          m.address || `GPS (${m.lat?.toFixed(4)}, ${m.lng?.toFixed(4)})`
                        );
                      }}
                      className="w-full py-1.5 px-3 rounded-lg bg-secondary hover:bg-secondary-fixed text-black text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      Use as Booking Address
                    </button>
                  </div>
                  <span className="text-[10px] text-tertiary mt-1 px-1">{m.time}</span>
                </div>
              );
            }

            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-start gap-2 max-w-[85%]">
                  {m.sender !== 'user' && (
                    <img
                      src={displayPartnerPhoto}
                      alt={displayPartnerName}
                      className="w-7 h-7 rounded-full object-cover border border-primary-container/50 shrink-0 mt-1"
                    />
                  )}
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-primary-container text-white rounded-br-sm'
                        : 'bg-surface-container-lowest text-slate-200 border border-surface-container-highest rounded-bl-sm'
                    }`}
                  >
                    <div className="text-[10px] font-bold opacity-80 mb-0.5">
                      {m.sender === 'user'
                        ? `You · ${m.topic}`
                        : `${displayPartnerName} · ${m.topic}`}
                    </div>
                    <div>{m.text}</div>
                  </div>
                </div>
                <span className="text-[10px] text-tertiary mt-1 px-1">{m.time}</span>
              </div>
            );
          })}
        </div>

        {/* Quick Prompts */}
        <div className="px-3 py-2 border-t border-surface-container-highest flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            'Need a female therapist at home',
            'Book VIP Couple Suite today',
            'Apply promo RELAX20',
          ].map((quick) => (
            <button
              key={quick}
              type="button"
              onClick={() => handleSendText(quick)}
              className="px-2.5 py-1 rounded-lg bg-primary-container/15 border border-primary-container/30 text-primary text-[11px] font-semibold whitespace-nowrap cursor-pointer"
            >
              {quick}
            </button>
          ))}
        </div>

        {/* Text / Voice Recording Input Bar */}
        <div className="p-3 border-t border-surface-container-highest bg-surface-container-lowest space-y-2.5">
          {isRecording || recordedVoiceDraft ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={cancelVoiceRecording}
                className="h-10 px-2.5 rounded-xl bg-error-container text-on-error-container flex items-center justify-center gap-1 shrink-0 cursor-pointer text-[11px] font-bold"
                title="Delete voice recording"
                aria-label="Delete voice recording"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
                <span>Delete</span>
              </button>
              <div className="flex-1 h-10 px-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 flex items-center justify-between gap-2 text-xs font-bold text-rose-200 min-w-0">
                <span className="flex items-center gap-2 truncate font-mono tabular-nums">
                  {isRecording && (
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
                  )}
                  <span className="truncate">
                    {isRecording
                      ? `Rec ${formatSecs(recordSecs)}`
                      : `Ready ${formatSecs(recordedVoiceDraft?.durationSec || 1)}`}
                  </span>
                </span>
              </div>
              {isRecording && (
                <button
                  type="button"
                  onClick={() => stopOrSendVoice('stopOnly')}
                  className="h-10 px-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  title="Stop recording"
                  aria-label="Stop recording"
                >
                  <span className="material-symbols-outlined text-[16px]">stop</span>
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => stopOrSendVoice('send')}
                className="h-10 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">send</span>
                <span>Send</span>
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendText();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={`Message ${chatTopic} desk...`}
                className="flex-1 min-w-0 bg-surface-container-low border border-surface-container-highest rounded-xl px-3 py-2.5 text-xs text-white placeholder-tertiary/60 focus:outline-none focus:border-primary-container"
              />
              <button
                type="submit"
                className="h-10 px-3.5 rounded-xl bg-primary-container hover:bg-primary-container/90 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Send</span>
                <span className="material-symbols-outlined text-[16px]">send</span>
              </button>
            </form>
          )}

          {/* 4 Requested Media & Location Action Buttons: Gallery, Camera, Voice, Current Location */}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="py-2 px-1 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/35 text-purple-200 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">photo_library</span>
              <span className="text-[10px] font-bold whitespace-nowrap">Gallery</span>
            </button>

            <button
              type="button"
              onClick={() => void openLiveCamera(cameraFacing)}
              className="py-2 px-1 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">photo_camera</span>
              <span className="text-[10px] font-bold whitespace-nowrap">Camera</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isRecording) {
                  stopOrSendVoice('send');
                } else {
                  void startVoiceRecording();
                }
              }}
              className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                isRecording
                  ? 'bg-red-600 text-white border-red-400 animate-pulse'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/35 text-emerald-200'
              }`}
            >
              <span className="material-symbols-outlined text-[19px]">mic</span>
              <span className="text-[10px] font-bold whitespace-nowrap">
                {isRecording ? formatSecs(recordSecs) : 'Voice'}
              </span>
            </button>

            <button
              type="button"
              disabled={locatingGps}
              onClick={handleSendCurrentLocation}
              className="py-2 px-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60 border border-amber-400/35 text-amber-200 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <span className="material-symbols-outlined text-[19px]">my_location</span>
              <span className="text-[10px] font-bold whitespace-nowrap">
                {locatingGps ? 'Locating...' : 'Location'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Live Camera Capture Modal */}
      {cameraModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Spa Camera Capture"
        >
          <div className="w-full max-w-sm rounded-2xl bg-surface-container-high border border-outline-variant/50 overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-surface-container-highest flex items-center justify-between">
              <div className="flex items-center gap-2 text-white text-sm font-bold">
                <span className="material-symbols-outlined text-primary text-[18px]">
                  photo_camera
                </span>
                <span>Spa Camera</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                className="w-8 h-8 rounded-lg bg-surface-container-lowest text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                aria-label="Close Camera"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div className="p-4 space-y-3">
              {cameraError ? (
                <div className="rounded-xl bg-surface-container-lowest border border-amber-400/40 p-4 text-center space-y-2">
                  <span className="material-symbols-outlined text-[30px] text-secondary">
                    videocam_off
                  </span>
                  <p className="text-xs text-slate-200 leading-relaxed">{cameraError}</p>
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] border border-surface-container-highest">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {!cameraReady && (
                    <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-300 bg-black/60">
                      Starting camera...
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = cameraFacing === 'environment' ? 'user' : 'environment';
                    setCameraFacing(next);
                    void openLiveCamera(next);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-surface-container-lowest border border-surface-container-highest text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">cameraswitch</span>
                  <span>Flip</span>
                </button>

                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={captureCameraFrame}
                  className="py-2.5 px-3 rounded-xl bg-primary-container hover:bg-primary-container/90 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">camera</span>
                  <span>Capture &amp; Send</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => cameraFileInputRef.current?.click()}
                className="w-full py-2.5 rounded-xl bg-secondary hover:bg-secondary-fixed text-black text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">upload</span>
                <span>Take / Upload Photo from Device</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Blocked Microphone Permission Modal */}
      <MicPermissionModal
        isOpen={micModalOpen}
        errorText={micErrorText}
        retrying={micRequesting}
        onRetry={() => void startVoiceRecording()}
        onClose={() => setMicModalOpen(false)}
      />

      {/* Full-Size Image Lightbox */}
      {previewImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm p-4 flex flex-col items-center justify-center gap-3"
          onClick={() => setPreviewImageUrl(null)}
        >
          <img
            src={previewImageUrl}
            alt="Chat Attachment Preview"
            className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setPreviewImageUrl(null)}
            className="px-4 py-2 rounded-xl bg-white text-black text-xs font-bold cursor-pointer"
          >
            Close Preview
          </button>
        </div>
      )}
    </section>
  );
}
