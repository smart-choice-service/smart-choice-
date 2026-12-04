import { ChangeEvent, useRef, useState } from 'react';
import { ResilientImage } from '../ResilientImage';
import { compressPhotoFile, triggerHaptic } from './AdminPhotoUploadBox';

export interface AdminPhotoVideoBannerBoxProps {
  mediaType: 'photo' | 'video';
  imageUrl: string;
  videoUrl: string;
  disabled?: boolean;
  label?: string;
  onChangeMedia: (next: {
    mediaType: 'photo' | 'video';
    imageUrl: string;
    videoUrl: string;
  }) => void;
  onUploaded?: (message: string) => void;
}

export function AdminPhotoVideoBannerBox({
  mediaType,
  imageUrl,
  videoUrl,
  disabled = false,
  label = 'Banner Photo / Video Upload Box',
  onChangeMedia,
  onUploaded,
}: AdminPhotoVideoBannerBoxProps) {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoInputRef = useRef<HTMLInputElement | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState('');

  const activePreviewUrl = mediaType === 'video' ? videoUrl : imageUrl;

  const handleUploadFile = async (file: File) => {
    const isVideoFile =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg|3gp)$/i.test(file.name);
    const isImageFile =
      file.type.startsWith('image/') ||
      /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);

    if (!isVideoFile && !isImageFile) {
      setUploadError('Please select a valid Photo or Video file.');
      return;
    }

    setUploadError(null);
    setUploadedFileName(file.name);
    setIsUploading(true);

    try {
      const res = await fetch('/api/admin/upload-ad-media', {
        method: 'POST',
        headers: {
          'Content-Type': file.type || (isVideoFile ? 'video/mp4' : 'image/jpeg'),
          'X-File-Name': encodeURIComponent(
            file.name || (isVideoFile ? 'service_banner.mp4' : 'service_banner.jpg')
          ),
        },
        body: file,
      });

      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) {
        triggerHaptic(40);
        if (isVideoFile) {
          onChangeMedia({
            mediaType: 'video',
            imageUrl,
            videoUrl: data.url,
          });
          onUploaded?.('Banner Video uploaded');
        } else {
          onChangeMedia({
            mediaType: 'photo',
            imageUrl: data.url,
            videoUrl,
          });
          onUploaded?.('Banner Photo uploaded');
        }
        return;
      }

      if (isImageFile && file.size <= 5 * 1024 * 1024) {
        const compressed = await compressPhotoFile(file, 1280, 0.85);
        triggerHaptic(40);
        onChangeMedia({
          mediaType: 'photo',
          imageUrl: compressed,
          videoUrl,
        });
        onUploaded?.('Banner Photo loaded');
        return;
      }

      setUploadError(data.error || 'Could not upload media file.');
    } catch {
      if (isImageFile && file.size <= 5 * 1024 * 1024) {
        try {
          const compressed = await compressPhotoFile(file, 1280, 0.85);
          triggerHaptic(40);
          onChangeMedia({
            mediaType: 'photo',
            imageUrl: compressed,
            videoUrl,
          });
          onUploaded?.('Banner Photo loaded');
          return;
        } catch {
          setUploadError('Failed to process photo file.');
        }
      } else {
        setUploadError('Upload failed. Check connection and try again.');
      }
    } finally {
      setIsUploading(false);
    }
  };

  const onFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleUploadFile(file);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-900">{label}</span>
        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold">
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onChangeMedia({
                mediaType: 'photo',
                imageUrl,
                videoUrl,
              })
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition-colors disabled:opacity-50 ${
              mediaType === 'photo'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">image</span>
            <span>Photo</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onChangeMedia({
                mediaType: 'video',
                imageUrl,
                videoUrl,
              })
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition-colors disabled:opacity-50 ${
              mediaType === 'video'
                ? 'bg-orange-600 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="material-symbols-outlined text-[14px]">videocam</span>
            <span>Video</span>
          </button>
        </div>
      </div>

      {/* Hidden inputs for Gallery (Photo/Video), Camera Photo, Camera Video */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        disabled={disabled || isUploading}
        onChange={onFileInputChange}
        className="hidden"
      />
      <input
        ref={cameraPhotoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled || isUploading}
        onChange={onFileInputChange}
        className="hidden"
      />
      <input
        ref={cameraVideoInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        disabled={disabled || isUploading}
        onChange={onFileInputChange}
        className="hidden"
      />

      {/* Preview Box */}
      <div className="relative aspect-video w-full max-w-md rounded-xl overflow-hidden border-2 border-dashed border-orange-300 bg-slate-900/5">
        {activePreviewUrl ? (
          mediaType === 'video' ? (
            <video
              key={activePreviewUrl}
              src={activePreviewUrl}
              poster={imageUrl || undefined}
              autoPlay
              muted
              loop
              playsInline
              controls
              className="w-full h-full object-cover block bg-black"
            />
          ) : (
            <ResilientImage
              src={activePreviewUrl}
              alt="Service Banner Preview"
              className="w-full h-full object-cover block"
              fallbackIcon="image"
              fallbackGradient="from-slate-100 to-slate-200"
            />
          )
        ) : (
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => galleryInputRef.current?.click()}
            className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-4 text-center cursor-pointer hover:bg-orange-50/70 transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[30px] text-orange-600">
              {mediaType === 'video' ? 'video_library' : 'add_photo_alternate'}
            </span>
            <span className="text-xs font-extrabold text-slate-900">
              Tap to Upload {mediaType === 'video' ? 'Video' : 'Photo'} Banner
            </span>
            <span className="text-[11px] font-medium text-slate-600">
              Gallery or Camera · Photo or Video supported
            </span>
          </button>
        )}

        <span
          className={`pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider shadow ${
            mediaType === 'video'
              ? 'bg-orange-600 text-white'
              : 'bg-purple-600 text-white'
          }`}
        >
          {mediaType === 'video' ? 'Video Banner' : 'Photo Banner'}
        </span>

        {isUploading && (
          <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs flex flex-col items-center justify-center gap-1 text-white text-xs font-bold">
            <span className="material-symbols-outlined text-[24px] animate-spin">progress_activity</span>
            <span>Uploading {uploadedFileName || 'media'}...</span>
          </div>
        )}
      </div>

      {/* Action Buttons: Gallery (Photo/Video), Camera Photo, Camera Video, Clear */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={disabled || isUploading}
          onClick={() => {
            triggerHaptic(20);
            galleryInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50 shadow-xs"
        >
          <span className="material-symbols-outlined text-[15px]">perm_media</span>
          <span>Gallery (Photo / Video)</span>
        </button>

        <button
          type="button"
          disabled={disabled || isUploading}
          onClick={() => {
            triggerHaptic(20);
            cameraPhotoInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50 shadow-xs"
        >
          <span className="material-symbols-outlined text-[15px]">photo_camera</span>
          <span>Camera Photo</span>
        </button>

        <button
          type="button"
          disabled={disabled || isUploading}
          onClick={() => {
            triggerHaptic(20);
            cameraVideoInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50 shadow-xs"
        >
          <span className="material-symbols-outlined text-[15px]">videocam</span>
          <span>Camera Video</span>
        </button>

        {activePreviewUrl && (
          <button
            type="button"
            disabled={disabled || isUploading}
            onClick={() => {
              triggerHaptic(20);
              onChangeMedia({
                mediaType,
                imageUrl: mediaType === 'photo' ? '' : imageUrl,
                videoUrl: mediaType === 'video' ? '' : videoUrl,
              });
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[14px]">delete</span>
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Direct Photo / Video URL Input */}
      <label className="block space-y-1">
        <span className="text-[11px] font-bold text-slate-700 block">
          {mediaType === 'video' ? 'Banner Video URL (MP4 / WebM / Asset Path)' : 'Banner Photo URL (JPG / PNG / Asset Path)'}
        </span>
        <input
          type="text"
          disabled={disabled}
          value={mediaType === 'video' ? videoUrl : imageUrl}
          onChange={(e) => {
            const nextVal = e.target.value;
            if (mediaType === 'video') {
              onChangeMedia({ mediaType: 'video', imageUrl, videoUrl: nextVal });
            } else {
              onChangeMedia({ mediaType: 'photo', imageUrl: nextVal, videoUrl });
            }
          }}
          placeholder={
            mediaType === 'video'
              ? '/assets/mart_promo_video.mp4 or https://...'
              : '/assets/services/ad_eats.jpg or https://...'
          }
          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 disabled:bg-slate-100"
        />
      </label>

      {uploadError && (
        <div className="rounded-lg bg-rose-50 border border-rose-300 px-2.5 py-1.5 text-[11px] font-bold text-rose-800">
          {uploadError}
        </div>
      )}
    </div>
  );
}
