// iPhone Default Bell ("Tri-tone") Notification Sound Helper
// Uses /assets/iphone_bell.wav on Android & Web and unlocks a shared Web AudioContext
// on the user's first interaction so async SSE/polling incoming-order bells always ring.

import { safeVibrate } from './safeVibrate';

export const IPHONE_BELL_AUDIO_URL = '/assets/iphone_bell.wav';

let cachedAudio: HTMLAudioElement | null = null;
let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
let pendingBellOnUnlock = false;
let lastBellPlayedAt = 0;
const recentOrderBellMap = new Map<string, number>();
const activeSynthGains = new Set<GainNode>();
const activeSynthOscillators = new Set<OscillatorNode>();

const MAX_ORDER_RING_DURATION_MS = 30_000;
const SILENCED_ORDERS_SESSION_KEY = 'sc_silenced_order_rings_v1';
const STARTED_ORDERS_SESSION_KEY = 'sc_started_order_rings_v1';

function readSessionIdSet(key: string): Set<string> {
  const out = new Set<string>();
  if (typeof window === 'undefined') return out;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return out;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const s = String(item || '').trim();
        if (s) out.add(s);
      }
    }
  } catch {
    // ignore storage errors
  }
  return out;
}

function writeSessionIdSet(key: string, set: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const arr = Array.from(set).slice(-300);
    if (arr.length < set.size) {
      set.clear();
      arr.forEach((id) => set.add(id));
    }
    window.sessionStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // ignore storage errors
  }
}

const silencedPartnerOrderIds = readSessionIdSet(SILENCED_ORDERS_SESSION_KEY);
const ringStartedPartnerOrderIds = readSessionIdSet(STARTED_ORDERS_SESSION_KEY);
const silencedDeliveryOfferKeys = new Set<string>();

function trackSynthNode(osc: OscillatorNode, gain?: GainNode): void {
  activeSynthOscillators.add(osc);
  if (gain) activeSynthGains.add(gain);
  osc.onended = () => {
    activeSynthOscillators.delete(osc);
    if (gain) activeSynthGains.delete(gain);
  };
}

export function haltCurrentOrderRingAudio(): void {
  if (typeof window === 'undefined') return;
  pendingBellOnUnlock = false;
  safeVibrate(0);
  try {
    if (cachedAudio) {
      cachedAudio.pause();
      cachedAudio.currentTime = 0;
    }
  } catch {
    // ignore HTMLAudio stop errors
  }
  try {
    const ctx = sharedAudioCtx;
    const nowT = ctx ? ctx.currentTime : 0;
    for (const gain of activeSynthGains) {
      try {
        gain.gain.cancelScheduledValues(nowT);
        gain.gain.setValueAtTime(0, nowT);
        gain.disconnect();
      } catch {
        // ignore gain disconnect errors
      }
    }
    activeSynthGains.clear();
    for (const osc of activeSynthOscillators) {
      try {
        osc.stop(nowT);
        osc.disconnect();
      } catch {
        // ignore oscillator stop errors
      }
    }
    activeSynthOscillators.clear();
  } catch {
    // ignore Web Audio stop errors
  }
}

export function isPartnerOrderRingSilenced(orderId?: string | null): boolean {
  const clean = String(orderId || '').trim();
  if (!clean) return false;
  return silencedPartnerOrderIds.has(clean);
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function getBellAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!cachedAudio) {
    const audio = new Audio(IPHONE_BELL_AUDIO_URL);
    audio.preload = 'auto';
    audio.volume = 1;
    audio.setAttribute('playsinline', 'true');
    cachedAudio = audio;
  }
  return cachedAudio;
}

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function playIphoneTriToneSynth(): boolean {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    // Classic iPhone Tri-tone ascending glassy bell: Bb5 -> F6 -> Bb6
    const notes = [
      { freq: 932.33, offset: 0, duration: 0.28 },
      { freq: 1396.91, offset: 0.115, duration: 0.28 },
      { freq: 1864.66, offset: 0.23, duration: 0.58 },
    ];

    notes.forEach((n) => {
      const start = ctx.currentTime + n.offset;
      const oscMain = ctx.createOscillator();
      const oscHarm = ctx.createOscillator();
      const gain = ctx.createGain();

      oscMain.type = 'sine';
      oscMain.frequency.setValueAtTime(n.freq, start);

      oscHarm.type = 'sine';
      oscHarm.frequency.setValueAtTime(n.freq * 2, start);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.32, start);
      harmGain.gain.exponentialRampToValueAtTime(0.001, start + n.duration * 0.7);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.34, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + n.duration);

      oscMain.connect(gain);
      oscHarm.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(ctx.destination);

      oscMain.start(start);
      oscHarm.start(start);
      trackSynthNode(oscMain, gain);
      trackSynthNode(oscHarm, harmGain);
      oscMain.stop(start + n.duration + 0.02);
      oscHarm.stop(start + n.duration + 0.02);
    });
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

/**
 * Unlock both HTMLAudio playback and a shared Web AudioContext on user interaction
 * so iOS Safari, Android Chrome, and Desktop permit instant bell sound playback when
 * push/SSE/polling order notifications arrive later.
 */
export function setupNotificationAudioUnlock(): () => void {
  if (typeof window === 'undefined') return () => {};
  getBellAudioElement();
  if (audioUnlocked && sharedAudioCtx?.state === 'running') return () => {};

  const checkFullyUnlocked = () => {
    if (sharedAudioCtx?.state === 'running' && audioUnlocked) {
      cleanup();
    }
  };

  const unlock = () => {
    let ctxOk = false;
    try {
      const ctx = getSharedAudioContext();
      if (ctx) {
        if (ctx.state === 'suspended') {
          void ctx.resume().then(() => {
            checkFullyUnlocked();
            if (pendingBellOnUnlock) {
              pendingBellOnUnlock = false;
              playIphoneBellSound({ bypassDebounce: true });
            }
          }).catch(() => {});
        } else if (ctx.state === 'running') {
          ctxOk = true;
        }
        const silentOsc = ctx.createOscillator();
        const silentGain = ctx.createGain();
        silentGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        silentOsc.connect(silentGain);
        silentGain.connect(ctx.destination);
        silentOsc.start(ctx.currentTime);
        silentOsc.stop(ctx.currentTime + 0.01);
      }
    } catch {
      // ignore AudioContext unlock errors
    }

    try {
      const target = getBellAudioElement();
      if (target) {
        const prevMuted = target.muted;
        const prevVol = target.volume;
        target.muted = true;
        target.volume = 0;
        const p = target.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            target.pause();
            target.currentTime = 0;
            target.muted = prevMuted;
            target.volume = prevVol;
            audioUnlocked = true;
            if (ctxOk) cleanup();
            if (pendingBellOnUnlock) {
              pendingBellOnUnlock = false;
              playIphoneBellSound({ bypassDebounce: true });
            }
          }).catch(() => {
            target.muted = prevMuted;
            target.volume = prevVol;
          });
        } else {
          target.muted = prevMuted;
          target.volume = prevVol;
          audioUnlocked = true;
          if (ctxOk) cleanup();
        }
      }
    } catch {
      // ignore unlock errors
    }
  };

  const cleanup = () => {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('click', unlock, true);
    window.removeEventListener('touchend', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };

  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('click', unlock, { capture: true, passive: true });
  window.addEventListener('touchend', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });

  return cleanup;
}

/**
 * Play the iPhone default bell / Tri-tone notification sound (plus gentle vibration on mobile).
 * Deduplicates rapid calls for the same orderId within 900ms so simultaneous listeners
 * (App + screen + PartnerPortalModal) don't restart audio mid-chime, while separate orders ring freely.
 */
export function playIphoneBellSound(options?: {
  bypassDebounce?: boolean;
  orderId?: string;
  forceReplay?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const cleanOrderId = String(options?.orderId || '').trim();
  const isTrackableOrderId =
    Boolean(cleanOrderId) &&
    !cleanOrderId.startsWith('test-') &&
    !cleanOrderId.startsWith('completed-') &&
    !cleanOrderId.startsWith('cust-done-');

  if (isTrackableOrderId && !options?.forceReplay && silencedPartnerOrderIds.has(cleanOrderId)) {
    return;
  }

  if (options?.orderId) {
    const prevOrderBellAt = recentOrderBellMap.get(options.orderId) ?? 0;
    if (!options.bypassDebounce && now - prevOrderBellAt < 900) {
      return;
    }
    recentOrderBellMap.set(options.orderId, now);
    if (recentOrderBellMap.size > 100) {
      for (const [k, ts] of recentOrderBellMap.entries()) {
        if (now - ts > 30000) recentOrderBellMap.delete(k);
      }
    }
  } else if (!options?.bypassDebounce && now - lastBellPlayedAt < 350) {
    return;
  }
  lastBellPlayedAt = now;

  safeVibrate([260, 100, 260, 100, 320]);

  try {
    const audio = getBellAudioElement();
    if (audio) {
      audio.muted = false;
      audio.volume = 1;
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          const playedSynth = playIphoneTriToneSynth();
          if (!playedSynth) {
            pendingBellOnUnlock = true;
          }
        });
      }
      return;
    }
  } catch {
    // fallback below
  }

  const playedSynth = playIphoneTriToneSynth();
  if (!playedSynth) {
    pendingBellOnUnlock = true;
  }
}

const pushedOrderNotificationAt = new Map<string, number>();

export function requestPartnerNotificationPermission(): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    if (Notification.permission === 'default') {
      void Notification.requestPermission().catch(() => {});
    }
  } catch {
    // ignore permission prompt restrictions in iframes
  }
}

export function triggerPartnerPushNotification(options: {
  title: string;
  body: string;
  orderId?: string;
}): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  const key = options.orderId || `${options.title}:${options.body}`;
  const now = Date.now();
  const prev = pushedOrderNotificationAt.get(key) ?? 0;
  if (now - prev < 4000) return;
  pushedOrderNotificationAt.set(key, now);
  if (pushedOrderNotificationAt.size > 100) {
    for (const [k, ts] of pushedOrderNotificationAt.entries()) {
      if (now - ts > 60000) pushedOrderNotificationAt.delete(k);
    }
  }

  try {
    if (Notification.permission === 'granted') {
      const notif = new Notification(options.title, {
        body: options.body,
        icon: '/assets/services/svc_homeservices.jpg',
        tag: options.orderId ? `sc-order-${options.orderId}` : undefined,
        requireInteraction: true,
      });
      notif.onclick = () => {
        try {
          window.focus();
          notif.close();
        } catch {
          // ignore
        }
      };
    }
  } catch {
    // ignore browser notification failures in restricted iframes
  }
}

let spaAlarmIntervalId: number | null = null;
let spaAlarmTimeoutId: number | null = null;

function playUrgentAlarmCycle(): void {
  safeVibrate([450, 180, 450, 180, 600]);

  try {
    const audio = getBellAudioElement();
    if (audio) {
      audio.muted = false;
      audio.volume = 1;
      audio.currentTime = 0;
      void audio.play().catch(() => {});
    }
  } catch {
    // ignore HTMLAudio errors
  }

  // Loud dual-tone Web Audio siren/alarm so timer alert cuts through clearly
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const bursts = [
      { f1: 880, f2: 1318.5, offset: 0, dur: 0.24 },
      { f1: 1046.5, f2: 1567.98, offset: 0.28, dur: 0.24 },
      { f1: 1174.66, f2: 1760, offset: 0.56, dur: 0.36 },
    ];
    for (const b of bursts) {
      const start = ctx.currentTime + b.offset;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(b.f1, start);
      osc2.frequency.setValueAtTime(b.f2, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.55, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + b.dur);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + b.dur + 0.02);
      osc2.stop(start + b.dur + 0.02);
    }
  } catch {
    // ignore Web Audio errors
  }
}

export function stopSpaAlarmRingLoop(): void {
  if (typeof window === 'undefined') return;
  if (spaAlarmIntervalId !== null) {
    window.clearInterval(spaAlarmIntervalId);
    spaAlarmIntervalId = null;
  }
  if (spaAlarmTimeoutId !== null) {
    window.clearTimeout(spaAlarmTimeoutId);
    spaAlarmTimeoutId = null;
  }
  safeVibrate(0);
  try {
    if (cachedAudio) {
      cachedAudio.pause();
      cachedAudio.currentTime = 0;
    }
  } catch {
    // ignore
  }
}

export function startSpaAlarmRingLoop(durationMs = 10000): void {
  if (typeof window === 'undefined') return;
  stopSpaAlarmRingLoop();
  playUrgentAlarmCycle();
  spaAlarmIntervalId = window.setInterval(() => {
    playUrgentAlarmCycle();
  }, 1350);
  spaAlarmTimeoutId = window.setTimeout(() => {
    stopSpaAlarmRingLoop();
  }, Math.max(5000, durationMs));
}

export function playSpaFiveMinWarningChime(): void {
  if (typeof window === 'undefined') return;
  safeVibrate([220, 120, 220]);
  playIphoneBellSound({ bypassDebounce: true });
}

export type DeliveryRingtoneId =
  | 'iphone_tritone'
  | 'classic_bell'
  | 'digital_dispatch'
  | 'urgent_double_ring'
  | 'soft_chime';

export const DELIVERY_RINGTONE_STORAGE_KEY = 'sc_delivery_ringtone_v1';

export const DELIVERY_RINGTONE_OPTIONS: ReadonlyArray<{
  id: DeliveryRingtoneId;
  label: string;
  description: string;
}> = [
  {
    id: 'iphone_tritone',
    label: 'iPhone Tri-Tone (Default)',
    description: 'Signature crisp 3-note ascending bell',
  },
  {
    id: 'classic_bell',
    label: 'Classic Rider Bell',
    description: 'Bright metallic ring-ring delivery bell',
  },
  {
    id: 'digital_dispatch',
    label: 'Digital Dispatch Ping',
    description: 'Modern fast dual-pulse order alert',
  },
  {
    id: 'urgent_double_ring',
    label: 'Loud Urgent Dispatch',
    description: 'High-volume dual-tone dispatch alarm',
  },
  {
    id: 'soft_chime',
    label: 'Soft Glass Chime',
    description: 'Gentle warm harmonic chime',
  },
];

export function getSelectedDeliveryRingtone(riderId?: string): DeliveryRingtoneId {
  if (typeof window === 'undefined') return 'iphone_tritone';
  try {
    const key = riderId ? `${DELIVERY_RINGTONE_STORAGE_KEY}_${riderId}` : DELIVERY_RINGTONE_STORAGE_KEY;
    const raw =
      window.localStorage.getItem(key) ||
      window.localStorage.getItem(DELIVERY_RINGTONE_STORAGE_KEY);
    if (
      raw === 'iphone_tritone' ||
      raw === 'classic_bell' ||
      raw === 'digital_dispatch' ||
      raw === 'urgent_double_ring' ||
      raw === 'soft_chime'
    ) {
      return raw;
    }
  } catch {
    // ignore storage read error
  }
  return 'iphone_tritone';
}

export function setSelectedDeliveryRingtone(
  ringtoneId: DeliveryRingtoneId,
  riderId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DELIVERY_RINGTONE_STORAGE_KEY, ringtoneId);
    if (riderId) {
      window.localStorage.setItem(`${DELIVERY_RINGTONE_STORAGE_KEY}_${riderId}`, ringtoneId);
    }
  } catch {
    // ignore storage write error
  }
}

function playSynthSequence(
  notes: Array<{
    freq: number;
    freq2?: number;
    offset: number;
    duration: number;
    type?: OscillatorType;
    volume?: number;
  }>
): boolean {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    notes.forEach((n) => {
      const start = ctx.currentTime + n.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type || 'sine';
      osc.frequency.setValueAtTime(n.freq, start);

      const peak = n.volume ?? 0.38;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + n.duration);

      osc.connect(gain);
      if (n.freq2) {
        const osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(n.freq2, start);
        osc2.connect(gain);
        trackSynthNode(osc2, gain);
        osc2.start(start);
        osc2.stop(start + n.duration + 0.02);
      }
      gain.connect(ctx.destination);
      trackSynthNode(osc, gain);
      osc.start(start);
      osc.stop(start + n.duration + 0.02);
    });
    return true;
  } catch {
    return false;
  }
}

export function playSelectedDeliveryRingtone(options?: {
  bypassDebounce?: boolean;
  orderId?: string;
  riderId?: string;
  ringtoneOverride?: DeliveryRingtoneId;
}): void {
  if (typeof window === 'undefined') return;
  const ringtone = options?.ringtoneOverride || getSelectedDeliveryRingtone(options?.riderId);

  if (ringtone === 'iphone_tritone') {
    playIphoneBellSound({
      bypassDebounce: options?.bypassDebounce,
      orderId: options?.orderId,
    });
    return;
  }

  const now = Date.now();
  if (options?.orderId) {
    const prev = recentOrderBellMap.get(options.orderId) ?? 0;
    if (!options.bypassDebounce && now - prev < 900) return;
    recentOrderBellMap.set(options.orderId, now);
  } else if (!options?.bypassDebounce && now - lastBellPlayedAt < 300) {
    return;
  }
  lastBellPlayedAt = now;

  safeVibrate([260, 100, 260, 100, 320]);

  if (ringtone === 'classic_bell') {
    playSynthSequence([
      { freq: 1567.98, freq2: 3135.96, offset: 0, duration: 0.14, type: 'triangle', volume: 0.42 },
      { freq: 1567.98, freq2: 3135.96, offset: 0.16, duration: 0.14, type: 'triangle', volume: 0.42 },
      { freq: 1567.98, freq2: 3135.96, offset: 0.36, duration: 0.22, type: 'triangle', volume: 0.45 },
      { freq: 1975.53, freq2: 3951.07, offset: 0.54, duration: 0.45, type: 'sine', volume: 0.36 },
    ]);
  } else if (ringtone === 'digital_dispatch') {
    playSynthSequence([
      { freq: 880, offset: 0, duration: 0.11, type: 'square', volume: 0.2 },
      { freq: 1174.66, offset: 0.13, duration: 0.11, type: 'square', volume: 0.22 },
      { freq: 1567.98, offset: 0.26, duration: 0.24, type: 'triangle', volume: 0.38 },
      { freq: 1760, offset: 0.52, duration: 0.34, type: 'sine', volume: 0.38 },
    ]);
  } else if (ringtone === 'urgent_double_ring') {
    playUrgentAlarmCycle();
  } else {
    // soft_chime
    playSynthSequence([
      { freq: 523.25, freq2: 1046.5, offset: 0, duration: 0.38, type: 'sine', volume: 0.3 },
      { freq: 659.25, freq2: 1318.51, offset: 0.16, duration: 0.42, type: 'sine', volume: 0.32 },
      { freq: 783.99, freq2: 1567.98, offset: 0.32, duration: 0.55, type: 'sine', volume: 0.34 },
    ]);
  }
}

let deliveryOfferIntervalId: number | null = null;
let deliveryOfferTimeoutId: number | null = null;
let activeDeliveryOfferLoopKey: string | null = null;

export function stopDeliveryOfferRingLoop(): void {
  if (typeof window === 'undefined') return;
  if (deliveryOfferIntervalId !== null) {
    window.clearInterval(deliveryOfferIntervalId);
    deliveryOfferIntervalId = null;
  }
  if (deliveryOfferTimeoutId !== null) {
    window.clearTimeout(deliveryOfferTimeoutId);
    deliveryOfferTimeoutId = null;
  }
  activeDeliveryOfferLoopKey = null;
  haltCurrentOrderRingAudio();
}

export function silenceDeliveryOfferRing(offerKeyOrOrderId: string | string[]): void {
  const list = Array.isArray(offerKeyOrOrderId) ? offerKeyOrOrderId : [offerKeyOrOrderId];
  list.forEach((item) => {
    const clean = String(item || '').trim();
    if (clean) silencedDeliveryOfferKeys.add(clean);
  });
  stopDeliveryOfferRingLoop();
}

/**
 * Repeats the Delivery Boy's selected ringtone once per unique offer for up to 30 seconds
 * (or until stopped immediately on accept, reject, pass, offline, or expiry).
 */
export function startDeliveryOfferRingLoop(options: {
  orderId: string;
  riderId?: string;
  ringtoneId?: DeliveryRingtoneId;
  offerKey?: string;
  durationMs?: number;
}): void {
  if (typeof window === 'undefined') return;
  const baseOfferKey = String(options.offerKey || options.orderId || '').trim();
  const loopKey = `${baseOfferKey}:${options.riderId || ''}:${options.ringtoneId || ''}`;
  if (
    (baseOfferKey && silencedDeliveryOfferKeys.has(baseOfferKey)) ||
    silencedDeliveryOfferKeys.has(loopKey)
  ) {
    return;
  }
  if (activeDeliveryOfferLoopKey === loopKey && deliveryOfferIntervalId !== null) {
    return;
  }
  stopDeliveryOfferRingLoop();
  activeDeliveryOfferLoopKey = loopKey;

  const ringOnce = () => {
    try {
      playSelectedDeliveryRingtone({
        bypassDebounce: true,
        orderId: options.orderId,
        riderId: options.riderId,
        ringtoneOverride: options.ringtoneId,
      });
    } catch {
      // ignore audio playback failure
    }
  };

  ringOnce();
  deliveryOfferIntervalId = window.setInterval(ringOnce, 1800);
  const safeDuration = Math.max(
    1000,
    Math.min(MAX_ORDER_RING_DURATION_MS, Number(options.durationMs ?? MAX_ORDER_RING_DURATION_MS))
  );
  deliveryOfferTimeoutId = window.setTimeout(() => {
    if (baseOfferKey) silencedDeliveryOfferKeys.add(baseOfferKey);
    silencedDeliveryOfferKeys.add(loopKey);
    stopDeliveryOfferRingLoop();
  }, safeDuration);
}

export type PartnerOrderNotificationMode = '30s' | 'until-action' | 'three-chimes';

export function getNotificationModeForService(
  serviceId?: string | null
): PartnerOrderNotificationMode {
  const clean = String(serviceId || '').trim().toLowerCase();
  if (clean === 'eats' || clean === 'mart') return 'until-action';
  if (clean === 'marketplace') return 'three-chimes';
  return '30s';
}

export interface PartnerRingEntry {
  id: string;
  mode: PartnerOrderNotificationMode;
}

let partnerOrderIntervalId: number | null = null;
let partnerOrderTimeoutId: number | null = null;
let lastPartnerOrderLoopKey: string | null = null;
let currentLoopMode: PartnerOrderNotificationMode | null = null;
const partnerRingSources = new Map<string, PartnerRingEntry[]>();
const activePartnerRingOrderIds = new Set<string>();
const activePartnerRingEntries = new Map<string, PartnerOrderNotificationMode>();
const threeChimeStartedOrders = new Set<string>();
const threeChimeTimersByOrder = new Map<string, number[]>();

function clearThreeChimeTimers(orderId?: string): void {
  if (typeof window === 'undefined') return;
  if (orderId) {
    const timers = threeChimeTimersByOrder.get(orderId);
    if (timers) {
      timers.forEach((tid) => window.clearTimeout(tid));
      threeChimeTimersByOrder.delete(orderId);
    }
    return;
  }
  for (const timers of threeChimeTimersByOrder.values()) {
    timers.forEach((tid) => window.clearTimeout(tid));
  }
  threeChimeTimersByOrder.clear();
}

export function triggerMarketplaceThreeChimes(
  orderId: string,
  options?: { soundEnabled?: boolean }
): void {
  if (typeof window === 'undefined') return;
  const clean = String(orderId || '').trim();
  if (!clean) return;
  if (options?.soundEnabled === false) return;
  if (silencedPartnerOrderIds.has(clean)) return;
  if (threeChimeStartedOrders.has(clean)) return;

  threeChimeStartedOrders.add(clean);
  ringStartedPartnerOrderIds.add(clean);
  writeSessionIdSet(STARTED_ORDERS_SESSION_KEY, ringStartedPartnerOrderIds);

  const now = Date.now();
  const chime1AlreadyPlayed = now - (recentOrderBellMap.get(clean) ?? 0) < 1200;

  if (!chime1AlreadyPlayed) {
    playIphoneBellSound({ bypassDebounce: true, orderId: clean });
  }

  const scheduledTimers: number[] = [];
  const t2 = window.setTimeout(() => {
    if (silencedPartnerOrderIds.has(clean)) return;
    playIphoneBellSound({ bypassDebounce: true, orderId: clean });
  }, 1500);
  const t3 = window.setTimeout(() => {
    if (silencedPartnerOrderIds.has(clean)) return;
    playIphoneBellSound({ bypassDebounce: true, orderId: clean });
  }, 3000);
  const tFinish = window.setTimeout(() => {
    silencedPartnerOrderIds.add(clean);
    writeSessionIdSet(SILENCED_ORDERS_SESSION_KEY, silencedPartnerOrderIds);
    clearThreeChimeTimers(clean);
  }, 4200);

  scheduledTimers.push(t2, t3, tFinish);
  threeChimeTimersByOrder.set(clean, scheduledTimers);
}

export function stopPartnerOrderRingLoop(): void {
  if (typeof window === 'undefined') return;
  if (partnerOrderIntervalId !== null) {
    window.clearInterval(partnerOrderIntervalId);
    partnerOrderIntervalId = null;
  }
  if (partnerOrderTimeoutId !== null) {
    window.clearTimeout(partnerOrderTimeoutId);
    partnerOrderTimeoutId = null;
  }
  clearThreeChimeTimers();
  activePartnerRingOrderIds.clear();
  activePartnerRingEntries.clear();
  lastPartnerOrderLoopKey = null;
  currentLoopMode = null;
  haltCurrentOrderRingAudio();
}

/**
 * Immediately silences ringtone playback for the given order ID(s) when a partner taps
 * Pass / Decline / Reject / Accept / Grab Order so no active or synced view keeps ringing.
 */
export function silencePartnerOrderRing(orderIdOrIds: string | string[]): void {
  if (typeof window === 'undefined') return;
  const list = Array.isArray(orderIdOrIds) ? orderIdOrIds : [orderIdOrIds];
  const removedIds = new Set<string>();
  for (const raw of list) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    removedIds.add(clean);
    silencedPartnerOrderIds.add(clean);
    ringStartedPartnerOrderIds.add(clean);
    threeChimeStartedOrders.add(clean);
    clearThreeChimeTimers(clean);
    activePartnerRingOrderIds.delete(clean);
    activePartnerRingEntries.delete(clean);
  }
  if (removedIds.size > 0) {
    writeSessionIdSet(SILENCED_ORDERS_SESSION_KEY, silencedPartnerOrderIds);
    writeSessionIdSet(STARTED_ORDERS_SESSION_KEY, ringStartedPartnerOrderIds);
    for (const [sourceId, entries] of partnerRingSources.entries()) {
      const nextEntries = entries.filter((e) => !removedIds.has(e.id));
      if (nextEntries.length > 0) {
        partnerRingSources.set(sourceId, nextEntries);
      } else {
        partnerRingSources.delete(sourceId);
      }
    }
  }
  stopPartnerOrderRingLoop();
}

export function resetPartnerOrderRingStateForOrder(orderId: string): void {
  const clean = String(orderId || '').trim();
  if (!clean) return;
  silencedPartnerOrderIds.delete(clean);
  ringStartedPartnerOrderIds.delete(clean);
  threeChimeStartedOrders.delete(clean);
  clearThreeChimeTimers(clean);
  activePartnerRingOrderIds.delete(clean);
  activePartnerRingEntries.delete(clean);
  recentOrderBellMap.delete(clean);
  if (typeof window !== 'undefined') {
    writeSessionIdSet(SILENCED_ORDERS_SESSION_KEY, silencedPartnerOrderIds);
    writeSessionIdSet(STARTED_ORDERS_SESSION_KEY, ringStartedPartnerOrderIds);
  }
}

/**
 * Plays the Partner order ringtone according to service mode:
 * - 'until-action' (Eats, Mart): repeats continuously until Accept / Reject / Pass / Mute / Offline
 * - '30s' (Home Service, Smart Drive, Delivery Boy, Taxi, Spa): repeats up to 30 seconds
 * - 'three-chimes' (Marketplace): plays 3 chimes and stops automatically
 */
export function startPartnerOrderRingLoop(options?: {
  orderKey?: string;
  orderIds?: string[];
  mode?: PartnerOrderNotificationMode;
  skipInitialTick?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const nextKey = options?.orderKey || 'pending';
  const mode: PartnerOrderNotificationMode = options?.mode || '30s';
  const incomingIds = (options?.orderIds || [])
    .map((id) => String(id || '').trim())
    .filter((id) => Boolean(id) && !silencedPartnerOrderIds.has(id));

  if (options?.orderIds && incomingIds.length === 0) {
    stopPartnerOrderRingLoop();
    return;
  }

  if (mode === 'three-chimes') {
    incomingIds.forEach((id) => {
      triggerMarketplaceThreeChimes(id);
    });
    return;
  }

  incomingIds.forEach((id) => {
    activePartnerRingOrderIds.add(id);
    activePartnerRingEntries.set(id, mode);
    ringStartedPartnerOrderIds.add(id);
  });
  if (incomingIds.length > 0) {
    writeSessionIdSet(STARTED_ORDERS_SESSION_KEY, ringStartedPartnerOrderIds);
  }

  const ringPartner = () => {
    try {
      playIphoneBellSound({ bypassDebounce: true });
    } catch {
      // ignore audio playback failure
    }
  };

  if (partnerOrderIntervalId !== null) {
    if (nextKey !== lastPartnerOrderLoopKey || mode !== currentLoopMode) {
      lastPartnerOrderLoopKey = nextKey;
      currentLoopMode = mode;
      if (!options?.skipInitialTick) {
        ringPartner();
      }
      if (partnerOrderTimeoutId !== null) {
        window.clearTimeout(partnerOrderTimeoutId);
        partnerOrderTimeoutId = null;
      }
      if (mode !== 'until-action') {
        partnerOrderTimeoutId = window.setTimeout(() => {
          for (const [id, idMode] of activePartnerRingEntries.entries()) {
            if (idMode !== 'until-action') {
              silencedPartnerOrderIds.add(id);
            }
          }
          writeSessionIdSet(SILENCED_ORDERS_SESSION_KEY, silencedPartnerOrderIds);
          stopPartnerOrderRingLoop();
        }, MAX_ORDER_RING_DURATION_MS);
      }
    }
    return;
  }

  lastPartnerOrderLoopKey = nextKey;
  currentLoopMode = mode;
  if (!options?.skipInitialTick) {
    ringPartner();
  }
  partnerOrderIntervalId = window.setInterval(ringPartner, 2000);
  if (partnerOrderTimeoutId !== null) {
    window.clearTimeout(partnerOrderTimeoutId);
    partnerOrderTimeoutId = null;
  }
  if (mode !== 'until-action') {
    partnerOrderTimeoutId = window.setTimeout(() => {
      for (const [id, idMode] of activePartnerRingEntries.entries()) {
        if (idMode !== 'until-action') {
          silencedPartnerOrderIds.add(id);
        }
      }
      writeSessionIdSet(SILENCED_ORDERS_SESSION_KEY, silencedPartnerOrderIds);
      stopPartnerOrderRingLoop();
    }, MAX_ORDER_RING_DURATION_MS);
  }
}

/**
 * Coordinates Partner order ringing across Partner views using each service's exact policy:
 * - Eats & Mart: 'until-action' (continuous ring until Accept / Reject / Pass)
 * - Home Service, Smart Drive, Delivery Boy, Taxi, Spa: '30s' (30s ring cycle)
 * - Marketplace: 'three-chimes' (strictly 3 chimes then stops)
 */
export function syncPartnerOrderRingLoop(
  sourceId: string,
  activeOrders: Array<string | { id: string; mode?: PartnerOrderNotificationMode }>
): void {
  if (typeof window === 'undefined') return;
  const dedupedById = new Map<string, PartnerRingEntry>();
  for (const raw of activeOrders) {
    const id = String(typeof raw === 'string' ? raw : raw?.id || '').trim();
    if (!id || silencedPartnerOrderIds.has(id)) continue;
    const mode: PartnerOrderNotificationMode =
      typeof raw === 'string' ? '30s' : raw.mode || '30s';
    const prev = dedupedById.get(id);
    if (!prev || mode === 'until-action') {
      dedupedById.set(id, { id, mode });
    }
  }
  const cleanEntries = Array.from(dedupedById.values());
  if (cleanEntries.length > 0) {
    partnerRingSources.set(sourceId, cleanEntries);
  } else {
    partnerRingSources.delete(sourceId);
  }

  const allPendingById = new Map<string, PartnerOrderNotificationMode>();
  for (const entries of partnerRingSources.values()) {
    for (const entry of entries) {
      if (silencedPartnerOrderIds.has(entry.id)) continue;
      const existing = allPendingById.get(entry.id);
      if (!existing || entry.mode === 'until-action') {
        allPendingById.set(entry.id, entry.mode);
      }
    }
  }

  if (allPendingById.size === 0) {
    stopPartnerOrderRingLoop();
    return;
  }

  // Handle 'three-chimes' (Marketplace) independently without starting an interval loop
  const threeChimeIds: string[] = [];
  const loopEntries: PartnerRingEntry[] = [];
  for (const [id, mode] of allPendingById.entries()) {
    if (mode === 'three-chimes') {
      threeChimeIds.push(id);
    } else {
      loopEntries.push({ id, mode });
    }
  }

  for (const id of threeChimeIds) {
    triggerMarketplaceThreeChimes(id);
  }

  if (loopEntries.length === 0) {
    if (partnerOrderIntervalId !== null) {
      window.clearInterval(partnerOrderIntervalId);
      partnerOrderIntervalId = null;
    }
    if (partnerOrderTimeoutId !== null) {
      window.clearTimeout(partnerOrderTimeoutId);
      partnerOrderTimeoutId = null;
    }
    activePartnerRingOrderIds.clear();
    activePartnerRingEntries.clear();
    lastPartnerOrderLoopKey = null;
    currentLoopMode = null;
    return;
  }

  const hasUntilAction = loopEntries.some((e) => e.mode === 'until-action');
  const effectiveMode: PartnerOrderNotificationMode = hasUntilAction ? 'until-action' : '30s';

  // For 'until-action' (Eats/Mart), ring whenever un-silenced orders exist & loop isn't currently active
  const idsNeedingRing = loopEntries
    .filter((e) => e.mode === 'until-action' || !ringStartedPartnerOrderIds.has(e.id))
    .map((e) => e.id);

  if (idsNeedingRing.length === 0) {
    return;
  }
  if (
    effectiveMode === 'until-action' &&
    partnerOrderIntervalId !== null &&
    currentLoopMode === 'until-action'
  ) {
    const combinedKeyRunning = loopEntries
      .map((e) => `${e.id}:${e.mode}`)
      .sort()
      .join(',');
    if (combinedKeyRunning === lastPartnerOrderLoopKey) {
      return;
    }
  }

  const now = Date.now();
  const playedRecently = idsNeedingRing.some(
    (id) => now - (recentOrderBellMap.get(id) ?? 0) < 1100
  );
  const combinedKey = loopEntries
    .map((e) => `${e.id}:${e.mode}`)
    .sort()
    .join(',');
  startPartnerOrderRingLoop({
    orderKey: combinedKey,
    orderIds: idsNeedingRing,
    mode: effectiveMode,
    skipInitialTick: playedRecently,
  });
}

export function playIncomingAlertForService(options: {
  orderId: string;
  serviceId?: string | null;
  soundEnabled?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  if (options.soundEnabled === false) return;
  const cleanId = String(options.orderId || '').trim();
  if (!cleanId || silencedPartnerOrderIds.has(cleanId)) return;
  const mode = getNotificationModeForService(options.serviceId);
  if (mode === 'three-chimes') {
    triggerMarketplaceThreeChimes(cleanId, { soundEnabled: true });
    return;
  }
  playIphoneBellSound({ orderId: cleanId });
}

const completedServiceNotifiedAt = new Map<string, number>();

/**
 * Plays a distinct celebratory completion notification bell + vibration + push alert
 * in the Partner App whenever a service / order completes (deduplicated per orderId).
 */
export function notifyPartnerServiceCompleted(options: {
  orderId: string;
  customerName?: string;
  serviceName?: string;
  earningText?: string;
  soundEnabled?: boolean;
}): void {
  if (typeof window === 'undefined') return;
  const cleanId = String(options.orderId || '').trim() || `done-${Date.now()}`;
  const now = Date.now();
  const prev = completedServiceNotifiedAt.get(cleanId) ?? 0;
  if (now - prev < 15000) return;
  completedServiceNotifiedAt.set(cleanId, now);
  if (completedServiceNotifiedAt.size > 150) {
    for (const [k, ts] of completedServiceNotifiedAt.entries()) {
      if (now - ts > 120000) completedServiceNotifiedAt.delete(k);
    }
  }

  // Ensure any running Spa timer alarm is stopped once completed
  stopSpaAlarmRingLoop();

  if (options.soundEnabled !== false) {
    playIphoneBellSound({
      bypassDebounce: true,
      orderId: `completed-${cleanId}`,
    });
    // Layer a crisp ascending Web Audio chime shortly after so completion feels unmistakably audible
    try {
      const ctx = getSharedAudioContext();
      if (ctx) {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const notes = [
          { freq: 659.25, offset: 0.08, dur: 0.16 }, // E5
          { freq: 783.99, offset: 0.22, dur: 0.16 }, // G5
          { freq: 1046.5, offset: 0.36, dur: 0.34 }, // C6
        ];
        for (const n of notes) {
          const start = ctx.currentTime + n.offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(n.freq, start);
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(0.28, start + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + n.dur + 0.02);
        }
      }
    } catch {
      // ignore Web Audio fallback error
    }
  }

  const title = `Service Completed ✅ (#${cleanId})`;
  const parts = [
    options.serviceName ? `${options.serviceName}` : '',
    options.customerName ? `Customer: ${options.customerName}` : '',
    options.earningText ? `Earning: ${options.earningText}` : '',
  ].filter(Boolean);
  triggerPartnerPushNotification({
    title,
    body: parts.length > 0 ? parts.join(' · ') : `Order #${cleanId} service completed!`,
    orderId: `completed-${cleanId}`,
  });
}

