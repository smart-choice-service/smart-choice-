import React, { useState } from 'react';
import {
  detectDevicePlatform,
  openDeviceAppMicrophoneSettings,
} from '../utils/microphonePermission';

interface MicPermissionModalProps {
  isOpen: boolean;
  errorText?: string;
  retrying?: boolean;
  onRetry: () => void;
  onClose: () => void;
}

export const MicPermissionModal: React.FC<MicPermissionModalProps> = ({
  isOpen,
  errorText,
  retrying = false,
  onRetry,
  onClose,
}) => {
  const [settingsHint, setSettingsHint] = useState<string>('');
  const platform = detectDevicePlatform();

  if (!isOpen) return null;

  const isFramed = typeof window !== 'undefined' && window.self !== window.top;

  const handleOpenSettings = () => {
    const res = openDeviceAppMicrophoneSettings();
    setSettingsHint(
      res.openedNative
        ? `Opened App Permissions. Enable Microphone, then tap Retry.`
        : res.instruction,
    );
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs p-4 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mic-blocked-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-5 text-center space-y-4 shadow-2xl text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <span className="w-8" />
          <div className="w-14 h-14 rounded-full bg-red-100 border-4 border-red-200 text-red-600 flex items-center justify-center">
            <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
              mic_off
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close microphone permission popup"
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="space-y-1.5">
          <h4 id="mic-blocked-title" className="text-base font-extrabold text-slate-900">
            Microphone Permission Blocked
          </h4>
          <p className="text-xs text-slate-600 leading-relaxed">
            {errorText ||
              'Allow Microphone access to record and send WhatsApp-style voice messages.'}
          </p>
        </div>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-left space-y-1.5 text-[11px] text-slate-700">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px] text-blue-600" aria-hidden="true">
              settings
            </span>
            <span>Settings &gt; App Permissions &gt; Microphone</span>
          </div>
          <p className="leading-snug text-slate-600">
            {settingsHint ||
              (platform === 'android'
                ? '1. Tap Open Settings below  2. Go to App Permissions > Microphone  3. Choose Allow, then tap Retry.'
                : platform === 'ios'
                  ? '1. Tap Open Settings below  2. Enable Microphone for your browser/app  3. Return and tap Retry.'
                  : '1. Tap Open Settings (or click the Address Bar Lock icon)  2. Set Microphone to Allow  3. Tap Retry.')}
          </p>
          {isFramed && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 underline pt-0.5"
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                open_in_new
              </span>
              <span>Open Full App Window if Preview Frame Blocks Mic</span>
            </a>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={handleOpenSettings}
            className="h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-95 transition-all text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              settings
            </span>
            <span>Open Settings</span>
          </button>

          <button
            type="button"
            disabled={retrying}
            onClick={onRetry}
            className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-60 transition-all text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              mic
            </span>
            <span>{retrying ? 'Checking...' : 'Retry'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
