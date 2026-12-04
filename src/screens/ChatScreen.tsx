import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MicPermissionModal } from '../components/MicPermissionModal';
import { MainMenuButton } from '../components/MainMenuDrawer';
import { BottomNav } from '../components/SharedWidgets';
import { useSmartDrive } from '../context/SmartDriveContext';
import type { ChatMessageRecord, OrderRecord } from '../types';
import { resolvePlaceCoords } from '../utils/i18nAndCurrency';
import {
  formatTimerMMSS,
  pickSupportedAudioMimeType,
  requestMicrophoneAccess,
} from '../utils/microphonePermission';

const VOICE_STORAGE_KEY = 'smartdrive_voice_notes_v1';

const WAVE_HEIGHT_CLASSES = [
  'h-1.5',
  'h-2',
  'h-3',
  'h-4',
  'h-2.5',
  'h-5',
  'h-3.5',
  'h-6',
  'h-3',
  'h-4',
  'h-2',
  'h-5',
  'h-4',
  'h-2.5',
  'h-6',
  'h-3.5',
  'h-4',
  'h-2',
  'h-5',
  'h-3',
  'h-4',
  'h-2.5',
  'h-3.5',
  'h-2',
];

interface StoredVoiceEntry {
  id: string;
  orderId: string;
  senderRole: 'customer' | 'driver' | 'admin';
  senderName: string;
  mediaData: string;
  mimeType: string;
  durationSec: number;
  time: string;
  createdAt: string;
  synced?: boolean;
}

function loadVoiceNotesFromStorage(): Record<string, StoredVoiceEntry> {
  try {
    const raw = window.localStorage.getItem(VOICE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, StoredVoiceEntry>;
    }
  } catch {
    // ignore storage read errors
  }
  return {};
}

function saveVoiceNoteToStorage(entry: StoredVoiceEntry): Record<string, StoredVoiceEntry> {
  const map = loadVoiceNotesFromStorage();
  map[entry.id] = entry;

  const tryPersist = (candidate: Record<string, StoredVoiceEntry>): boolean => {
    try {
      window.localStorage.setItem(VOICE_STORAGE_KEY, JSON.stringify(candidate));
      return true;
    } catch {
      return false;
    }
  };

  if (!tryPersist(map)) {
    // Prune oldest voice entries if localStorage quota is full
    const sortedKeys = Object.keys(map)
      .filter((k) => k !== entry.id)
      .sort((a, b) => (map[a]?.createdAt || '').localeCompare(map[b]?.createdAt || ''));
    for (const oldKey of sortedKeys) {
      delete map[oldKey];
      if (tryPersist(map)) break;
    }
  }

  return map;
}

function dataUrlToBlobUrl(dataUrl: string): { url: string; isObjectUrl: boolean } {
  try {
    if (!dataUrl.startsWith('data:')) {
      return { url: dataUrl, isObjectUrl: false };
    }
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return { url: dataUrl, isObjectUrl: false };
    const header = dataUrl.slice(5, commaIdx);
    const mimeType = header.split(';')[0] || 'audio/webm';
    const base64 = dataUrl.slice(commaIdx + 1);
    const binaryStr = window.atob(base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType });
    return { url: URL.createObjectURL(blob), isObjectUrl: true };
  } catch {
    return { url: dataUrl, isObjectUrl: false };
  }
}

function formatAudioSecs(secs: number): string {
  return formatTimerMMSS(secs);
}

interface VoiceMessageBubbleProps {
  msgId: string;
  senderName: string;
  mediaData?: string;
  durationSec?: number;
  time: string;
  isMine: boolean;
  isActive: boolean;
  onRequestPlay: (id: string) => void;
  onRequestPause: (id: string) => void;
}

const VoiceMessageBubble: React.FC<VoiceMessageBubbleProps> = ({
  msgId,
  senderName,
  mediaData,
  durationSec,
  time,
  isMine,
  isActive,
  onRequestPlay,
  onRequestPause,
}) => {
  const initialDur = Math.max(1, durationSec || 1);
  const [totalDuration, setTotalDuration] = useState<number>(initialDur);
  const [elapsed, setElapsed] = useState<number>(0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [playbackError, setPlaybackError] = useState<string>('');

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);

  const bars = useMemo(() => {
    let seed = 0;
    for (let i = 0; i < msgId.length; i += 1) {
      seed = (seed * 31 + msgId.charCodeAt(i)) % 997;
    }
    return WAVE_HEIGHT_CLASSES.map((_, idx) => {
      const pick = (seed + idx * 7) % WAVE_HEIGHT_CLASSES.length;
      return WAVE_HEIGHT_CLASSES[pick];
    });
  }, [msgId]);

  // Synchronously create a Blob ObjectURL so audio is ready to play immediately
  const blobInfo = useMemo(() => {
    if (!mediaData) return { url: '', isObjectUrl: false };
    return dataUrlToBlobUrl(mediaData);
  }, [mediaData]);

  useEffect(() => {
    setPlaybackError('');
    setElapsed(0);
    return () => {
      if (fallbackAudioRef.current) {
        fallbackAudioRef.current.pause();
        fallbackAudioRef.current = null;
      }
      if (blobInfo.isObjectUrl && blobInfo.url) {
        URL.revokeObjectURL(blobInfo.url);
      }
    };
  }, [blobInfo]);

  // Keep totalDuration synced with prop when audio metadata isn't finite (e.g., WebM streams)
  useEffect(() => {
    if (durationSec && durationSec > 0) {
      setTotalDuration((prev) => (prev > 1 ? prev : Math.max(1, durationSec)));
    }
  }, [durationSec]);

  // Apply playback rate
  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = speed;
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.playbackRate = speed;
    }
  }, [speed]);

  // Pause this bubble cleanly when another voice message becomes active
  useEffect(() => {
    if (!isActive) {
      if (audioElRef.current && !audioElRef.current.paused) {
        audioElRef.current.pause();
      }
      if (fallbackAudioRef.current && !fallbackAudioRef.current.paused) {
        fallbackAudioRef.current.pause();
      }
    }
  }, [isActive]);

  const playViaRawDataUrlFallback = () => {
    if (!mediaData) {
      setPlaybackError('No recorded audio found');
      onRequestPause(msgId);
      return;
    }
    try {
      if (fallbackAudioRef.current) {
        fallbackAudioRef.current.pause();
      }
      onRequestPlay(msgId);
      const fb = new Audio(mediaData);
      fb.muted = false;
      fb.volume = 1;
      fb.playbackRate = speed;
      fallbackAudioRef.current = fb;
      fb.ontimeupdate = () => setElapsed(fb.currentTime);
      fb.onended = () => {
        setElapsed(0);
        onRequestPause(msgId);
      };
      fb.onerror = () => {
        setPlaybackError('Audio format unsupported on this browser');
        onRequestPause(msgId);
      };
      const fp = fb.play();
      if (fp && typeof fp.catch === 'function') {
        fp.catch((err) => {
          setPlaybackError(err instanceof Error ? err.message : 'Unable to play voice audio');
          onRequestPause(msgId);
        });
      }
    } catch (err) {
      setPlaybackError(err instanceof Error ? err.message : 'Unable to play voice audio');
      onRequestPause(msgId);
    }
  };

  const startPlaybackDirect = () => {
    const audio = audioElRef.current;
    if (!blobInfo.url || !audio) {
      playViaRawDataUrlFallback();
      return;
    }

    setPlaybackError('');
    try {
      audio.muted = false;
      audio.volume = 1;
      audio.playbackRate = speed;
      if (
        audio.ended ||
        (Number.isFinite(audio.duration) &&
          audio.duration > 0 &&
          audio.currentTime >= audio.duration - 0.05)
      ) {
        audio.currentTime = 0;
      }
      onRequestPlay(msgId);
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          playViaRawDataUrlFallback();
        });
      }
    } catch {
      playViaRawDataUrlFallback();
    }
  };

  const togglePlayPause = () => {
    const audio = audioElRef.current;
    if (isActive && audio && !audio.paused) {
      audio.pause();
      onRequestPause(msgId);
      return;
    }
    if (isActive) {
      onRequestPause(msgId);
      return;
    }
    if (elapsed >= totalDuration - 0.1) {
      setElapsed(0);
      if (audio) audio.currentTime = 0;
    }
    startPlaybackDirect();
  };

  const handleSeekBar = (idx: number) => {
    const ratio = (idx + 1) / bars.length;
    const targetSec = ratio * totalDuration;
    setElapsed(targetSec);
    const audio = audioElRef.current;
    if (audio && Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = ratio * audio.duration;
    }
    if (!isActive) {
      startPlaybackDirect();
    }
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const progressRatio = totalDuration > 0 ? Math.min(1, Math.max(0, elapsed / totalDuration)) : 0;
  const filledBars = Math.round(progressRatio * bars.length);

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`p-2.5 rounded-2xl shadow-sm w-[265px] max-w-[85%] space-y-1.5 ${
          isMine
            ? 'bg-navy text-white rounded-tr-none'
            : 'bg-white border border-slate-200 text-navy rounded-tl-none'
        }`}
      >
        {blobInfo.url && (
          <audio
            ref={audioElRef}
            src={blobInfo.url}
            preload="auto"
            playsInline
            className="hidden"
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) {
                setTotalDuration(Math.max(1, Math.round(dur)));
              }
            }}
            onDurationChange={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) {
                setTotalDuration(Math.max(1, Math.round(dur)));
              }
            }}
            onTimeUpdate={(e) => {
              setElapsed(e.currentTarget.currentTime);
            }}
            onEnded={() => {
              setElapsed(0);
              onRequestPause(msgId);
            }}
            onError={() => {
              setPlaybackError('Audio format unsupported on this device');
              onRequestPause(msgId);
            }}
          />
        )}

        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-[10px] font-bold text-orange truncate">{senderName}</span>
          <button
            type="button"
            onClick={cycleSpeed}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer transition-colors ${
              isMine
                ? 'bg-white/15 hover:bg-white/25 text-white'
                : 'bg-slate-100 hover:bg-slate-200 text-navy'
            }`}
            title="Playback Speed"
          >
            {speed}x
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isActive ? 'Pause voice message' : 'Play voice message'}
            title={isActive ? 'Pause Voice' : 'Play Voice'}
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow cursor-pointer transition-transform active:scale-95 ${
              isActive
                ? 'bg-orange text-white'
                : isMine
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <span className="material-symbols-outlined text-2xl">
              {isActive ? 'pause' : 'play_arrow'}
            </span>
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-[2px] h-7">
              {bars.map((heightCls, idx) => {
                const isPlayed = idx < filledBars;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSeekBar(idx)}
                    aria-label={`Seek voice message ${Math.round(((idx + 1) / bars.length) * 100)}%`}
                    className={`flex-1 rounded-full cursor-pointer transition-colors ${heightCls} ${
                      isPlayed
                        ? 'bg-orange'
                        : isMine
                          ? 'bg-white/30 hover:bg-white/50'
                          : 'bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[9px] font-mono opacity-90">
              <button
                type="button"
                onClick={togglePlayPause}
                className="font-bold underline decoration-dotted cursor-pointer"
              >
                {isActive ? 'Playing...' : '▶ Play'} •{' '}
                {isActive || elapsed > 0
                  ? `${formatAudioSecs(elapsed)} / ${formatAudioSecs(totalDuration)}`
                  : formatAudioSecs(totalDuration)}
              </button>
              <span className="flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[11px] text-orange">mic</span>
                <span>{time}</span>
              </span>
            </div>
            {playbackError && (
              <span
                className={`text-[9px] font-semibold block ${
                  isMine ? 'text-amber-300' : 'text-red-600'
                }`}
              >
                {playbackError}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ChatScreen: React.FC = () => {
  const {
    navigate,
    role,
    users,
    orders,
    activeOrder,
    setActiveOrderId,
    activeCustomer,
    activeDriver,
    chats,
    chatThreadId,
    setChatThreadId,
    chatReadMap,
    markChatThreadRead,
    sendChatMessage,
    liveGpsCoords,
    showToast,
  } = useSmartDrive();

  const [chatSearch, setChatSearch] = useState('');
  const [inputText, setInputText] = useState('');
  const [activeVoiceId, setActiveVoiceId] = useState<string | null>(null);
  const [localVoiceMap, setLocalVoiceMap] = useState<Record<string, StoredVoiceEntry>>(() =>
    loadVoiceNotesFromStorage()
  );

  // Microphone permission + Allow Mic popup modal state
  const [micPermState, setMicPermState] = useState<'unknown' | 'granted' | 'prompt' | 'denied'>(
    'unknown'
  );
  const [allowMicModalOpen, setAllowMicModalOpen] = useState(false);
  const [micBlockedDetail, setMicBlockedDetail] = useState('');
  const [micRequesting, setMicRequesting] = useState(false);

  // Real MediaRecorder voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordedVoiceDraft, setRecordedVoiceDraft] = useState<{
    dur: number;
    dataUrl: string;
    mimeType: string;
  } | null>(null);
  const [recordSecs, setRecordSecs] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const isRecordingRef = useRef<boolean>(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const meterAudioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const recordCancelledRef = useRef<boolean>(false);
  const recordSentRef = useRef<boolean>(false);

  // Audio Call Modal state (starts idle -> DIAL -> ringing -> connected)
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [callState, setCallState] = useState<'idle' | 'ringing' | 'connected'>('idle');
  const [callMuted, setCallMuted] = useState(false);
  const [callSpeaker, setCallSpeaker] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isCustomer = role === 'customer';
  const showChatList = isCustomer && !chatThreadId;
  const currentThreadId = isCustomer ? chatThreadId || activeOrder.id : activeOrder.id;
  const isSupportThread = currentThreadId === 'SUPPORT';
  const currentThreadOrder: OrderRecord =
    orders.find((o) => o.id === currentThreadId) || activeOrder;

  const customerThreads = useMemo(() => {
    const msgsByThread = new Map<string, ChatMessageRecord[]>();
    for (const m of chats) {
      const list = msgsByThread.get(m.orderId) || [];
      list.push(m);
      msgsByThread.set(m.orderId, list);
    }
    for (const v of Object.values(localVoiceMap) as StoredVoiceEntry[]) {
      const list = msgsByThread.get(v.orderId) || [];
      if (!list.some((x) => x.id === v.id)) {
        list.push({
          id: v.id,
          orderId: v.orderId,
          senderRole: v.senderRole,
          senderName: v.senderName,
          msgType: 'voice',
          text: `Voice Message (${v.durationSec}s)`,
          mediaData: v.mediaData,
          durationSec: v.durationSec,
          time: v.time,
          createdAt: v.createdAt,
        });
        msgsByThread.set(v.orderId, list);
      }
    }

    const threadIds = new Set<string>(['SUPPORT']);
    for (const o of orders) {
      threadIds.add(o.id);
    }
    for (const tid of msgsByThread.keys()) {
      threadIds.add(tid);
    }

    const items = Array.from(threadIds).map((tid) => {
      const ord = orders.find((o) => o.id === tid);
      const msgs = [...(msgsByThread.get(tid) || [])].sort((a, b) =>
        (a.createdAt || '').localeCompare(b.createdAt || '')
      );
      const lastMsg = msgs[msgs.length - 1];
      const isSup = tid === 'SUPPORT';
      const drvUser = ord
        ? users.find(
            (u) =>
              u.role === 'driver' &&
              (u.id === ord.driverId ||
                u.name.toLowerCase() === (ord.driverName || '').toLowerCase())
          )
        : undefined;

      const participantName = isSup
        ? 'Company Support'
        : ord?.driverName ||
          msgs.find((m) => m.senderRole === 'driver')?.senderName ||
          drvUser?.name ||
          'Smart Drive Captain';
      const participantPhoto = isSup ? '' : drvUser?.photo || '';
      const subtitle = isSup
        ? 'SMART DRIVE Official Help Desk'
        : ord
          ? `Order #${ord.id} • ${ord.vehicleLabel}`
          : `Order #${tid}`;

      let lastText = 'Tap to open private chat';
      if (lastMsg) {
        if (lastMsg.msgType === 'voice') lastText = `🎤 ${lastMsg.text || 'Voice Message'}`;
        else if (lastMsg.msgType === 'image') lastText = '📷 Photo shared';
        else if (lastMsg.msgType === 'location') lastText = `📍 ${lastMsg.address || 'Shared Location'}`;
        else lastText = lastMsg.text;
      }

      const lastTime = lastMsg?.time || ord?.startTime || '';
      const lastCreatedAt = lastMsg?.createdAt || ord?.createdAt || '';
      const readAt = chatReadMap[tid] || '';
      const hasUnread = Boolean(
        lastMsg &&
          lastMsg.senderRole !== 'customer' &&
          (!readAt || (lastMsg.createdAt || '') > readAt)
      );

      return {
        threadId: tid,
        isSupport: isSup,
        participantName,
        participantPhoto,
        subtitle,
        lastText,
        lastTime,
        lastCreatedAt,
        hasUnread,
        hasMessages: msgs.length > 0,
      };
    });

    items.sort((a, b) => {
      if (a.hasUnread !== b.hasUnread) return a.hasUnread ? -1 : 1;
      if (a.hasMessages !== b.hasMessages) return a.hasMessages ? -1 : 1;
      return (b.lastCreatedAt || '').localeCompare(a.lastCreatedAt || '');
    });

    const q = chatSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.participantName.toLowerCase().includes(q) ||
        item.threadId.toLowerCase().includes(q) ||
        item.lastText.toLowerCase().includes(q)
    );
  }, [chats, localVoiceMap, orders, users, chatReadMap, chatSearch]);

  // Merge backend chats with any locally persisted unsynced voice notes from localStorage
  const orderMessages: ChatMessageRecord[] = useMemo(() => {
    const serverMsgs = chats.filter((m) => m.orderId === currentThreadId);
    const seenIds = new Set(serverMsgs.map((m) => m.id));
    const localOnly: ChatMessageRecord[] = (Object.values(localVoiceMap) as StoredVoiceEntry[])
      .filter((v) => v.orderId === currentThreadId && !seenIds.has(v.id))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((v) => ({
        id: v.id,
        orderId: v.orderId,
        senderRole: v.senderRole,
        senderName: v.senderName,
        msgType: 'voice',
        text: `Voice Message (${v.durationSec}s)`,
        mediaData: v.mediaData,
        durationSec: v.durationSec,
        time: v.time,
        createdAt: v.createdAt,
      }));
    return [...serverMsgs, ...localOnly];
  }, [chats, localVoiceMap, currentThreadId]);

  const senderRole = role === 'driver' ? 'driver' : role === 'admin' ? 'admin' : 'customer';
  const senderName =
    senderRole === 'driver'
      ? activeDriver.name
      : senderRole === 'admin'
        ? 'Super Admin'
        : activeCustomer.name;

  const partnerName = isSupportThread
    ? 'Company Support'
    : senderRole === 'driver'
      ? currentThreadOrder.customerName
      : currentThreadOrder.driverName;

  const partnerPhoto = useMemo(() => {
    if (isSupportThread) return '';
    if (senderRole === 'driver') {
      return currentThreadOrder.customerPhoto || activeCustomer.photo || '';
    }
    const matchedDriver = users.find(
      (u) =>
        u.role === 'driver' &&
        (u.id === currentThreadOrder.driverId ||
          u.name.toLowerCase() === (currentThreadOrder.driverName || '').toLowerCase())
    );
    return matchedDriver?.photo || '';
  }, [isSupportThread, senderRole, currentThreadOrder, activeCustomer.photo, users]);

  useEffect(() => {
    if (isCustomer && chatThreadId) {
      markChatThreadRead(chatThreadId);
    }
  }, [isCustomer, chatThreadId, orderMessages.length, markChatThreadRead]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [orderMessages.length, showChatList]);

  useEffect(() => {
    if (callState !== 'connected') return;
    const t = window.setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [callState]);

  const startDialingCall = () => {
    setCallState('ringing');
    setCallSeconds(0);
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
      }
    } catch {
      // ignore audio context block
    }
    window.setTimeout(() => {
      setCallState((prev) => (prev === 'ringing' ? 'connected' : prev));
    }, 2000);
  };

  const handleSendText = async (customText?: string) => {
    const val = (customText ?? inputText).trim();
    if (!val) return;
    if (!customText) setInputText('');
    await sendChatMessage({
      orderId: currentThreadId,
      senderRole,
      senderName,
      msgType: 'text',
      text: val,
    });
  };

  const handleImagePicked = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await sendChatMessage({
          orderId: currentThreadId,
          senderRole,
          senderName,
          msgType: 'image',
          text: file.name || 'Shared photo',
          mediaData: reader.result,
        });
        showToast('Photo Sent', 'Image saved in chat.', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleShareLocation = async (kind: 'live' | 'order') => {
    if (kind === 'order' && !isSupportThread) {
      await sendChatMessage({
        orderId: currentThreadId,
        senderRole,
        senderName,
        msgType: 'location',
        text: `Order #${currentThreadOrder.id} Route Pin`,
        lat: currentThreadOrder.pickupLat,
        lng: currentThreadOrder.pickupLng,
        address: currentThreadOrder.pickup,
      });
      showToast('Order Location Shared', 'Pickup & route pin posted to chat.', 'success');
      return;
    }

    const sendCoords = async (lat: number, lng: number, label: string) => {
      await sendChatMessage({
        orderId: currentThreadId,
        senderRole,
        senderName,
        msgType: 'location',
        text: 'Live GPS Location Pin',
        lat,
        lng,
        address: label,
      });
      showToast('Live GPS Pin Shared', 'Real coordinates posted in chat.', 'success');
    };

    const fallbackCoords = isSupportThread
      ? liveGpsCoords || resolvePlaceCoords('Dubai, UAE')
      : { lat: currentThreadOrder.dropoffLat, lng: currentThreadOrder.dropoffLng };
    const fallbackLabel = isSupportThread
      ? 'Customer Current Area (Dubai, UAE)'
      : currentThreadOrder.dropoff;

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => sendCoords(pos.coords.latitude, pos.coords.longitude, 'Current Live GPS Location'),
        () => sendCoords(fallbackCoords.lat, fallbackCoords.lng, fallbackLabel),
        { timeout: 4000 }
      );
    } else {
      await sendCoords(fallbackCoords.lat, fallbackCoords.lng, fallbackLabel);
    }
  };

  const clearRecordTimer = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
  };

  const stopMicMeter = () => {
    if (meterTimerRef.current) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (meterAudioCtxRef.current && meterAudioCtxRef.current.state !== 'closed') {
      meterAudioCtxRef.current.close().catch(() => undefined);
    }
    meterAudioCtxRef.current = null;
    setMicLevel(0);
  };

  const stopActiveMicStream = () => {
    stopMicMeter();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  // Query microphone permission status so we know whether to show the Allow Mic popup first
  useEffect(() => {
    let cancelled = false;
    let permStatus: PermissionStatus | null = null;
    const syncPerm = () => {
      if (!cancelled && permStatus) {
        setMicPermState(permStatus.state);
      }
    };
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((status) => {
          if (cancelled) return;
          permStatus = status;
          setMicPermState(status.state);
          status.addEventListener('change', syncPerm);
        })
        .catch(() => {
          // Permissions API for microphone unsupported (e.g. Safari) -> keep 'unknown'
        });
    }
    return () => {
      cancelled = true;
      if (permStatus) {
        permStatus.removeEventListener('change', syncPerm);
      }
      clearRecordTimer();
      stopActiveMicStream();
    };
  }, []);

  const sendVoicePayload = async (dur: number, mediaData: string, mimeType: string) => {
    if (recordSentRef.current || recordCancelledRef.current) return;
    recordSentRef.current = true;
    const safeDur = Math.max(1, dur);
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nowIso = new Date().toISOString();

    // Save to localStorage immediately so Play works right away even if network is slow
    const tempId = `voice_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let updatedMap = saveVoiceNoteToStorage({
      id: tempId,
      orderId: currentThreadId,
      senderRole,
      senderName,
      mediaData,
      mimeType,
      durationSec: safeDur,
      time: nowTime,
      createdAt: nowIso,
      synced: false,
    });
    setLocalVoiceMap({ ...updatedMap });

    const savedMsg = await sendChatMessage({
      orderId: currentThreadId,
      senderRole,
      senderName,
      msgType: 'voice',
      text: `Voice Message (${safeDur}s)`,
      mediaData,
      durationSec: safeDur,
    });

    if (savedMsg?.id) {
      const currentMap = loadVoiceNotesFromStorage();
      delete currentMap[tempId];
      try {
        window.localStorage.setItem(VOICE_STORAGE_KEY, JSON.stringify(currentMap));
      } catch {
        // ignore
      }
      updatedMap = saveVoiceNoteToStorage({
        id: savedMsg.id,
        orderId: currentThreadId,
        senderRole,
        senderName,
        mediaData,
        mimeType,
        durationSec: safeDur,
        time: savedMsg.time || nowTime,
        createdAt: savedMsg.createdAt || nowIso,
        synced: true,
      });
      setLocalVoiceMap({ ...updatedMap });
    }

    showToast('Voice Message Saved', `${safeDur}s voice saved & ready to play.`, 'success');
  };

  const startVoiceRecord = async () => {
    if (isRecordingRef.current || micRequesting) return;
    setActiveVoiceId(null);
    setRecordedVoiceDraft(null);
    setMicBlockedDetail('');
    recordCancelledRef.current = false;
    recordSentRef.current = false;
    chunksRef.current = [];
    recorderRef.current = null;
    stopActiveMicStream();

    setMicRequesting(true);
    const perm = await requestMicrophoneAccess();
    setMicRequesting(false);

    if (!perm.ok || !perm.stream) {
      isRecordingRef.current = false;
      setIsRecording(false);
      clearRecordTimer();
      stopActiveMicStream();
      setMicPermState('denied');
      setMicBlockedDetail(
        perm.message ||
          'Microphone access is blocked. Open Settings > App Permissions > Microphone to allow access, then tap Retry.'
      );
      setAllowMicModalOpen(true);
      return;
    }

    const stream = perm.stream;
    setMicPermState('granted');
    setAllowMicModalOpen(false);

    if (recordCancelledRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    let rec: MediaRecorder;
    const preferredMime = pickSupportedAudioMimeType();
    try {
      rec = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      try {
        rec = new MediaRecorder(stream);
      } catch (recErr) {
        stream.getTracks().forEach((t) => t.stop());
        setMicBlockedDetail(
          recErr instanceof Error
            ? `Audio recorder unavailable: ${recErr.message}`
            : 'Audio recorder could not initialize.'
        );
        setAllowMicModalOpen(true);
        return;
      }
    }

    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunksRef.current.push(e.data);
      }
    };

    rec.onerror = () => {
      if (isRecordingRef.current) {
        showToast('Recorder Error', 'Microphone recording stopped unexpectedly.', 'warning');
        cancelVoiceRecord();
      }
    };

    streamRef.current = stream;
    recorderRef.current = rec;

    try {
      rec.start(250);
    } catch {
      try {
        rec.start();
      } catch (startErr) {
        stopActiveMicStream();
        recorderRef.current = null;
        setMicBlockedDetail(
          startErr instanceof Error
            ? `Failed to start recording: ${startErr.message}`
            : 'Failed to start MediaRecorder.'
        );
        setAllowMicModalOpen(true);
        return;
      }
    }

    isRecordingRef.current = true;
    setIsRecording(true);
    setRecordSecs(0);
    recordStartRef.current = Date.now();

    clearRecordTimer();
    recordTimerRef.current = window.setInterval(() => {
      setRecordSecs(Math.max(0, Math.floor((Date.now() - recordStartRef.current) / 1000)));
    }, 250);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => undefined);
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        meterAudioCtxRef.current = ctx;
        const buf = new Uint8Array(analyser.frequencyBinCount);
        meterTimerRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(buf);
          let peak = 0;
          for (let i = 0; i < buf.length; i += 1) {
            const amp = Math.abs(buf[i] - 128);
            if (amp > peak) peak = amp;
          }
          setMicLevel(Math.min(100, Math.round((peak / 64) * 100)));
        }, 90);
      }
    } catch {
      // meter optional
    }
  };

  const handleMicTap = () => {
    if (isRecordingRef.current) {
      void stopVoiceRecord('send');
      return;
    }
    void startVoiceRecord();
  };

  const stopVoiceRecord = async (mode: 'send' | 'stopOnly' = 'send') => {
    if (!isRecordingRef.current && recordedVoiceDraft && mode === 'send') {
      const draft = recordedVoiceDraft;
      setRecordedVoiceDraft(null);
      await sendVoicePayload(draft.dur, draft.dataUrl, draft.mimeType);
      return;
    }
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    setIsRecording(false);
    clearRecordTimer();
    const dur = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));

    const activeRec = recorderRef.current;
    recorderRef.current = null;

    if (!activeRec) {
      stopActiveMicStream();
      return;
    }

    const finalizeBlob = () => {
      stopActiveMicStream();
      const recordedMime = activeRec.mimeType || chunksRef.current[0]?.type || 'audio/webm';
      const blob = new Blob(chunksRef.current, { type: recordedMime });
      if (blob.size === 0) {
        showToast(
          'No Audio Captured',
          'Voice note was empty. Please speak into the mic and try again.',
          'warning'
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.length > 24) {
          if (mode === 'stopOnly') {
            setRecordedVoiceDraft({ dur, dataUrl: reader.result, mimeType: recordedMime });
          } else {
            void sendVoicePayload(dur, reader.result, recordedMime);
          }
        }
      };
      reader.readAsDataURL(blob);
    };

    if (activeRec.state === 'inactive') {
      finalizeBlob();
      return;
    }

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        finalizeBlob();
        resolve();
      };
      const safetyTimer = window.setTimeout(done, 1500);
      activeRec.onstop = () => {
        window.clearTimeout(safetyTimer);
        done();
      };
      try {
        activeRec.stop();
      } catch {
        window.clearTimeout(safetyTimer);
        done();
      }
    });
  };

  const cancelVoiceRecord = () => {
    recordCancelledRef.current = true;
    isRecordingRef.current = false;
    setIsRecording(false);
    setRecordedVoiceDraft(null);
    clearRecordTimer();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    recorderRef.current = null;
    stopActiveMicStream();
    chunksRef.current = [];
  };

  if (showChatList) {
    const unreadTotalCount = customerThreads.filter((t) => t.hasUnread).length;
    return (
      <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24">
        <header className="bg-navy text-white px-4 pt-3 pb-3 shadow-md relative z-10">
          <div className="max-w-md mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate('customer-home')}
                aria-label="Back"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <span className="material-symbols-outlined text-lg">arrow_back</span>
              </button>
              <MainMenuButton showLabel={false} />
              <div className="min-w-0">
                <h1 className="font-headline text-title-lg text-white font-bold leading-none truncate">
                  Chats
                </h1>
                <p className="font-body text-[10px] text-orange tracking-wide uppercase font-semibold truncate">
                  100% In-App Private Chat • {customerThreads.length} Threads
                </p>
              </div>
            </div>
            {unreadTotalCount > 0 && (
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-red-500 text-white shrink-0">
                {unreadTotalCount} Unread
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 space-y-3 max-w-md mx-auto w-full">
          <div className="bg-navy/5 border border-navy/15 rounded-xl p-2 text-center text-[11px] text-slate-700 flex items-center justify-center gap-1.5">
            <span className="material-symbols-outlined text-orange text-sm">shield</span>
            <span className="font-semibold">100% In-App Private Chat - No Phone Numbers Shared</span>
          </div>

          <div className="flex items-center gap-2 bg-white border-2 border-slate-200 focus-within:border-orange rounded-xl px-3 py-2 shadow-2xs">
            <span className="material-symbols-outlined text-slate-400 text-lg shrink-0">search</span>
            <input
              type="text"
              value={chatSearch}
              onChange={(e) => setChatSearch(e.target.value)}
              placeholder="Search chat by name or order..."
              className="w-full bg-transparent text-xs font-semibold text-navy placeholder:text-slate-400 outline-none"
            />
            {chatSearch && (
              <button
                type="button"
                onClick={() => setChatSearch('')}
                className="text-slate-400 hover:text-navy text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {customerThreads.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-1.5">
              <span className="material-symbols-outlined text-3xl text-slate-400">forum</span>
              <p className="font-headline font-bold text-sm text-navy">No matching chats</p>
              <p className="text-xs text-slate-500">Try searching another driver name or clear search.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {customerThreads.map((t) => (
                <button
                  key={t.threadId}
                  type="button"
                  onClick={() => {
                    if (!t.isSupport) {
                      setActiveOrderId(t.threadId);
                    }
                    setChatThreadId(t.threadId);
                    markChatThreadRead(t.threadId);
                  }}
                  className={`w-full p-3 rounded-2xl border text-left flex items-center gap-3 shadow-2xs transition-all cursor-pointer ${
                    t.hasUnread
                      ? 'bg-orange/5 border-orange/50 hover:border-orange'
                      : 'bg-white border-slate-200 hover:border-navy/40'
                  }`}
                >
                  <div className="relative shrink-0">
                    {t.isSupport ? (
                      <div className="w-12 h-12 rounded-full bg-navy text-orange flex items-center justify-center border-2 border-orange shadow-xs">
                        <span className="material-symbols-outlined text-xl">support_agent</span>
                      </div>
                    ) : t.participantPhoto ? (
                      <img
                        src={t.participantPhoto}
                        alt={t.participantName}
                        className="w-12 h-12 rounded-full object-cover border-2 border-slate-200 shadow-xs"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-orange text-white flex items-center justify-center font-headline font-bold text-sm shadow-xs">
                        {t.participantName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    {t.hasUnread && (
                      <span
                        className="w-3 h-3 rounded-full bg-red-500 border-2 border-white absolute -top-0.5 -right-0.5"
                        title="Unread Message"
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <strong className="font-headline text-sm font-extrabold text-navy truncate">
                          {t.participantName}
                        </strong>
                        {t.hasUnread && (
                          <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                        )}
                      </div>
                      <span className="text-[10px] font-mono font-semibold text-slate-500 shrink-0">
                        {t.lastTime}
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-orange block truncate">
                      {t.subtitle}
                    </span>
                    <p
                      className={`text-xs truncate ${
                        t.hasUnread ? 'font-bold text-navy' : 'text-slate-600'
                      }`}
                    >
                      {t.lastText}
                    </p>
                  </div>

                  <span className="material-symbols-outlined text-slate-400 text-base shrink-0">
                    chevron_right
                  </span>
                </button>
              ))}
            </div>
          )}
        </main>

        <BottomNav active="chat" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface font-body antialiased flex flex-col justify-between pb-24">
      {/* HEADER */}
      <header className="bg-navy text-white px-4 pt-3 pb-3 shadow-md relative z-10">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (isCustomer) {
                  setChatThreadId(null);
                } else {
                  navigate(role === 'driver' ? 'driver-home' : 'customer-home');
                }
              }}
              aria-label="Back"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              title={isCustomer ? 'Back to Chat List' : 'Back'}
            >
              <span className="material-symbols-outlined text-lg">arrow_back</span>
            </button>
            <MainMenuButton showLabel={false} />
            <div className="flex items-center gap-2 min-w-0">
              {isSupportThread ? (
                <div className="w-9 h-9 rounded-full bg-orange text-white flex items-center justify-center shadow shrink-0">
                  <span className="material-symbols-outlined text-lg">support_agent</span>
                </div>
              ) : partnerPhoto ? (
                <img
                  src={partnerPhoto}
                  alt={partnerName}
                  className="w-9 h-9 rounded-full object-cover border border-white/30 shadow shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-orange text-white flex items-center justify-center font-headline text-sm font-bold shadow shrink-0">
                  {partnerName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="font-headline text-title-md text-white font-bold leading-none truncate">
                    {partnerName}
                  </h1>
                  <span className="text-[9px] bg-emerald-500 text-white font-bold px-1.5 py-0.5 rounded leading-none shrink-0">
                    Online
                  </span>
                </div>
                <p className="font-body text-[10px] text-slate-300 truncate">
                  {isSupportThread
                    ? 'SMART DRIVE Official Help Desk • Masked Privacy Chat'
                    : `Order #${currentThreadOrder.id} • Masked Privacy Chat`}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCallState('idle');
                setCallModalOpen(true);
              }}
              className="w-8 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow cursor-pointer"
              title="In-App Audio Call"
            >
              <span className="material-symbols-outlined text-base">call</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('orders')}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shadow cursor-pointer"
              title="Order List"
            >
              <span className="material-symbols-outlined text-base">receipt_long</span>
            </button>
          </div>
        </div>
      </header>

      {/* CHAT THREAD */}
      <main className="flex-1 p-4 space-y-3 max-w-md mx-auto w-full flex flex-col justify-between">
        <div className="bg-navy/5 border border-navy/15 rounded-xl p-2 text-center text-[11px] text-slate-700 flex items-center justify-center gap-1.5">
          <span className="material-symbols-outlined text-orange text-sm">shield</span>
          <span className="font-semibold">100% In-App Private Chat - No Phone Numbers Shared</span>
        </div>

        {(() => {
          const targetProfile = role === 'driver' ? activeDriver : activeCustomer;
          if (targetProfile.approvalStatus !== 'rejected' || !targetProfile.rejectionReason) return null;
          return (
            <div className="bg-red-50 border-2 border-red-300 rounded-xl p-3 text-xs text-red-950 space-y-1 shadow-xs">
              <div className="flex items-center gap-1.5 font-headline font-bold text-red-700 text-[11px] uppercase">
                <span className="material-symbols-outlined text-sm">report</span>
                <span>Admin Message • Rejection Reason</span>
              </div>
              <p className="font-semibold leading-snug">{targetProfile.rejectionReason}</p>
            </div>
          );
        })()}

        <div ref={scrollRef} className="space-y-3 flex-1 overflow-y-auto py-2 max-h-[62vh]">
          {orderMessages.map((msg) => {
            const isMine = msg.senderRole === senderRole;
            if (msg.msgType === 'location' && msg.lat && msg.lng) {
              return (
                <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`p-3 rounded-2xl shadow-sm max-w-[82%] space-y-1.5 ${
                      isMine
                        ? 'bg-navy text-white rounded-tr-none'
                        : 'bg-white border border-slate-200 text-navy rounded-tl-none'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-orange">
                      <span className="material-symbols-outlined text-sm">location_on</span>
                      <span>{msg.senderName} • Live Location</span>
                    </div>
                    <p className="text-xs font-semibold leading-snug">
                      {msg.address || msg.text || 'Shared Live Location'}
                    </p>
                    <span className="text-[10px] font-mono opacity-80 block">
                      {msg.lat.toFixed(5)}, {msg.lng.toFixed(5)}
                    </span>
                    <div className="flex items-center justify-between gap-3 pt-1 border-t border-white/15 text-[10px]">
                      <span className="opacity-70">{msg.time}</span>
                      <button
                        type="button"
                        onClick={() => navigate('map')}
                        className="text-orange font-bold underline cursor-pointer"
                      >
                        View on Map
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            if (msg.msgType === 'image' && msg.mediaData) {
              return (
                <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`p-2 rounded-2xl shadow-sm max-w-[78%] space-y-1 ${
                      isMine ? 'bg-navy text-white' : 'bg-white border border-slate-200 text-navy'
                    }`}
                  >
                    <span className="text-[10px] font-bold text-orange block px-1">{msg.senderName}</span>
                    <img
                      src={msg.mediaData}
                      alt={msg.text}
                      className="rounded-xl max-h-56 w-full object-cover"
                    />
                    <span className="text-[9px] opacity-70 block text-right px-1">{msg.time}</span>
                  </div>
                </div>
              );
            }

            if (msg.msgType === 'voice') {
              const savedAudio = localVoiceMap[msg.id]?.mediaData || msg.mediaData;
              const savedDur = msg.durationSec || localVoiceMap[msg.id]?.durationSec;
              return (
                <VoiceMessageBubble
                  key={msg.id}
                  msgId={msg.id}
                  senderName={msg.senderName}
                  mediaData={savedAudio}
                  durationSec={savedDur}
                  time={msg.time}
                  isMine={isMine}
                  isActive={activeVoiceId === msg.id}
                  onRequestPlay={(id) => setActiveVoiceId(id)}
                  onRequestPause={(id) =>
                    setActiveVoiceId((curr) => (curr === id ? null : curr))
                  }
                />
              );
            }

            return (
              <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`p-3 rounded-2xl shadow-sm max-w-[80%] space-y-1 ${
                    isMine
                      ? 'bg-navy text-white rounded-tr-none'
                      : 'bg-white border border-slate-200 text-navy rounded-tl-none'
                  }`}
                >
                  <span className="text-[10px] font-bold text-orange block">{msg.senderName}</span>
                  <p className="text-xs leading-snug">{msg.text}</p>
                  <span className="text-[9px] opacity-70 block text-right">{msg.time} ✓✓</span>
                </div>
              </div>
            );
          })}
        </div>

        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleImagePicked(e.target.files?.[0])}
        />

        {/* MESSAGE INPUT BAR (NO + BUTTON) */}
        <div className="bg-white rounded-2xl p-2 border border-slate-300 shadow-md flex items-center gap-1.5">
          {isRecording || recordedVoiceDraft ? (
            <>
              <button
                type="button"
                onClick={cancelVoiceRecord}
                className="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0 cursor-pointer border border-red-200"
                title="Delete recording"
                aria-label="Delete voice recording"
              >
                <span className="material-symbols-outlined text-base">delete</span>
              </button>
              <div className="flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 bg-red-50 border border-red-200 rounded-xl text-xs font-bold text-red-700 min-w-0">
                <span className="flex items-center gap-1.5 truncate font-mono tabular-nums">
                  {isRecording && (
                    <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping shrink-0" />
                  )}
                  <span className="truncate">
                    {isRecording
                      ? formatAudioSecs(recordSecs)
                      : `Ready ${formatAudioSecs(recordedVoiceDraft?.dur || 1)}`}
                  </span>
                </span>
                {isRecording && (
                  <div className="flex items-center gap-1 shrink-0">
                    <div className="w-9 h-2 bg-red-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full bg-red-600 transition-all duration-75 ${
                          micLevel > 75
                            ? 'w-full'
                            : micLevel > 50
                              ? 'w-3/4'
                              : micLevel > 25
                                ? 'w-1/2'
                                : micLevel > 8
                                  ? 'w-1/4'
                                  : 'w-1/12'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
              {isRecording && (
                <button
                  type="button"
                  onClick={() => void stopVoiceRecord('stopOnly')}
                  className="px-2.5 h-9 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-1 shrink-0 shadow cursor-pointer text-xs font-bold"
                  title="Stop Recording"
                  aria-label="Stop recording"
                >
                  <span className="material-symbols-outlined text-base">stop</span>
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void stopVoiceRecord('send')}
                className="px-3 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1 shrink-0 shadow cursor-pointer text-xs font-bold"
                title="Send Voice Message"
                aria-label="Send voice message"
              >
                <span className="material-symbols-outlined text-base">send</span>
                <span>Send</span>
              </button>
            </>
          ) : (
            <>
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendText();
                }}
                placeholder={`Message ${partnerName}...`}
                className="flex-1 bg-transparent px-3 py-1.5 text-xs text-navy outline-none"
              />

              {inputText.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSendText()}
                  className="w-9 h-9 rounded-xl bg-orange hover:bg-orange-dark text-white flex items-center justify-center shrink-0 shadow cursor-pointer"
                  aria-label="Send message"
                >
                  <span className="material-symbols-outlined text-base">send</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleMicTap}
                disabled={micRequesting}
                className={`px-2.5 h-9 rounded-xl text-white flex items-center justify-center gap-1 shrink-0 shadow cursor-pointer select-none transition-colors ${
                  isRecording
                    ? 'bg-red-600 animate-pulse'
                    : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95'
                }`}
                title="Tap to Record Voice Message"
                aria-label="Record voice message"
              >
                <span className="material-symbols-outlined text-base">mic</span>
                <span className="text-[10px] font-bold">Mic</span>
              </button>
            </>
          )}
        </div>

        {/* CHAT ACTIONS: PHOTOS (GALLERY) & LOCATION SEND */}
        <div className="flex items-center gap-2 text-xs font-bold text-navy">
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="flex-1 py-2 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <span className="material-symbols-outlined text-base">photo_library</span>
            <span>Photos</span>
          </button>
          <button
            type="button"
            onClick={() => handleShareLocation('live')}
            className="flex-1 py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <span className="material-symbols-outlined text-base">my_location</span>
            <span>Location Send</span>
          </button>
        </div>
      </main>

      {/* IN-APP AUDIO CALL MODAL (STARTS WITH DIAL / CALL BUTTON) */}
      {callModalOpen && (
        <div className="fixed inset-0 z-50 bg-navy/90 backdrop-blur-md p-4 flex items-center justify-center">
          <div className="bg-white rounded-3xl max-w-xs w-full p-5 text-center space-y-4 shadow-2xl border-2 border-emerald-500">
            <div className="w-20 h-20 rounded-full mx-auto bg-emerald-100 text-emerald-700 flex items-center justify-center border-4 border-emerald-400">
              <span className={`material-symbols-outlined text-4xl ${callState === 'ringing' ? 'animate-bounce' : ''}`}>
                {callState === 'connected' ? 'phone_in_talk' : 'call'}
              </span>
            </div>
            <div>
              <h3 className="font-headline font-bold text-navy text-base">{partnerName}</h3>
              <p className="text-xs text-slate-500">
                {callState === 'idle' && 'Private Masked Internet Audio Call'}
                {callState === 'ringing' && 'Ringing via SMART DRIVE VoIP...'}
                {callState === 'connected' &&
                  `Connected • ${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(
                    callSeconds % 60
                  ).padStart(2, '0')}`}
              </p>
            </div>

            {callState === 'idle' ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCallModalOpen(false)}
                  className="py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={startDialingCall}
                  className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-headline font-bold text-xs shadow flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">call</span>
                  <span>DIAL / CALL</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setCallMuted((v) => !v)}
                  className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
                    callMuted ? 'bg-amber-500 text-white' : 'bg-slate-200 text-navy'
                  }`}
                  title="Mute"
                >
                  <span className="material-symbols-outlined text-lg">{callMuted ? 'mic_off' : 'mic'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCallSpeaker((v) => !v)}
                  className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
                    callSpeaker ? 'bg-blue-600 text-white' : 'bg-slate-200 text-navy'
                  }`}
                  title="Speaker"
                >
                  <span className="material-symbols-outlined text-lg">volume_up</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCallState('idle');
                    setCallModalOpen(false);
                    showToast('Call Ended', 'Masked in-app VoIP call ended.', 'info');
                  }}
                  className="px-4 py-2.5 rounded-full bg-red-600 text-white font-bold text-xs flex items-center gap-1 shadow cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">call_end</span>
                  <span>End</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* BLOCKED MIC PERMISSION POPUP ([ Open Settings ] [ Retry ]) */}
      <MicPermissionModal
        isOpen={allowMicModalOpen}
        errorText={micBlockedDetail}
        retrying={micRequesting}
        onRetry={() => void startVoiceRecord()}
        onClose={() => {
          setAllowMicModalOpen(false);
          setMicBlockedDetail('');
        }}
      />

      <BottomNav active="chat" />
    </div>
  );
};
