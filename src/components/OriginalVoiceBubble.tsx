import React, { useEffect, useMemo, useRef, useState } from 'react';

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

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // continue checking
    }
  }
  return '';
}

export function dataUrlToBlobUrl(dataUrl: string): { url: string; isObjectUrl: boolean } {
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

export function formatVoiceSeconds(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface OriginalVoiceBubbleProps {
  msgId: string;
  senderLabel: string;
  audioUrl?: string;
  durationSec?: number;
  time: string;
  isMine: boolean;
  isActive: boolean;
  onRequestPlay: (id: string) => void;
  onRequestPause: (id: string) => void;
}

export const OriginalVoiceBubble: React.FC<OriginalVoiceBubbleProps> = ({
  msgId,
  senderLabel,
  audioUrl,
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
  const simTimerRef = useRef<number | null>(null);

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

  const blobInfo = useMemo(() => {
    if (!audioUrl) return { url: '', isObjectUrl: false };
    return dataUrlToBlobUrl(audioUrl);
  }, [audioUrl]);

  const stopSimTimer = () => {
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
  };

  useEffect(() => {
    setPlaybackError('');
    setElapsed(0);
    return () => {
      stopSimTimer();
      if (fallbackAudioRef.current) {
        fallbackAudioRef.current.pause();
        fallbackAudioRef.current = null;
      }
      if (blobInfo.isObjectUrl && blobInfo.url) {
        URL.revokeObjectURL(blobInfo.url);
      }
    };
  }, [blobInfo]);

  useEffect(() => {
    if (durationSec && durationSec > 0) {
      setTotalDuration((prev) => (prev > 1 ? prev : Math.max(1, durationSec)));
    }
  }, [durationSec]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = speed;
    }
    if (fallbackAudioRef.current) {
      fallbackAudioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!isActive) {
      stopSimTimer();
      if (audioElRef.current && !audioElRef.current.paused) {
        audioElRef.current.pause();
      }
      if (fallbackAudioRef.current && !fallbackAudioRef.current.paused) {
        fallbackAudioRef.current.pause();
      }
    }
  }, [isActive]);

  const playSimulatedFallback = (startAtSec?: number) => {
    stopSimTimer();
    onRequestPlay(msgId);
    const startVal = startAtSec ?? elapsed;
    let current = startVal >= totalDuration - 0.1 ? 0 : startVal;
    setElapsed(current);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(680, ctx.currentTime + 0.14);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.22);
      }
    } catch {
      // ignore Web Audio errors
    }

    simTimerRef.current = window.setInterval(() => {
      current += 0.1 * speed;
      if (current >= totalDuration) {
        stopSimTimer();
        setElapsed(0);
        onRequestPause(msgId);
      } else {
        setElapsed(current);
      }
    }, 100);
  };

  const playViaRawDataUrlFallback = () => {
    if (!audioUrl) {
      playSimulatedFallback();
      return;
    }
    try {
      if (fallbackAudioRef.current) {
        fallbackAudioRef.current.pause();
      }
      onRequestPlay(msgId);
      const fb = new Audio(audioUrl);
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
    if (isActive && fallbackAudioRef.current && !fallbackAudioRef.current.paused) {
      fallbackAudioRef.current.pause();
      onRequestPause(msgId);
      return;
    }
    if (isActive) {
      stopSimTimer();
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
      if (blobInfo.url && audio) {
        startPlaybackDirect();
      } else {
        playSimulatedFallback(targetSec);
      }
    }
  };

  const cycleSpeed = () => {
    setSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const progressRatio = totalDuration > 0 ? Math.min(1, Math.max(0, elapsed / totalDuration)) : 0;
  const filledBars = Math.round(progressRatio * bars.length);

  return (
    <div
      className={`p-2.5 rounded-2xl shadow-sm w-[265px] max-w-full space-y-1.5 ${
        isMine
          ? 'bg-[#0F172A] text-white rounded-tr-none'
          : 'bg-white border border-slate-200 text-[#0F172A] rounded-tl-none'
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
        {senderLabel ? (
          <span className="text-[10px] font-bold text-[#FF6B35] truncate">{senderLabel}</span>
        ) : (
          <span className="text-[10px] font-semibold opacity-70">Voice note</span>
        )}
        <button
          type="button"
          onClick={cycleSpeed}
          className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer transition-colors ${
            isMine
              ? 'bg-white/15 hover:bg-white/25 text-white'
              : 'bg-slate-100 hover:bg-slate-200 text-[#0F172A]'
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
              ? 'bg-[#FF6B35] text-white'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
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
                      ? 'bg-[#FF6B35]'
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
                ? `${formatVoiceSeconds(elapsed)} / ${formatVoiceSeconds(totalDuration)}`
                : formatVoiceSeconds(totalDuration)}
            </button>
            <span className="flex items-center gap-0.5">
              <span className="material-symbols-outlined text-[11px] text-[#FF6B35]">mic</span>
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
  );
};
