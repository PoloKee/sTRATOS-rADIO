import React, { useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Megaphone,
  Music2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { PromotionalItem } from '../../types/radio';
import { getContrastTextMode } from '../../lib/siteCmsDefaults';
import { StudioArtwork } from '../StudioArtwork';

interface AdminPromosPanelProps {
  promotionalItems: PromotionalItem[];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onRefreshAll: () => Promise<void>;
  showToast: (msg: string) => void;
}

interface PromoFormState {
  title: string;
  subtitle: string;
  body: string;
  contentType: 'image' | 'music' | 'video' | 'announcement';
  badgeLabel: string;
  mediaImageUrl: string;
  audioUrl: string;
  youtubeUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  bgColor: string;
  accentColor: string;
  placement: 'frontpage_promo' | 'frontpage_banner' | 'sidebar';
  displayOrder: number;
  isActive: boolean;
}

const EMPTY_PROMO: PromoFormState = {
  title: '',
  subtitle: '',
  body: '',
  contentType: 'image',
  badgeLabel: 'Featured Promo',
  mediaImageUrl: '',
  audioUrl: '',
  youtubeUrl: '',
  ctaLabel: 'Explore Now',
  ctaUrl: '#channels',
  bgColor: '#111827',
  accentColor: '#FACC15',
  placement: 'frontpage_promo',
  displayOrder: 0,
  isActive: true,
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read uploaded file.'));
    reader.readAsDataURL(file);
  });
}

export const AdminPromosPanel: React.FC<AdminPromosPanelProps> = ({
  promotionalItems,
  apiFetch,
  onRefreshAll,
  showToast,
}) => {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<PromoFormState>(EMPTY_PROMO);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<'image' | 'audio' | null>(null);

  const sortedPromos = useMemo(
    () => [...promotionalItems].sort((a, b) => a.displayOrder - b.displayOrder || b.id - a.id),
    [promotionalItems],
  );

  const startCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_PROMO, displayOrder: sortedPromos.length });
  };

  const startEdit = (item: PromotionalItem) => {
    const validType = (['image', 'music', 'video', 'announcement'] as const).includes(
      item.contentType as PromoFormState['contentType'],
    )
      ? (item.contentType as PromoFormState['contentType'])
      : 'image';
    const validPlacement = (['frontpage_promo', 'frontpage_banner', 'sidebar'] as const).includes(
      item.placement as PromoFormState['placement'],
    )
      ? (item.placement as PromoFormState['placement'])
      : 'frontpage_promo';
    setEditingId(item.id);
    setForm({
      title: item.title,
      subtitle: item.subtitle || '',
      body: item.body,
      contentType: validType,
      badgeLabel: item.badgeLabel || 'Featured Promo',
      mediaImageUrl: item.mediaImageUrl || '',
      audioUrl: item.audioUrl || '',
      youtubeUrl: item.youtubeUrl || '',
      ctaLabel: item.ctaLabel || 'Explore Now',
      ctaUrl: item.ctaUrl || '#channels',
      bgColor: item.bgColor || '#111827',
      accentColor: item.accentColor || '#FACC15',
      placement: validPlacement,
      displayOrder: item.displayOrder ?? 0,
      isActive: item.isActive,
    });
  };

  const handleUploadAsset = async (kind: 'image' | 'audio', file: File | null) => {
    if (!file) return;
    setUploadingMedia(kind);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload-media', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, kind }),
      });
      if (kind === 'image') {
        setForm((prev) => ({ ...prev, mediaImageUrl: res.url }));
        showToast('Promotional picture uploaded.');
      } else {
        setForm((prev) => ({ ...prev, audioUrl: res.url, contentType: 'music' }));
        showToast('Promotional music track uploaded.');
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : `Failed to upload ${kind}.`);
    } finally {
      setUploadingMedia(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        subtitle: form.subtitle.trim() || null,
        mediaImageUrl: form.mediaImageUrl.trim() || null,
        audioUrl: form.audioUrl.trim() || null,
        youtubeUrl: form.youtubeUrl.trim() || null,
        ctaUrl: form.ctaUrl.trim() || null,
        displayOrder: Number(form.displayOrder) || 0,
      };
      if (editingId) {
        await apiFetch(`/api/admin/promos/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast(`Promotional card "${form.title}" updated on Front Page.`);
      } else {
        await apiFetch('/api/admin/promos', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(`Promotional card "${form.title}" published to Front Page.`);
        startCreate();
      }
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save promotional item.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: PromotionalItem) => {
    try {
      await apiFetch(`/api/admin/promos/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      showToast(`"${item.title}" ${!item.isActive ? 'activated' : 'paused'} on Front Page.`);
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update promo visibility.');
    }
  };

  const handleDelete = async (item: PromotionalItem) => {
    try {
      await apiFetch(`/api/admin/promos/${item.id}`, { method: 'DELETE' });
      if (editingId === item.id) startCreate();
      showToast(`Deleted promotional card "${item.title}".`);
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not delete promo.');
    }
  };

  const previewIsLight = getContrastTextMode(form.bgColor) === 'dark';

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Existing Promotional Items List */}
      <div className="console-panel rounded-lg p-5 lg:col-span-5 space-y-4 h-fit">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-white">
              Front Page Promotional Slots ({sortedPromos.length})
            </h3>
            <p className="text-xs text-slate-400">
              Load pictures, playable music tracks, YouTube videos, or sponsored campaigns.
            </p>
          </div>
          <button
            type="button"
            onClick={startCreate}
            className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Promo
          </button>
        </div>

        <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
          {sortedPromos.map((item) => {
            const selected = editingId === item.id;
            return (
              <div
                key={item.id}
                onClick={() => startEdit(item)}
                className={`console-well cursor-pointer rounded-md p-3.5 transition-colors ${
                  selected ? 'border-amber-400/70' : 'hover:border-slate-600'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-sm border border-slate-800">
                      <StudioArtwork
                        src={item.mediaImageUrl}
                        title={item.title}
                        accentColor={item.accentColor}
                        compact
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-mono uppercase text-slate-400">
                        <span
                          className="h-2 w-2 rounded-xs shrink-0"
                          style={{ backgroundColor: item.accentColor }}
                        />
                        <span>{item.contentType}</span>
                        <span>·</span>
                        <span>Order #{item.displayOrder}</span>
                      </div>
                      <div className="truncate text-sm font-semibold text-white">{item.title}</div>
                      <div className="truncate text-xs text-slate-400">
                        {item.subtitle || item.body}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleActive(item);
                      }}
                      title={item.isActive ? 'Pause promo' : 'Activate promo'}
                      className={`rounded-sm p-1.5 ${
                        item.isActive ? 'text-emerald-400 hover:bg-slate-800' : 'text-slate-500 hover:bg-slate-800'
                      }`}
                    >
                      {item.isActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(item);
                      }}
                      title="Delete promo"
                      className="rounded-sm p-1.5 text-rose-400 hover:bg-slate-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {sortedPromos.length === 0 && (
            <div className="console-well rounded-md p-6 text-center text-xs text-slate-400">
              No promotional cards yet. Create one to showcase pictures, music, or YouTube videos on the Front Page.
            </div>
          )}
        </div>
      </div>

      {/* Right: Editor + Live Preview */}
      <form
        onSubmit={handleSubmit}
        className="console-panel-double rounded-lg p-5 lg:col-span-7 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-display text-2xl font-bold text-white">
              {editingId ? `Editing Promo #${editingId}` : 'Publish New Front Page Promotion'}
            </h3>
            <p className="text-xs text-slate-400">
              First active promo displays as the lead spotlight banner; additional items render in the showcase grid.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={startCreate}
              className="tactile-btn rounded-sm px-3 py-1.5 text-xs text-slate-300"
            >
              Switch to New
            </button>
          )}
        </div>

        {/* Content Type Selector */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { id: 'image', label: 'Picture / Banner', icon: ImageIcon },
              { id: 'music', label: 'Playable Music', icon: Music2 },
              { id: 'video', label: 'YouTube Video', icon: Film },
              { id: 'announcement', label: 'Announcement', icon: Megaphone },
            ] as const
          ).map((ct) => {
            const Icon = ct.icon;
            return (
              <button
                key={ct.id}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, contentType: ct.id }))}
                className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition-colors ${
                  form.contentType === ct.id
                    ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                    : 'border-slate-800 bg-[#080B12] text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {ct.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Promo Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Summer AI Mixtape Premiere"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Subtitle / Artist / Tagline</label>
            <input
              type="text"
              value={form.subtitle}
              onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))}
              placeholder="e.g. Exclusive 48-Hour Front Page Takeover"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Promotional Description *</label>
          <textarea
            rows={3}
            required
            value={form.body}
            onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
            placeholder="Describe the featured drop, studio announcement, live showcase, or campaign..."
            className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
          />
        </div>

        {/* Media Uploads (Picture + Optional Music / YouTube) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="console-well rounded-md p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Picture / Cover Artwork</span>
              <label className="tactile-btn inline-flex cursor-pointer items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] font-semibold text-blue-300">
                <Upload className="h-3 w-3" />
                {uploadingMedia === 'image' ? 'Uploading...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadAsset('image', e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <input
              type="text"
              value={form.mediaImageUrl}
              onChange={(e) => setForm((p) => ({ ...p, mediaImageUrl: e.target.value }))}
              placeholder="/uploads/... or https://..."
              className="w-full rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
            />
          </div>

          {form.contentType === 'video' ? (
            <div className="console-well rounded-md p-3 space-y-2">
              <span className="block text-xs font-semibold text-white">YouTube Video Link *</span>
              <input
                type="url"
                required
                value={form.youtubeUrl}
                onChange={(e) => setForm((p) => ({ ...p, youtubeUrl: e.target.value }))}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
              />
              <span className="block text-[11px] text-slate-400">
                Embeds directly inside the Front Page promotional player.
              </span>
            </div>
          ) : (
            <div className="console-well rounded-md p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Music Audio File {form.contentType === 'music' ? '*' : '(Optional)'}
                </span>
                <label className="tactile-btn inline-flex cursor-pointer items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  <Upload className="h-3 w-3" />
                  {uploadingMedia === 'audio' ? 'Uploading...' : 'Upload Audio'}
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/flac"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadAsset('audio', e.target.files?.[0] || null);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <input
                type="text"
                value={form.audioUrl}
                onChange={(e) => setForm((p) => ({ ...p, audioUrl: e.target.value }))}
                placeholder="/uploads/... or https://...mp3"
                className="w-full rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 font-mono text-[11px] text-slate-200"
              />
            </div>
          )}
        </div>

        {/* Badge, CTA, Colors & Ordering */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Eyebrow / Label</label>
            <input
              type="text"
              value={form.badgeLabel}
              onChange={(e) => setForm((p) => ({ ...p, badgeLabel: e.target.value }))}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Action Button Label</label>
            <input
              type="text"
              value={form.ctaLabel}
              onChange={(e) => setForm((p) => ({ ...p, ctaLabel: e.target.value }))}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Destination (#channels, #portals, or https://)
            </label>
            <input
              type="text"
              value={form.ctaUrl}
              onChange={(e) => setForm((p) => ({ ...p, ctaUrl: e.target.value }))}
              placeholder="#channels or https://..."
              className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Card Background</label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={form.bgColor}
                onChange={(e) => setForm((p) => ({ ...p, bgColor: e.target.value }))}
                className="h-9 w-11 rounded-sm border border-slate-700 bg-[#06080D] p-0.5"
              />
              <input
                type="text"
                value={form.bgColor}
                onChange={(e) => setForm((p) => ({ ...p, bgColor: e.target.value }))}
                className="console-well w-full rounded-sm px-2 py-1.5 font-mono text-[11px] text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Accent &amp; Button Color</label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={form.accentColor}
                onChange={(e) => setForm((p) => ({ ...p, accentColor: e.target.value }))}
                className="h-9 w-11 rounded-sm border border-slate-700 bg-[#06080D] p-0.5"
              />
              <input
                type="text"
                value={form.accentColor}
                onChange={(e) => setForm((p) => ({ ...p, accentColor: e.target.value }))}
                className="console-well w-full rounded-sm px-2 py-1.5 font-mono text-[11px] text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Display Order</label>
            <input
              type="number"
              min={0}
              max={999}
              value={form.displayOrder}
              onChange={(e) => setForm((p) => ({ ...p, displayOrder: Number(e.target.value) }))}
              className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div className="flex items-end">
            <label className="console-well flex w-full cursor-pointer items-center justify-between rounded-md px-3 py-2 text-xs text-slate-200">
              <span>Live on Home</span>
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                className="accent-amber-400"
              />
            </label>
          </div>
        </div>

        {/* Live Color & Contrast Preview */}
        <div
          className="rounded-md border p-4 transition-colors"
          style={{
            backgroundColor: form.bgColor,
            borderColor: `${form.accentColor}88`,
          }}
        >
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: previewIsLight ? '#0F172A' : form.accentColor }}
          >
            Live Preview · {form.badgeLabel || 'Featured Promo'}
          </div>
          <div
            className={`mt-1 font-display text-2xl font-bold ${
              previewIsLight ? 'text-slate-950' : 'text-white'
            }`}
          >
            {form.title || 'Your Promotional Headline'}
          </div>
          <p
            className={`mt-1 text-xs line-clamp-2 ${
              previewIsLight ? 'text-slate-800' : 'text-slate-300'
            }`}
          >
            {form.body || 'Preview of how this promotional block renders on the Polo Energy Front Page.'}
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="tactile-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving
            ? 'Saving Promotional Slot...'
            : editingId
              ? 'Save Changes to Promotional Slot'
              : 'Publish to Front Page Promotional Area'}
        </button>
      </form>
    </div>
  );
};
