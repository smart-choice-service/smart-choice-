import { useEffect, useState } from 'react';
import {
  clampBannerDisplaySeconds,
  DEFAULT_BANNER_DISPLAY_SECONDS,
  MAX_BANNER_DISPLAY_SECONDS,
  MIN_BANNER_DISPLAY_SECONDS,
  type ServiceAppBannerConfig,
} from '../../data/servicesData';
import {
  resetManagedServiceBanner,
  saveManagedServiceBanner,
  toggleManagedServiceBanner,
  useAdminPlatformData,
} from '../../utils/adminServicesStore';
import { ResilientImage } from '../ResilientImage';
import { AdminPhotoVideoBannerBox } from '../ui/AdminPhotoVideoBannerBox';

interface AdminServiceBannersPanelProps {
  focusServiceId?: string;
  canEdit?: boolean;
  onNotify: (msg: string) => void;
}

function SingleServiceBannerEditor({
  banner,
  canEdit,
  onNotify,
  onDone,
}: {
  banner: ServiceAppBannerConfig;
  canEdit: boolean;
  onNotify: (msg: string) => void;
  onDone?: () => void;
}) {
  const [mediaType, setMediaType] = useState<'photo' | 'video'>(banner.mediaType);
  const [imageUrl, setImageUrl] = useState(banner.imageUrl);
  const [videoUrl, setVideoUrl] = useState(banner.videoUrl);
  const [title, setTitle] = useState(banner.title);
  const [subtitle, setSubtitle] = useState(banner.subtitle);
  const [badgeLabel, setBadgeLabel] = useState(banner.badgeLabel);
  const [displaySeconds, setDisplaySeconds] = useState(
    String(clampBannerDisplaySeconds(banner.displaySeconds))
  );

  useEffect(() => {
    setMediaType(banner.mediaType);
    setImageUrl(banner.imageUrl);
    setVideoUrl(banner.videoUrl);
    setTitle(banner.title);
    setSubtitle(banner.subtitle);
    setBadgeLabel(banner.badgeLabel);
    setDisplaySeconds(String(clampBannerDisplaySeconds(banner.displaySeconds)));
  }, [
    banner.serviceId,
    banner.mediaType,
    banner.imageUrl,
    banner.videoUrl,
    banner.title,
    banner.subtitle,
    banner.badgeLabel,
    banner.displaySeconds,
  ]);

  const handleSave = () => {
    if (!canEdit) {
      onNotify('Permission required to change service banners.');
      return;
    }
    const cleanImg = imageUrl.trim();
    const cleanVid = videoUrl.trim();
    if (mediaType === 'video' && !cleanVid) {
      onNotify('Please upload a video or enter a Video URL first.');
      return;
    }
    if (mediaType === 'photo' && !cleanImg) {
      onNotify('Please upload a photo or enter a Photo URL first.');
      return;
    }
    const sec = clampBannerDisplaySeconds(displaySeconds);
    saveManagedServiceBanner(banner.serviceId, {
      mediaType,
      imageUrl: cleanImg,
      videoUrl: cleanVid,
      title: title.trim() || banner.serviceTitle,
      subtitle: subtitle.trim(),
      badgeLabel: badgeLabel.trim().toUpperCase(),
      displaySeconds: sec,
    });
    onNotify(`${banner.serviceTitle} banner updated (${mediaType.toUpperCase()})`);
    onDone?.();
  };

  return (
    <div className="rounded-xl border border-orange-200 bg-white p-3.5 space-y-3">
      <AdminPhotoVideoBannerBox
        label={`${banner.serviceTitle} — Photo / Video Box`}
        mediaType={mediaType}
        imageUrl={imageUrl}
        videoUrl={videoUrl}
        disabled={!canEdit}
        onChangeMedia={(next) => {
          setMediaType(next.mediaType);
          setImageUrl(next.imageUrl);
          setVideoUrl(next.videoUrl);
        }}
        onUploaded={(msg) => onNotify(`${banner.serviceTitle}: ${msg}`)}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label className="space-y-1">
          <span className="font-bold text-slate-900 block">Banner Title</span>
          <input
            type="text"
            disabled={!canEdit}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Banner headline"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 disabled:bg-slate-100"
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold text-slate-900 block">Badge Label</span>
          <input
            type="text"
            disabled={!canEdit}
            value={badgeLabel}
            onChange={(e) => setBadgeLabel(e.target.value)}
            placeholder="e.g. SPA VIDEO AD"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 disabled:bg-slate-100"
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold text-slate-900 block">Subtitle</span>
          <input
            type="text"
            disabled={!canEdit}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Short banner description"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 disabled:bg-slate-100"
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold text-slate-900 block">
            Display Duration ({MIN_BANNER_DISPLAY_SECONDS}-{MAX_BANNER_DISPLAY_SECONDS}s)
          </span>
          <input
            type="number"
            disabled={!canEdit}
            min={MIN_BANNER_DISPLAY_SECONDS}
            max={MAX_BANNER_DISPLAY_SECONDS}
            value={displaySeconds}
            onChange={(e) => setDisplaySeconds(e.target.value)}
            onBlur={() =>
              setDisplaySeconds(
                String(clampBannerDisplaySeconds(displaySeconds || DEFAULT_BANNER_DISPLAY_SECONDS))
              )
            }
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-bold tabular-nums disabled:bg-slate-100"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={!canEdit}
          onClick={() => {
            resetManagedServiceBanner(banner.serviceId);
            onNotify(`${banner.serviceTitle} banner reset to default.`);
            onDone?.();
          }}
          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          Reset Default
        </button>

        <div className="flex items-center gap-2">
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-900 text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          )}
          <button
            type="button"
            disabled={!canEdit}
            onClick={handleSave}
            className="px-4 py-1.5 rounded-lg bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-50"
          >
            Save {banner.serviceTitle} Banner
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminServiceBannersPanel({
  focusServiceId,
  canEdit = true,
  onNotify,
}: AdminServiceBannersPanelProps) {
  const { services, taxiService, serviceBanners } = useAdminPlatformData();
  const [editingServiceId, setEditingServiceId] = useState<string | null>(
    focusServiceId ?? null
  );

  useEffect(() => {
    if (focusServiceId) {
      setEditingServiceId(focusServiceId);
    }
  }, [focusServiceId]);

  const allServices = taxiService ? [...services, taxiService] : services;
  const targetServices = focusServiceId
    ? allServices.filter((s) => s.id === focusServiceId)
    : allServices;

  if (focusServiceId && targetServices[0]) {
    const svc = targetServices[0];
    const banner = serviceBanners[svc.id];
    if (!banner) return null;

    return (
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-orange-600">
                ad_units
              </span>
              <span>{svc.title} App Banner (Photo / Video)</span>
            </h4>
            <p className="text-[11px] font-medium text-slate-600">
              Change Photo or Video banner, or Stop / Turn ON this banner inside the {svc.title} app.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                const nextEnabled = !banner.enabled;
                toggleManagedServiceBanner(svc.id, nextEnabled);
                onNotify(
                  `${svc.title} banner ${nextEnabled ? 'turned ON (Live)' : 'STOPPED (OFF)'}`
                );
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold border-2 cursor-pointer disabled:opacity-50 transition-colors ${
                banner.enabled
                  ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                  : 'bg-rose-600 border-rose-700 text-white hover:bg-rose-700'
              }`}
            >
              {banner.enabled ? 'Banner ON · Click to STOP' : 'Banner STOPPED · Click to ON'}
            </button>
          </div>
        </div>

        {!banner.enabled && (
          <div className="rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-[11px] font-bold text-rose-900 flex items-center justify-between gap-2">
            <span>This service banner is currently STOPPED (hidden inside {svc.title}).</span>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                toggleManagedServiceBanner(svc.id, true);
                onNotify(`${svc.title} banner turned ON.`);
              }}
              className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-extrabold cursor-pointer shrink-0"
            >
              Turn ON Now
            </button>
          </div>
        )}

        <SingleServiceBannerEditor
          banner={banner}
          canEdit={canEdit}
          onNotify={onNotify}
        />
      </section>
    );
  }

  return (
    <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-950 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-orange-600">
              view_carousel
            </span>
            <span>All Service App Banners — {targetServices.length} Service Cards (Photo / Video · ON / STOP)</span>
          </h3>
          <p className="text-[11px] font-medium text-slate-600">
            View, change Photo or Video, Stop (OFF) or Turn ON the banner shown inside each service app.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              targetServices.forEach((s) => toggleManagedServiceBanner(s.id, true));
              onNotify('All service app banners turned ON.');
            }}
            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
          >
            All ON
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              targetServices.forEach((s) => toggleManagedServiceBanner(s.id, false));
              onNotify('All service app banners STOPPED.');
            }}
            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
          >
            Stop All
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {targetServices.map((svc) => {
          const banner = serviceBanners[svc.id];
          if (!banner) return null;
          const isEditing = editingServiceId === svc.id;
          const isVideo = banner.mediaType === 'video' && Boolean(banner.videoUrl?.trim());
          const previewSrc = isVideo ? banner.videoUrl : banner.imageUrl;

          return (
            <div
              key={svc.id}
              className={`rounded-xl border-2 p-3 space-y-2.5 transition-colors ${
                banner.enabled
                  ? 'border-slate-200 bg-[#F8FAFC]'
                  : 'border-rose-300 bg-rose-50/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-orange-100 border border-orange-200 text-orange-700 flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[16px]">{svc.iconName}</span>
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-950 truncate">
                      {svc.title}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500">
                      {isVideo ? 'Video Banner' : 'Photo Banner'} · {banner.displaySeconds}s
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${
                    banner.enabled
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-rose-100 text-rose-800 border border-rose-300'
                  }`}
                >
                  {banner.enabled ? 'ON · Live' : 'Stopped'}
                </span>
              </div>

              <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-slate-300 bg-slate-900/10">
                {previewSrc ? (
                  isVideo ? (
                    <video
                      key={previewSrc}
                      src={previewSrc}
                      poster={banner.imageUrl || undefined}
                      muted
                      loop
                      autoPlay
                      playsInline
                      preload="metadata"
                      className={`w-full h-full object-cover block ${
                        !banner.enabled ? 'opacity-40 grayscale' : ''
                      }`}
                    />
                  ) : (
                    <ResilientImage
                      src={previewSrc}
                      alt={banner.title}
                      className={`w-full h-full object-cover block ${
                        !banner.enabled ? 'opacity-40 grayscale' : ''
                      }`}
                      fallbackIcon={svc.iconName}
                    />
                  )
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-slate-500">
                    No media set
                  </div>
                )}

                <span
                  className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                    isVideo ? 'bg-orange-600 text-white' : 'bg-purple-600 text-white'
                  }`}
                >
                  {isVideo ? 'VIDEO' : 'PHOTO'}
                </span>

                {!banner.enabled && (
                  <div className="absolute inset-0 bg-slate-950/45 flex items-center justify-center">
                    <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold shadow">
                      STOPPED (OFF)
                    </span>
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{banner.title}</div>
                {banner.subtitle && (
                  <div className="text-[11px] text-slate-600 truncate">{banner.subtitle}</div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => {
                    const nextEnabled = !banner.enabled;
                    toggleManagedServiceBanner(svc.id, nextEnabled);
                    onNotify(
                      `${svc.title} banner ${nextEnabled ? 'turned ON' : 'STOPPED (OFF)'}`
                    );
                  }}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold cursor-pointer disabled:opacity-50 transition-colors ${
                    banner.enabled
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {banner.enabled ? 'Stop Banner' : 'Turn ON Banner'}
                </button>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setEditingServiceId(isEditing ? null : svc.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-extrabold cursor-pointer disabled:opacity-50 transition-colors ${
                    isEditing
                      ? 'bg-slate-800 text-white'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                >
                  {isEditing ? 'Close Box' : 'Change Photo / Video'}
                </button>
              </div>

              {isEditing && (
                <div className="pt-2 border-t border-slate-200">
                  <SingleServiceBannerEditor
                    banner={banner}
                    canEdit={canEdit}
                    onNotify={onNotify}
                    onDone={() => setEditingServiceId(null)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
