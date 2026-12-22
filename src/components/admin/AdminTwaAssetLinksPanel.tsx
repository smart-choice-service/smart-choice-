import { useEffect, useState } from 'react';
import { getAdminPortalHeaders } from '../../utils/adminPanelStore';

interface SavedAssetLinkEntry {
  packageName: string;
  sha256: string;
}

interface AdminTwaAssetLinksPanelProps {
  canEdit?: boolean;
  onNotify: (msg: string) => void;
}

export function AdminTwaAssetLinksPanel({
  canEdit = true,
  onNotify,
}: AdminTwaAssetLinksPanelProps) {
  const [packageName, setPackageName] = useState('');
  const [sha256, setSha256] = useState('');
  const [rawJson, setRawJson] = useState('');
  const [savedEntries, setSavedEntries] = useState<SavedAssetLinkEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const directAppUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : '/';

  useEffect(() => {
    let active = true;
    fetch('/api/admin/assetlinks', {
      headers: getAdminPortalHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; entries?: SavedAssetLinkEntry[] } | null) => {
        if (!active || !data?.ok || !Array.isArray(data.entries)) return;
        setSavedEntries(data.entries);
      })
      .catch(() => {
        // ignore load error when not signed in
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    if (!canEdit) {
      onNotify('Super Admin permission required to update Android APK Asset Links.');
      return;
    }
    if (!packageName.trim() && !sha256.trim() && !rawJson.trim()) {
      onNotify('Enter Package Name + SHA-256 or paste assetlinks.json from PWABuilder.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/assetlinks', {
        method: 'POST',
        headers: getAdminPortalHeaders(true),
        body: JSON.stringify({
          packageName: packageName.trim(),
          sha256: sha256.trim(),
          rawAssetLinksJson: rawJson.trim(),
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        entries?: SavedAssetLinkEntry[];
      } | null;
      if (!res.ok || !data?.ok) {
        onNotify(data?.error || 'Could not save Asset Links.');
        return;
      }
      setSavedEntries(Array.isArray(data.entries) ? data.entries : []);
      setPackageName('');
      setSha256('');
      setRawJson('');
      onNotify('Android APK Asset Links saved! /.well-known/assetlinks.json updated live.');
    } catch {
      onNotify('Network error saving Asset Links.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div>
          <h3 className="text-sm font-bold text-slate-950">
            Android APK Full-Screen (PWABuilder Asset Links)
          </h3>
          <p className="text-[11px] text-slate-600">
            Removes the black Chrome address bar at the top of your PWABuilder Android APK
          </p>
        </div>
        <a
          href="/.well-known/assetlinks.json"
          target="_blank"
          rel="noopener noreferrer"
          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold text-[11px]"
        >
          View assetlinks.json ↗
        </a>
      </div>

      <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-1.5 text-[11px] text-amber-950">
        <p className="font-bold">
          Important for PWABuilder: Always build your APK from your direct Published App URL (never use aistudio.google.com/apps/...):
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <code className="px-2 py-1 rounded bg-white border border-amber-300 font-mono text-[11px] break-all">
            {directAppUrl}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(directAppUrl);
              setCopiedUrl(true);
              window.setTimeout(() => setCopiedUrl(false), 1800);
            }}
            className="px-2.5 py-1 rounded bg-slate-900 text-amber-300 font-bold cursor-pointer"
          >
            {copiedUrl ? 'Copied!' : 'Copy App URL'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="font-bold text-slate-900 block">Android Package Name</span>
          <input
            type="text"
            value={packageName}
            onChange={(e) => setPackageName(e.target.value)}
            placeholder="e.g. com.smartchoiceservice.app"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold text-slate-900 block">Signing Key SHA-256 Fingerprint</span>
          <input
            type="text"
            value={sha256}
            onChange={(e) => setSha256(e.target.value)}
            placeholder="AA:BB:CC:... (from PWABuilder ZIP assetlinks.json)"
            className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono text-xs"
          />
        </label>
      </div>

      <label className="space-y-1 block">
        <span className="font-bold text-slate-900 block">
          Or Paste Full assetlinks.json from PWABuilder ZIP
        </span>
        <textarea
          rows={3}
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          placeholder='[{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"...","sha256_cert_fingerprints":["..."]}}]'
          className="w-full bg-white border border-slate-300 rounded-lg p-2.5 text-slate-900 font-mono text-[11px]"
        />
      </label>

      {savedEntries.length > 0 && (
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 space-y-1">
          <span className="font-bold text-slate-700 text-[11px] block">
            Saved Custom APK Entries ({savedEntries.length}):
          </span>
          {savedEntries.map((entry, idx) => (
            <div
              key={`${entry.packageName}-${entry.sha256}-${idx}`}
              className="text-[11px] font-mono text-slate-700 break-all"
            >
              {entry.packageName || '(any package)'} · {entry.sha256 || '(default SHA-256)'}
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        disabled={saving || !canEdit}
        onClick={handleSave}
        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-300 font-extrabold text-xs cursor-pointer"
      >
        {saving ? 'Saving...' : 'Save Android Asset Links'}
      </button>
    </section>
  );
}
