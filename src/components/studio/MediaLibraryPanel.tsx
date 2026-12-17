import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  Lock,
  Play,
  Plus,
  Search,
  Star,
  Upload,
} from 'lucide-react';
import type { StudioMediaAsset } from '../../types/studio';

const MEDIA_CATEGORIES = [
  'all',
  'music',
  'music_video',
  'jingle',
  'commercial',
  'show_intro',
  'sfx',
  'image',
  'animated_graphic',
  'artist_photo',
  'interview',
  'archived_broadcast',
  'branding',
  'video_bg',
  'countdown_graphic',
];

interface MediaLibraryPanelProps {
  assets: StudioMediaAsset[];
  canApproveRights: boolean;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onRefresh: () => Promise<void>;
  onCueAudio: (asset: StudioMediaAsset) => void;
  onToast: (msg: string) => void;
}

export const MediaLibraryPanel: React.FC<MediaLibraryPanelProps> = ({
  assets,
  canApproveRights,
  getAuthHeaders,
  onRefresh,
  onCueAudio,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [title, setTitle] = useState('');
  const [newCategory, setNewCategory] = useState('commercial');
  const [tags, setTags] = useState('');
  const [folderName, setFolderName] = useState('General');
  const [fileUrl, setFileUrl] = useState('');
  const [durationSec, setDurationSec] = useState(30);
  const [licenseHolder, setLicenseHolder] = useState('');
  const [licenseNotes, setLicenseNotes] = useState('');
  const [rightsApproved, setRightsApproved] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (category !== 'all' && a.category !== category) return false;
      if (onlyFavorites && !a.isFavorite) return false;
      if (!q) return true;
      return `${a.title} ${a.tags} ${a.folderName} ${a.licenseHolder || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [assets, search, category, onlyFavorites]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 16 * 1024 * 1024) {
      onToast('Direct upload capped at 16MB; paste an external CDN URL for larger video masters.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileUrl(reader.result);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          title,
          category: newCategory,
          tags,
          folderName,
          fileUrl: fileUrl || null,
          durationSec,
          licenseHolder: licenseHolder || null,
          licenseNotes: licenseNotes || null,
          rightsApproved: canApproveRights ? rightsApproved : false,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not save media asset');
      setTitle('');
      setTags('');
      setFileUrl('');
      setLicenseHolder('');
      setLicenseNotes('');
      await onRefresh();
      onToast('Asset added to centralized Broadcast Media Library');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Media upload failed');
    }
  };

  const toggleAssetFlag = async (id: number, body: Record<string, boolean>) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/media/${id}/approve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Action denied');
      await onRefresh();
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Upload & Licensing Form */}
      <div className="console-panel rounded-lg p-5 space-y-4 lg:col-span-4">
        <div className="border-b border-slate-800 pb-3">
          <h3 className="font-display text-2xl font-bold text-white">
            Media Library & Licensing
          </h3>
          <p className="text-xs text-slate-400">
            Assets require verified copyright clearance before automated broadcast air.
          </p>
        </div>

        <form onSubmit={handleUploadAsset} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-300">Asset Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Top 40 Commercial Spot #3"
              className="console-well w-full rounded-md px-3 py-2 text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-medium text-slate-300">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="console-well w-full rounded-md px-2.5 py-2 text-white"
              >
                {MEDIA_CATEGORIES.filter((c) => c !== 'all').map((c) => (
                  <option key={c} value={c} className="bg-slate-900">
                    {c.replace('_', ' ').toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Folder</label>
              <input
                type="text"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-300">Direct URL or Upload File</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://... or upload audio/image"
                className="console-well flex-1 rounded-md px-3 py-2 text-white"
              />
              <label className="tactile-btn inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-2 text-xs text-slate-200">
                <Upload className="h-3.5 w-3.5" />
                File
                <input type="file" accept="audio/*,image/*,video/*" onChange={handleFilePick} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-medium text-slate-300">Duration (sec)</label>
              <input
                type="number"
                min={1}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="console-well w-full rounded-md px-3 py-2 text-white font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">Tags</label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="intro, sponsor, pop"
                className="console-well w-full rounded-md px-3 py-2 text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-300">Rights / License Holder</label>
            <input
              type="text"
              value={licenseHolder}
              onChange={(e) => setLicenseHolder(e.target.value)}
              placeholder="e.g. Polo Energy Publishing Group"
              className="console-well w-full rounded-md px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-300">Licensing Notes</label>
            <textarea
              rows={2}
              value={licenseNotes}
              onChange={(e) => setLicenseNotes(e.target.value)}
              className="console-well w-full rounded-md px-3 py-2 text-white"
            />
          </div>

          {canApproveRights && (
            <label className="flex items-center gap-2 text-emerald-300">
              <input
                type="checkbox"
                checked={rightsApproved}
                onChange={(e) => setRightsApproved(e.target.checked)}
              />
              Mark copyright & broadcast license cleared
            </label>
          )}

          <button
            type="submit"
            className="tactile-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-md py-2.5 font-semibold text-white"
          >
            <Plus className="h-4 w-4" /> Save to Media Vault
          </button>
        </form>
      </div>

      {/* Right: Filterable Media Grid */}
      <div className="console-panel rounded-lg p-5 space-y-4 lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search music, jingles, commercials, video backgrounds, tags..."
              className="console-well w-full rounded-md py-2 pl-9 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="console-well rounded-md px-3 py-2 text-xs text-white"
          >
            {MEDIA_CATEGORIES.map((c) => (
              <option key={c} value={c} className="bg-slate-900">
                {c === 'all' ? 'All Categories' : c.replace('_', ' ').toUpperCase()}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOnlyFavorites((p) => !p)}
            className={`rounded-md px-3 py-2 text-xs font-semibold border ${
              onlyFavorites
                ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                : 'border-slate-700 bg-slate-900 text-slate-300'
            }`}
          >
            ★ Favorites
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-h-[540px] overflow-y-auto pr-1">
          {filtered.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col justify-between rounded-md border border-slate-800 bg-slate-900/60 p-3.5 space-y-2.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-blue-400">
                      {asset.category.replace('_', ' ')} · {asset.durationSec}s
                    </span>
                    <h4 className="truncate text-sm font-bold text-white">{asset.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleAssetFlag(asset.id, { isFavorite: !asset.isFavorite })}
                    className={asset.isFavorite ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'}
                  >
                    <Star className={`h-4 w-4 ${asset.isFavorite ? 'fill-amber-400' : ''}`} />
                  </button>
                </div>

                <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>{asset.folderName}</span>
                  <span>·</span>
                  <span>Used {asset.usageCount}×</span>
                </div>
                {asset.licenseHolder && (
                  <div className="mt-1 text-[11px] text-slate-400 truncate">
                    Rights: {asset.licenseHolder}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-800 pt-2.5">
                {asset.rightsApproved ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Cleared for Air
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400">
                    <Lock className="h-3.5 w-3.5" /> License Pending
                  </span>
                )}

                <div className="flex items-center gap-2">
                  {canApproveRights && (
                    <button
                      type="button"
                      onClick={() =>
                        void toggleAssetFlag(asset.id, { rightsApproved: !asset.rightsApproved })
                      }
                      className="rounded border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                    >
                      {asset.rightsApproved ? 'Revoke' : 'Approve'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!asset.rightsApproved}
                    onClick={() => {
                      void toggleAssetFlag(asset.id, { incrementUsage: true });
                      onCueAudio(asset);
                    }}
                    className="tactile-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                    title={
                      asset.rightsApproved
                        ? 'Trigger on broadcast deck'
                        : 'Blocked: Clear copyright license first'
                    }
                  >
                    <Play className="h-3 w-3" /> Cue Air
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
