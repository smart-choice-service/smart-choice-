export type MicErrorReason =
  | 'denied'
  | 'not-found'
  | 'busy'
  | 'unsupported'
  | 'empty';

export interface MicRequestResult {
  ok: boolean;
  stream?: MediaStream;
  reason?: MicErrorReason;
  message?: string;
}

export function formatTimerMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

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
      // ignore unsupported type checks
    }
  }
  return '';
}

export async function queryMicrophonePermissionState(): Promise<
  'granted' | 'denied' | 'prompt' | 'unknown'
> {
  try {
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      if (status.state === 'granted' || status.state === 'denied' || status.state === 'prompt') {
        return status.state;
      }
    }
  } catch {
    // Permissions API for microphone is unsupported on iOS Safari / some WebViews
  }
  return 'unknown';
}

export async function requestMicrophoneAccess(): Promise<MicRequestResult> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Voice recording requires microphone access in a supported browser or app.',
    };
  }

  try {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (innerErr) {
      if (innerErr instanceof DOMException && innerErr.name === 'OverconstrainedError') {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } else {
        throw innerErr;
      }
    }
    return { ok: true, stream };
  } catch (err) {
    const errName = err instanceof DOMException ? err.name : '';
    if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
      return {
        ok: false,
        reason: 'not-found',
        message: 'No microphone was found on this device. Connect a microphone and tap Retry.',
      };
    }
    if (errName === 'NotReadableError' || errName === 'TrackStartError') {
      return {
        ok: false,
        reason: 'busy',
        message:
          'Microphone is currently in use by another app. Close the other app and tap Retry.',
      };
    }
    return {
      ok: false,
      reason: 'denied',
      message:
        'Microphone access is blocked. Open Settings > App Permissions > Microphone to allow access, then tap Retry.',
    };
  }
}

export interface OpenSettingsResult {
  openedNative: boolean;
  platform: 'android' | 'ios' | 'desktop';
  instruction: string;
}

export function detectDevicePlatform(): 'android' | 'ios' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios';
  return 'desktop';
}

/**
 * Attempts to open device/app Microphone Permission settings via native WebView bridges
 * (Android/Capacitor/ReactNativeWebView/iOS WKWebView) or Android Settings intent, and
 * returns platform-tailored guidance so the user can allow Microphone and tap Retry.
 */
export function openDeviceAppMicrophoneSettings(): OpenSettingsResult {
  const platform = detectDevicePlatform();
  const win = window as unknown as {
    Android?: {
      openAppSettings?: () => void;
      openMicrophoneSettings?: () => void;
      openPermissions?: () => void;
      openSettings?: (target?: string) => void;
    };
    AndroidInterface?: {
      openSettings?: () => void;
      openAppSettings?: () => void;
    };
    ReactNativeWebView?: {
      postMessage?: (msg: string) => void;
    };
    webkit?: {
      messageHandlers?: {
        openSettings?: { postMessage: (v: unknown) => void };
        appSettings?: { postMessage: (v: unknown) => void };
      };
    };
    Capacitor?: {
      Plugins?: {
        NativeSettings?: {
          open?: (opts: { optionAndroid?: string; optionIOS?: string }) => Promise<void>;
          openAndroid?: (opts: { option: string }) => Promise<void>;
          openIOS?: (opts: { option: string }) => Promise<void>;
        };
      };
    };
  };

  let openedNative = false;

  try {
    if (typeof win.Android?.openMicrophoneSettings === 'function') {
      win.Android.openMicrophoneSettings();
      openedNative = true;
    } else if (typeof win.Android?.openAppSettings === 'function') {
      win.Android.openAppSettings();
      openedNative = true;
    } else if (typeof win.Android?.openPermissions === 'function') {
      win.Android.openPermissions();
      openedNative = true;
    } else if (typeof win.Android?.openSettings === 'function') {
      win.Android.openSettings('microphone');
      openedNative = true;
    } else if (typeof win.AndroidInterface?.openAppSettings === 'function') {
      win.AndroidInterface.openAppSettings();
      openedNative = true;
    } else if (typeof win.AndroidInterface?.openSettings === 'function') {
      win.AndroidInterface.openSettings();
      openedNative = true;
    } else if (typeof win.ReactNativeWebView?.postMessage === 'function') {
      win.ReactNativeWebView.postMessage(
        JSON.stringify({ type: 'OPEN_APP_SETTINGS', permission: 'microphone' }),
      );
      openedNative = true;
    } else if (typeof win.webkit?.messageHandlers?.openSettings?.postMessage === 'function') {
      win.webkit.messageHandlers.openSettings.postMessage('microphone');
      openedNative = true;
    } else if (typeof win.webkit?.messageHandlers?.appSettings?.postMessage === 'function') {
      win.webkit.messageHandlers.appSettings.postMessage('microphone');
      openedNative = true;
    } else if (win.Capacitor?.Plugins?.NativeSettings) {
      const ns = win.Capacitor.Plugins.NativeSettings;
      if (platform === 'android' && typeof ns.openAndroid === 'function') {
        void ns.openAndroid({ option: 'application_details' });
        openedNative = true;
      } else if (platform === 'ios' && typeof ns.openIOS === 'function') {
        void ns.openIOS({ option: 'app' });
        openedNative = true;
      } else if (typeof ns.open === 'function') {
        void ns.open({ optionAndroid: 'application_details', optionIOS: 'app' });
        openedNative = true;
      }
    }
  } catch {
    // ignore native bridge invocation errors
  }

  // Fallback for desktop Chrome: copy site microphone settings URL to clipboard for instant paste
  if (!openedNative && platform === 'desktop' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText('chrome://settings/content/microphone').catch(() => {});
  }

  // If inside an Android WebView without an injected JS interface, try app-settings anchor via iframe safely
  if (!openedNative && platform === 'android') {
    try {
      const link = document.createElement('a');
      link.href = 'intent:#Intent;action=android.settings.APPLICATION_DETAILS_SETTINGS;end';
      link.rel = 'noopener noreferrer';
      // Only trigger if running in standalone/installed mode or custom WebView to avoid Chrome preview error page
      const isStandalone =
        window.matchMedia?.('(display-mode: standalone)').matches ||
        Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
      if (isStandalone) {
        link.click();
        openedNative = true;
      }
    } catch {
      // ignore if browser blocks intent URI
    }
  }

  if (platform === 'android') {
    return {
      openedNative,
      platform,
      instruction:
        'Phone Settings > Apps > This App / Browser > Permissions > Microphone > Allow (then return and tap Retry).',
    };
  }
  if (platform === 'ios') {
    return {
      openedNative,
      platform,
      instruction:
        'iPhone Settings > Safari / App > Microphone > Allow (or Tap aA in Address Bar > Website Settings > Microphone > Allow), then tap Retry.',
    };
  }
  return {
    openedNative,
    platform,
    instruction:
      'Click the Lock / Site icon in the address bar (or Chrome Settings > Privacy & Security > Site Settings > Microphone) > Allow, then tap Retry.',
  };
}
