import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  clampSplashDurationSeconds,
  DEFAULT_SPLASH_DURATION_SECONDS,
  DEFAULT_SPLASH_IMAGE_URL,
  MAX_SPLASH_DURATION_SECONDS,
  MIN_SPLASH_DURATION_SECONDS,
  resetSplashConfig,
  saveSplashConfig,
  saveSplashImageUrl,
  useSplashConfig,
} from '../../utils/adminServicesStore';
import { compressPhotoFile, triggerHaptic } from '../ui/AdminPhotoUploadBox';
import { ResilientImage } from '../ResilientImage';

interface AdminSplashPhotoPanelProps {
  canEdit?: boolean;
  compact?: boolean;
  onNotify: (msg: string) => void;
}

const SPLASH_TIME_PRESETS = [1, 2, 3, 5, 8, 10];

export function AdminSplashPhotoPanel({
  canEdit = true,
  compact = false,
  onNotify,
}: AdminSplashPhotoPanelProps) {
  const { imageUrl: activeSplashUrl, durationSeconds: activeDurationSec } = useSplashConfig();
  const [urlDraft, setUrlDraft] = useState(activeSplashUrl);
  const [durationDraft, setDurationDraft] = useState<string>(String(activeDurationSec));
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingTime, setIsSavingTime] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setUrlDraft(activeSplashUrl);
  }, [activeSplashUrl]);

  useEffect(() => {
    setDurationDraft(String(activeDurationSec));
  }, [activeDurationSec]);

  const handlePhotoFile = async (file: File) => {
    const isImageFile =
      file.type.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
    if (!isImageFile) {
      onNotify('Please select a valid image file (JPG, PNG, WEBP).');
      return;
    }

    setIsUploading(true);
    try {
      const res = await fetch('/api/admin/upload-ad-media', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'image/jpeg',
          'X-File-Name': encodeURIComponent(file.name || 'splash.jpg'),
        },
        body: file,
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string };
      if (res.ok && data.url) {
        const saved = await saveSplashImageUrl(data.url);
        setUrlDraft(saved);
        triggerHaptic(40);
        onNotify('Splash Screen photo updated successfully!');
        return;
      }

      const compressed = await compressPhotoFile(file, 1440, 0.88);
      const saved = await saveSplashImageUrl(compressed);
      setUrlDraft(saved);
      triggerHaptic(40);
      onNotify('Splash Screen photo updated successfully!');
    } catch {
      try {
        const compressed = await compressPhotoFile(file, 1440, 0.88);
        const saved = await saveSplashImageUrl(compressed);
        setUrlDraft(saved);
        triggerHaptic(40);
        onNotify('Splash Screen photo updated successfully!');
      } catch {
        onNotify('Could not upload splash photo. Please try again.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handlePhotoFile(file);
  };

  const handleSaveUrl = async () => {
    if (!canEdit) {
      onNotify('Permission required to change Splash Screen photo.');
      return;
    }
    const clean = urlDraft.trim();
    if (!clean) {
      onNotify('Please enter a valid Photo URL or upload a photo.');
      return;
    }
    setIsSaving(true);
    try {
      await saveSplashImageUrl(clean);
      triggerHaptic(35);
      onNotify('Splash Screen photo saved!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDuration = async (nextSec?: number) => {
    if (!canEdit) {
      onNotify('Permission required to adjust Splash Screen time.');
      return;
    }
    const targetSec = clampSplashDurationSeconds(
      nextSec !== undefined ? nextSec : durationDraft
    );
    setDurationDraft(String(targetSec));
    setIsSavingTime(true);
    try {
      const saved = await saveSplashConfig({ durationSeconds: targetSec });
      triggerHaptic(30);
      onNotify(`Splash Screen time set to ${saved.durationSeconds} second(s)!`);
    } finally {
      setIsSavingTime(false);
    }
  };

  const handleResetDefault = async () => {
    if (!canEdit) {
      onNotify('Permission required to reset Splash Screen settings.');
      return;
    }
    setIsSaving(true);
    try {
      const def = await resetSplashConfig();
      setUrlDraft(def.imageUrl);
      setDurationDraft(String(def.durationSeconds));
      triggerHaptic(25);
      onNotify(`Splash Screen reset to default photo & ${def.durationSeconds}s time.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreviewSplash = () => {
    triggerHaptic(20);
    window.dispatchEvent(new CustomEvent('sc-preview-splash'));
  };

  const isCustomSplash =
    activeSplashUrl !== DEFAULT_SPLASH_IMAGE_URL ||
    activeDurationSec !== DEFAULT_SPLASH_DURATION_SECONDS;

  const parsedDraftSec = clampSplashDurationSeconds(durationDraft || activeDurationSec);

  return (
    <section className="rounded-2xl bg-white border-2 border-orange-200 shadow-sm p-4 space-y-3 text-xs">
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        disabled={!canEdit || isUploading}
        onChange={onFileChange}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={!canEdit || isUploading}
        onChange={onFileChange}
        className="hidden"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-100 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <span className="material-symbols-outlined text-[18px]">smartphone</span>
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-950 truncate">
              Splash Screen Photo & Time ({activeDurationSec}s Intro)
            </h3>
            <p className="text-[11px] font-medium text-slate-600">
              Shows full-screen for {activeDurationSec} {activeDurationSec === 1 ? 'second' : 'seconds'} when app opens — change photo & time anytime.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePreviewSplash}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-extrabold cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-orange-400">
              play_arrow
            </span>
            <span>Preview ({activeDurationSec}s)</span>
          </button>
          {isCustomSplash && (
            <button
              type="button"
              disabled={!canEdit || isSaving || isSavingTime}
              onClick={handleResetDefault}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              Reset Default
            </button>
          )}
        </div>
      </div>

      <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-[130px_1fr]' : 'md:grid-cols-[170px_1fr]'} gap-3 items-start`}>
        {/* Live Splash Preview */}
        <div
          className={`relative mx-auto sm:mx-0 ${
            compact ? 'w-[125px] h-[210px]' : 'w-[165px] h-[280px]'
          } rounded-2xl overflow-hidden border-2 border-orange-300 bg-slate-900 shadow-md shrink-0`}
        >
          <ResilientImage
            src={activeSplashUrl}
            alt="App Splash Preview"
            className="w-full h-full object-cover block"
            fallbackIcon="smartphone"
            fallbackGradient="from-orange-500 to-amber-500"
          />
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-orange-600/95 text-white text-[9px] font-extrabold uppercase tracking-wider shadow">
            {activeDurationSec}s Splash
          </span>
          {isUploading && (
            <div className="absolute inset-0 bg-slate-950/70 flex flex-col items-center justify-center gap-1 text-white text-[11px] font-bold">
              <span className="material-symbols-outlined text-[22px] animate-spin">
                progress_activity
              </span>
              <span>Uploading...</span>
            </div>
          )}
        </div>

        {/* Upload, Time & URL Controls */}
        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canEdit || isUploading}
              onClick={() => {
                triggerHaptic(20);
                galleryInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#EA580C] text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">add_photo_alternate</span>
              <span>{isUploading ? 'Uploading...' : 'Change Photo (Gallery)'}</span>
            </button>

            <button
              type="button"
              disabled={!canEdit || isUploading}
              onClick={() => {
                triggerHaptic(20);
                cameraInputRef.current?.click();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">photo_camera</span>
              <span>Camera Photo</span>
            </button>
          </div>

          {/* Splash Time Duration Control */}
          <div className="rounded-xl bg-orange-50/80 border border-orange-200 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-orange-600">
                  timer
                </span>
                <span className="font-extrabold text-slate-900 text-[11px]">
                  Splash Screen Time ({MIN_SPLASH_DURATION_SECONDS}–{MAX_SPLASH_DURATION_SECONDS} Seconds)
                </span>
              </div>
              <span className="text-[11px] font-extrabold text-orange-700">
                Active: {activeDurationSec}s
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-xl border border-orange-300 bg-white overflow-hidden">
                <button
                  type="button"
                  disabled={!canEdit || isSavingTime || parsedDraftSec <= MIN_SPLASH_DURATION_SECONDS}
                  onClick={() => {
                    const next = Math.max(MIN_SPLASH_DURATION_SECONDS, parsedDraftSec - 1);
                    setDurationDraft(String(next));
                  }}
                  aria-label="Decrease splash seconds"
                  className="px-2.5 py-1.5 text-sm font-extrabold text-slate-800 hover:bg-orange-50 disabled:opacity-40 cursor-pointer"
                >
                  −
                </button>
                <input
                  type="number"
                  min={MIN_SPLASH_DURATION_SECONDS}
                  max={MAX_SPLASH_DURATION_SECONDS}
                  disabled={!canEdit || isSavingTime}
                  value={durationDraft}
                  onChange={(e) => setDurationDraft(e.target.value)}
                  className="w-12 text-center py-1.5 text-xs font-extrabold text-slate-950 focus:outline-none border-x border-orange-200"
                />
                <button
                  type="button"
                  disabled={!canEdit || isSavingTime || parsedDraftSec >= MAX_SPLASH_DURATION_SECONDS}
                  onClick={() => {
                    const next = Math.min(MAX_SPLASH_DURATION_SECONDS, parsedDraftSec + 1);
                    setDurationDraft(String(next));
                  }}
                  aria-label="Increase splash seconds"
                  className="px-2.5 py-1.5 text-sm font-extrabold text-slate-800 hover:bg-orange-50 disabled:opacity-40 cursor-pointer"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={!canEdit || isSavingTime}
                onClick={() => void handleSaveDuration()}
                className="px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-50"
              >
                {isSavingTime ? 'Saving...' : 'Save Time'}
              </button>

              <div className="flex flex-wrap items-center gap-1">
                {SPLASH_TIME_PRESETS.map((sec) => {
                  const isCurrent = activeDurationSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={!canEdit || isSavingTime}
                      onClick={() => void handleSaveDuration(sec)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors disabled:opacity-50 ${
                        isCurrent
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-orange-200 text-slate-700 hover:bg-orange-100'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-800 text-[11px]">
              Or Paste Splash Image URL / Path
            </label>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                disabled={!canEdit}
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="/assets/... or https://..."
                className="flex-1 min-w-0 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-100"
              />
              <button
                type="button"
                disabled={!canEdit || isSaving || isUploading}
                onClick={handleSaveUrl}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : 'Save Photo'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-snug">
            Recommended: vertical 9:16 photo. Photo & display time apply immediately for all users opening the app.
          </p>
        </div>
      </div>
    </section>
  );
}
