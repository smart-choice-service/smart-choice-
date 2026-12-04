import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatTimerMMSS,
  pickSupportedAudioMimeType,
  requestMicrophoneAccess,
} from '../../utils/microphonePermission';
import { LocationPinCard } from '../GoogleMapsWidgets';
import { MicPermissionModal } from '../MicPermissionModal';
import { HsResilientImage } from './HsResilientImage';
import type { ChatMessage, ChatThread } from './types';

function cleanAddressLabel(raw: string) {
  return raw
    .replace(/\b[A-Z0-9]{4,8}\+?[A-Z0-9]{2,4}\b/g, '')
    .replace(/-?\d{1,3}\.\d+\s*°?\s*[NS]?,?\s*-?\d{1,3}\.\d+\s*°?\s*[EW]?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,-]+|[\s,-]+$/g, '')
    .trim();
}

function containsPhoneOrWhatsAppNumber(text: string) {
  const collapsed = text.replace(/[\s()._-]+/g, '');
  if (/\+?\d{7,}/.test(collapsed)) return true;
  if (/wa\.me\/\d+/i.test(collapsed)) return true;
  return false;
}

const WAVE_BARS = [40, 75, 55, 95, 65, 85, 45, 70, 50, 88, 60, 42, 72, 52];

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

function HsVoiceBubble({
  msg,
  isMe,
  isActive,
  onPlay,
  onPause,
}: {
  msg: ChatMessage;
  isMe: boolean;
  isActive: boolean;
  onPlay: (id: string) => void;
  onPause: (id: string) => void;
}) {
  const voiceSrc = msg.voiceDataUrl || msg.audioDataUrl || '';
  const initialDur = Math.max(1, msg.voiceDurationSec ?? msg.audioDurationSec ?? 1);
  const [totalDur, setTotalDur] = useState(initialDur);
  const [elapsed, setElapsed] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [errorMsg, setErrorMsg] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const blobInfo = useMemo(() => {
    if (!voiceSrc) return { url: '', isObjectUrl: false };
    return dataUrlToBlobUrl(voiceSrc);
  }, [voiceSrc]);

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
      setErrorMsg('Audio unavailable — please record a new voice note');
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
        setErrorMsg('Tap again to allow audio playback');
        onPause(msg.id);
      });
    }
  };

  const progress = totalDur > 0 ? Math.min(1, Math.max(0, elapsed / totalDur)) : 0;
  const filledCount = Math.round(progress * WAVE_BARS.length);

  return (
    <div className="flex flex-col gap-1.5 min-w-[205px]">
      {blobInfo.url && (
        <audio
          ref={audioRef}
          src={blobInfo.url}
          preload="auto"
          playsInline
          className="hidden"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setTotalDur(Math.max(1, Math.round(d)));
            }
          }}
          onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
          onEnded={() => {
            setElapsed(0);
            onPause(msg.id);
          }}
          onError={() => {
            setErrorMsg('Could not decode voice note');
            onPause(msg.id);
          }}
        />
      )}

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isActive ? 'Pause voice message' : 'Play voice message'}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
            isMe ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-primary-container text-primary'
          }`}
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            {isActive ? 'pause' : 'play_arrow'}
          </span>
        </button>

        <div className="flex-1 flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-0.5 h-5">
            {WAVE_BARS.map((pct, idx) => {
              const filled = idx < filledCount || (isActive && idx === filledCount);
              return (
                <span
                  key={idx}
                  style={{ height: `${pct}%` }}
                  className={`w-1 rounded-full transition-colors ${
                    isMe
                      ? filled
                        ? 'bg-white'
                        : 'bg-white/40'
                      : filled
                        ? 'bg-primary'
                        : 'bg-primary/30'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] opacity-85 tabular-nums">
              {isActive || elapsed > 0
                ? `${formatSecs(elapsed)} / ${formatSecs(totalDur)}`
                : `Voice Note · ${formatSecs(totalDur)}`}
            </span>
            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
              className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold cursor-pointer ${
                isMe ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-primary/10 text-primary'
              }`}
            >
              {speed}x
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <p className={`text-[10px] font-semibold ${isMe ? 'text-amber-200' : 'text-red-600'}`}>
          {errorMsg}
        </p>
      )}
    </div>
  );
}

interface MessagesTabViewProps {
  threads: ChatThread[];
  activeAddress: string;
  activeLat?: number;
  activeLng?: number;
  activeThreadId?: string | null;
  isPartnerView?: boolean;
  countryCode?: string;
  onSelectThread?: (id: string | null) => void;
  onSendMessage: (
    threadId: string,
    msg: Omit<ChatMessage, 'id' | 'timestamp'>,
  ) => void;
  onOpenBooking: (serviceKey: string) => void;
  onChatOpenChange?: (open: boolean) => void;
}

export function MessagesTabView({
  threads,
  activeAddress,
  activeLat = 25.3223,
  activeLng = 55.3885,
  activeThreadId,
  isPartnerView = false,
  countryCode = 'AE',
  onSelectThread,
  onSendMessage,
  onOpenBooking,
  onChatOpenChange,
}: MessagesTabViewProps) {
  const [internalThreadId, setInternalThreadId] = useState<string | null>(null);
  const selectedThreadId = activeThreadId !== undefined ? activeThreadId : internalThreadId;
  const setSelectedThreadId = (id: string | null) => {
    setInternalThreadId(id);
    onSelectThread?.(id);
  };

  const [textInput, setTextInput] = useState('');
  const [numberBlockWarning, setNumberBlockWarning] = useState(false);
  const [inAppCallActive, setInAppCallActive] = useState(false);
  const [inAppCallSeconds, setInAppCallSeconds] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVoiceDraft, setRecordedVoiceDraft] = useState<{
    dataUrl: string;
    durationSec: number;
  } | null>(null);
  const [micModalOpen, setMicModalOpen] = useState(false);
  const [micRequesting, setMicRequesting] = useState(false);
  const [micErrorText, setMicErrorText] = useState('');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '',
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState<boolean>(
    () => Boolean((window as unknown as { __gmpQuotaExceeded?: boolean }).__gmpQuotaExceeded),
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef(0);
  const isRecordingRef = useRef(false);

  const activeThread = threads.find((t) => t.id === selectedThreadId) ?? null;

  useEffect(() => {
    let active = true;
    if (!mapsApiKey) {
      fetch('/api/config/maps')
        .then((res) => (res.ok ? res.json() : null))
        .then((cfg: { apiKey?: string } | null) => {
          if (active && cfg?.apiKey) setMapsApiKey(cfg.apiKey);
        })
        .catch(() => {});
    }
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => {
      active = false;
      window.removeEventListener('gmp-quota-exceeded', onQuota);
    };
  }, [mapsApiKey]);

  const stopMicStream = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
    }
  };

  useEffect(() => {
    onChatOpenChange?.(activeThread !== null);
    setInAppCallActive(false);
    setInAppCallSeconds(0);
    setPlayingMsgId(null);
  }, [activeThread, onChatOpenChange]);

  useEffect(() => {
    if (!inAppCallActive) return;
    const timer = window.setInterval(() => {
      setInAppCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [inAppCallActive]);

  useEffect(() => {
    if (activeThread) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeThread?.id, activeThread?.messages.length]);

  useEffect(() => {
    return () => {
      isRecordingRef.current = false;
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopMicStream();
    };
  }, []);

  const handleSendText = (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const trimmed = textInput.trim();
    if (!trimmed) return;
    if (containsPhoneOrWhatsAppNumber(trimmed)) {
      setNumberBlockWarning(true);
      return;
    }
    setNumberBlockWarning(false);
    onSendMessage(activeThread.id, {
      sender: 'user',
      type: 'text',
      text: trimmed,
    });
    setTextInput('');
  };

  const handlePickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeThread) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSendMessage(activeThread.id, {
          sender: 'user',
          type: 'image',
          imageUrl: reader.result,
          text: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const startVoiceRecording = async () => {
    if (isRecordingRef.current || micRequesting || !activeThread) return;
    setPlayingMsgId(null);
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
          'Microphone access is blocked. Open Settings > App Permissions > Microphone to allow access.',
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

    mediaRecorderRef.current = rec;
    try {
      rec.start(250);
    } catch {
      rec.start();
    }
    isRecordingRef.current = true;
    setIsRecording(true);
    setRecordSeconds(0);
    recordStartMsRef.current = Date.now();

    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds(Math.max(0, Math.floor((Date.now() - recordStartMsRef.current) / 1000)));
    }, 250);
  };

  const cancelVoiceRecording = () => {
    isRecordingRef.current = false;
    setIsRecording(false);
    setRecordedVoiceDraft(null);
    setRecordSeconds(0);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (rec && rec.state !== 'inactive') {
      rec.onstop = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    audioChunksRef.current = [];
    stopMicStream();
  };

  const stopVoiceRecording = (mode: 'send' | 'stopOnly') => {
    if (!activeThread) return;

    // If user already stopped into draft preview and now clicks Send
    if (!isRecordingRef.current && recordedVoiceDraft && mode === 'send') {
      onSendMessage(activeThread.id, {
        sender: 'user',
        type: 'voice',
        voiceDurationSec: recordedVoiceDraft.durationSec,
        voiceDataUrl: recordedVoiceDraft.dataUrl,
      });
      setRecordedVoiceDraft(null);
      return;
    }

    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    setIsRecording(false);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const activeRec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    const duration = Math.max(1, Math.round((Date.now() - recordStartMsRef.current) / 1000));
    setRecordSeconds(0);

    const threadId = activeThread.id;

    const finish = () => {
      stopMicStream();
      const recordedMime = activeRec?.mimeType || audioChunksRef.current[0]?.type || 'audio/webm';
      const blob = new Blob(audioChunksRef.current, { type: recordedMime });
      audioChunksRef.current = [];
      if (blob.size === 0) {
        setMicErrorText('No audio captured. Speak closer to the microphone and tap Retry.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.length > 0) {
          if (mode === 'stopOnly') {
            setRecordedVoiceDraft({ dataUrl: reader.result, durationSec: duration });
          } else {
            onSendMessage(threadId, {
              sender: 'user',
              type: 'voice',
              voiceDurationSec: duration,
              voiceDataUrl: reader.result,
            });
          }
        }
      };
      reader.readAsDataURL(blob);
    };

    if (!activeRec || activeRec.state === 'inactive') {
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

  const handleSendLocation = () => {
    if (!activeThread || locating) return;
    setLocating(true);
    const safeDefaultAddress = cleanAddressLabel(activeAddress) || 'Al Majaz, Sharjah, UAE';
    const dispatchLocation = (label: string, lat: number, lng: number) => {
      onSendMessage(activeThread.id, {
        sender: 'user',
        type: 'location',
        locationLabel: cleanAddressLabel(label) || safeDefaultAddress,
        lat,
        lng,
      });
      setLocating(false);
    };

    if (!navigator.geolocation) {
      dispatchLocation(safeDefaultAddress, activeLat, activeLng);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), 3500);
          const res = await fetch('/api/maps/reverse-geocode', {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat, lng }),
          });
          window.clearTimeout(timer);
          if (res.status === 429) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          const data = (await res.json().catch(() => null)) as {
            address?: string;
            quotaExceeded?: boolean;
          } | null;
          if (data?.quotaExceeded) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          if ((res.ok || res.status === 429) && data?.address && data.address.trim()) {
            dispatchLocation(data.address.trim(), lat, lng);
            return;
          }
        } catch {
          // fallback to default location label
        }
        dispatchLocation(safeDefaultAddress, lat, lng);
      },
      () => {
        dispatchLocation(safeDefaultAddress, activeLat, activeLng);
      },
      {
        enableHighAccuracy: true,
        timeout: 5000,
        maximumAge: 0,
      },
    );
  };

  if (!activeThread) {
    return (
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-headline text-[18px] font-bold text-on-surface">
            Dispatch &amp; Partner Messages
          </h2>
          <p className="font-body text-[12px] text-on-surface-variant">
            Tap any conversation to chat, send photos, voice notes, or live location
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          {threads.map((thread) => {
            const lastMsg = thread.messages[thread.messages.length - 1];
            const previewText =
              lastMsg?.type === 'image'
                ? 'Sent a photo'
                : lastMsg?.type === 'voice'
                  ? `Voice message (${lastMsg.voiceDurationSec || lastMsg.audioDurationSec || 1}s)`
                  : lastMsg?.type === 'location'
                    ? `My Location · ${cleanAddressLabel(lastMsg.locationLabel || activeAddress)}`
                    : lastMsg?.text || 'Start chatting...';

            return (
              <button
                key={thread.id}
                type="button"
                onClick={() => setSelectedThreadId(thread.id)}
                className="rounded-xl bg-surface-container-low border border-outline-variant p-3.5 flex items-center gap-3 text-left hover:border-primary transition-colors cursor-pointer"
              >
                {thread.avatarUrl ? (
                  <HsResilientImage
                    src={thread.avatarUrl}
                    alt={thread.name}
                    className="w-11 h-11 rounded-full object-cover shrink-0"
                    fallbackIcon="person"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline text-[13px] font-bold shrink-0">
                    {thread.initials}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-title text-[14px] font-bold text-on-surface truncate">
                      {thread.name}
                    </span>
                    <span className="font-mono text-[10px] text-outline shrink-0">
                      {lastMsg?.timestamp || 'Now'}
                    </span>
                  </div>
                  <p className="font-label text-[11px] font-semibold text-primary truncate">
                    {thread.roleLabel}
                  </p>
                  <p className="font-body text-[12px] text-on-surface-variant truncate mt-0.5">
                    {previewText}
                  </p>
                </div>

                <span
                  className="material-symbols-outlined text-[18px] text-outline shrink-0"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={`Chat with ${activeThread.name}`}
      className="flex flex-col h-[calc(100dvh-10.5rem)] md:h-[580px] -m-4 bg-surface"
    >
      <div className="bg-surface-container-low border-b border-outline-variant px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setSelectedThreadId(null)}
            aria-label="Back to messages list"
            className="p-1.5 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              arrow_back
            </span>
          </button>

          {activeThread.avatarUrl ? (
            <HsResilientImage
              src={activeThread.avatarUrl}
              alt={activeThread.name}
              className="w-9 h-9 rounded-full object-cover shrink-0"
              fallbackIcon="person"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline text-[12px] font-bold shrink-0">
              {activeThread.initials}
            </div>
          )}

          <div className="min-w-0">
            <h3 className="font-headline text-[14px] font-bold text-on-surface truncate">
              {activeThread.name}
            </h3>
            <p className="font-label text-[11px] font-semibold text-success truncate">
              {activeThread.online ? 'Online' : 'Offline'} · {activeThread.roleLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setInAppCallSeconds(0);
              setInAppCallActive((v) => !v);
            }}
            className={`rounded-md px-2.5 py-1.5 font-label text-[11px] font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1 ${
              inAppCallActive
                ? 'bg-error text-white'
                : 'bg-success-container text-on-success-container'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {inAppCallActive ? 'call_end' : 'call'}
            </span>
            <span>{inAppCallActive ? 'End Call' : 'In-App Call'}</span>
          </button>

          {!isPartnerView && (
            <button
              type="button"
              onClick={() => onOpenBooking(activeThread.bookingServiceKey)}
              className="rounded-md bg-primary-container text-on-primary-container px-2.5 py-1.5 font-label text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book Now
            </button>
          )}
        </div>
      </div>

      {inAppCallActive && (
        <div className="bg-primary text-on-primary px-3.5 py-2 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-success animate-pulse shrink-0" />
            <div className="min-w-0">
              <p className="font-label text-[12px] font-bold truncate">
                In-App Call with {activeThread.name} ·{' '}
                {String(Math.floor(inAppCallSeconds / 60)).padStart(2, '0')}:
                {String(inAppCallSeconds % 60).padStart(2, '0')}
              </p>
              <p className="font-body text-[10px] text-white/80">
                Private In-App Audio · Personal numbers hidden
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setInAppCallActive(false)}
            className="rounded-full bg-error text-white px-2.5 py-1 font-label text-[10px] font-bold cursor-pointer shrink-0"
          >
            End
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
        {activeThread.messages.map((msg) => {
          const isMe = msg.sender === 'user';
          const cleanLoc = cleanAddressLabel(msg.locationLabel || activeAddress);
          const locLat = typeof msg.lat === 'number' ? msg.lat : activeLat;
          const locLng = typeof msg.lng === 'number' ? msg.lng : activeLng;

          return (
            <div
              key={msg.id}
              className={`flex flex-col max-w-[85%] ${
                isMe ? 'self-end items-end' : 'self-start items-start'
              }`}
            >
              <div
                className={`rounded-2xl px-3.5 py-2.5 text-[13px] leading-[18px] ${
                  isMe
                    ? 'bg-primary text-on-primary rounded-br-sm'
                    : 'bg-surface-container-low border border-outline-variant text-on-surface rounded-bl-sm'
                }`}
              >
                {msg.type === 'text' && <p className="font-body">{msg.text}</p>}

                {msg.type === 'image' && msg.imageUrl && (
                  <div className="flex flex-col gap-1.5">
                    <HsResilientImage
                      src={msg.imageUrl}
                      alt={msg.text || 'Shared photo'}
                      className="rounded-lg max-h-48 w-auto object-cover border border-white/20"
                      fallbackIcon="photo_camera"
                    />
                    {msg.text && (
                      <span className="font-label text-[11px] opacity-85">{msg.text}</span>
                    )}
                  </div>
                )}

                {msg.type === 'voice' && (
                  <HsVoiceBubble
                    msg={msg}
                    isMe={isMe}
                    isActive={playingMsgId === msg.id}
                    onPlay={(id) => setPlayingMsgId(id)}
                    onPause={(id) => setPlayingMsgId((curr) => (curr === id ? null : curr))}
                  />
                )}

                {msg.type === 'location' && (
                  <div className="w-[240px] sm:w-[270px] flex flex-col gap-1.5">
                    <LocationPinCard
                      apiKey={mapsApiKey}
                      quotaExceeded={mapsQuotaExceeded}
                      lat={locLat}
                      lng={locLng}
                      title="My Location"
                      address={cleanLoc}
                      region={countryCode}
                      heightClass="h-32"
                    />
                  </div>
                )}
              </div>

              <span className="font-mono text-[10px] text-outline mt-1 px-1 tabular-nums">
                {msg.timestamp}
              </span>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      <div className="bg-surface-container-low border-t border-outline-variant p-2.5 flex flex-col gap-2 shrink-0">
        {numberBlockWarning && (
          <div className="rounded-lg bg-error-container text-on-error-container px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-label font-bold">
            <span>
              Number share band hai! Personal Phone ya WhatsApp number nahi bhej sakte — sirf App
              Chat / In-App Call use karein.
            </span>
            <button
              type="button"
              onClick={() => setNumberBlockWarning(false)}
              className="underline shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {micErrorText && (
          <div className="rounded-lg bg-red-50 border border-red-200 text-red-800 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-label font-semibold">
            <span>{micErrorText}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void startVoiceRecording()}
                className="underline font-bold cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setMicErrorText('')}
                className="opacity-75 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {micRequesting && !isRecording && (
          <div className="rounded-lg bg-primary-container/60 text-primary px-3 py-1.5 flex items-center gap-2 text-[12px] font-label font-semibold">
            <span className="material-symbols-outlined text-[16px] animate-pulse" aria-hidden="true">
              mic
            </span>
            <span>Allow microphone access in the popup...</span>
          </div>
        )}

        {(isRecording || recordedVoiceDraft) && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 flex items-center justify-between gap-2 text-[12px] font-label font-bold text-red-700">
            <div className="flex items-center gap-2 min-w-0">
              {isRecording ? (
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping shrink-0" />
              ) : (
                <span className="material-symbols-outlined text-[16px] text-emerald-600 shrink-0" aria-hidden="true">
                  graphic_eq
                </span>
              )}
              <span className="font-mono tabular-nums truncate">
                {isRecording
                  ? `Recording ${formatSecs(recordSeconds)}`
                  : `Voice Ready (${formatSecs(recordedVoiceDraft?.durationSec || 1)})`}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={cancelVoiceRecording}
                title="Delete voice recording"
                aria-label="Delete voice recording"
                className="rounded-md bg-white border border-red-200 text-red-600 hover:bg-red-100 px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  delete
                </span>
                <span>Delete</span>
              </button>
              {isRecording && (
                <button
                  type="button"
                  onClick={() => stopVoiceRecording('stopOnly')}
                  title="Stop recording"
                  aria-label="Stop recording"
                  className="rounded-md bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    stop
                  </span>
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => stopVoiceRecording('send')}
                title="Send voice message"
                aria-label="Send voice message"
                className="rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  send
                </span>
                <span>Send</span>
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSendText} className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePickPhoto}
            className="sr-only"
          />
          <input
            type="text"
            value={textInput}
            onChange={(e) => {
              setTextInput(e.target.value);
              if (numberBlockWarning) setNumberBlockWarning(false);
            }}
            placeholder="Type a message (no phone/WhatsApp numbers)..."
            className="flex-1 min-w-0 rounded-full bg-surface border border-outline-variant px-3.5 py-2 font-body text-[13px] text-on-surface focus:outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Send photo from camera or gallery"
            aria-label="Camera or photo upload"
            className="w-9 h-9 rounded-full bg-surface-container text-on-surface hover:bg-primary-container hover:text-primary flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              photo_camera
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (isRecording) {
                stopVoiceRecording('send');
              } else {
                void startVoiceRecording();
              }
            }}
            disabled={micRequesting}
            title={isRecording ? 'Recording active — tap to send' : 'Tap to record voice message'}
            aria-label={isRecording ? 'Send voice message' : 'Record voice message'}
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer select-none transition-colors ${
              isRecording
                ? 'bg-red-600 text-white animate-pulse shadow-md ring-2 ring-red-300'
                : 'bg-surface-container text-on-surface hover:bg-primary-container hover:text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              mic
            </span>
          </button>
          <button
            type="button"
            onClick={handleSendLocation}
            disabled={locating}
            title="Send My Location"
            aria-label="Send My Location"
            className="w-9 h-9 rounded-full bg-surface-container text-on-surface hover:bg-primary-container hover:text-primary flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              location_on
            </span>
          </button>
          <button
            type="submit"
            title="Send message"
            aria-label="Send message"
            className="w-9 h-9 rounded-full bg-primary text-on-primary hover:bg-on-primary-container flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              send
            </span>
          </button>
        </form>
      </div>

      <MicPermissionModal
        isOpen={micModalOpen}
        errorText={micErrorText}
        retrying={micRequesting}
        onRetry={() => void startVoiceRecording()}
        onClose={() => setMicModalOpen(false)}
      />
    </section>
  );
}
