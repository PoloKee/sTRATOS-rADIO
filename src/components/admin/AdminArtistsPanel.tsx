import React, { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Artist } from '../../types/radio';
import type { ArtistApplicationRecord } from '../../services/artistPortalService';
import { StudioArtwork } from '../StudioArtwork';

interface AdminArtistsPanelProps {
  artists: Artist[];
  artistApplications: ArtistApplicationRecord[];
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onRefreshAll: () => Promise<void>;
  onReviewApplication: (id: number | string, status: 'approved' | 'rejected', notes: string) => Promise<void>;
  showToast: (msg: string) => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });
}

export const AdminArtistsPanel: React.FC<AdminArtistsPanelProps> = ({
  artists,
  artistApplications,
  apiFetch,
  onRefreshAll,
  onReviewApplication,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState('All');
  const [selectedId, setSelectedId] = useState<number | null>(artists[0]?.id ?? null);
  const [creatingNew, setCreatingNew] = useState(false);

  const allGenres = useMemo(() => {
    const set = new Set<string>();
    for (const a of artists) {
      (a.genres || '')
        .split(/[,/|]+/)
        .map((g) => g.trim())
        .filter(Boolean)
        .forEach((g) => set.add(g));
    }
    return ['All', ...Array.from(set).sort()];
  }, [artists]);

  const filteredArtists = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artists.filter((a) => {
      if (
        genreFilter !== 'All' &&
        !a.genres.toLowerCase().includes(genreFilter.toLowerCase())
      ) {
        return false;
      }
      if (q && !`${a.name} ${a.genres} ${a.region} ${a.bio}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [artists, search, genreFilter]);

  const selectedArtist = useMemo(
    () => artists.find((a) => a.id === selectedId) || filteredArtists[0] || null,
    [artists, selectedId, filteredArtists],
  );

  const [editDraft, setEditDraft] = useState<Partial<Artist>>({});
  const [saving, setSaving] = useState(false);

  const startEdit = (artist: Artist) => {
    setCreatingNew(false);
    setSelectedId(artist.id);
    setEditDraft({
      name: artist.name,
      genres: artist.genres,
      region: artist.region,
      bio: artist.bio,
      avatarUrl: artist.avatarUrl || '',
      verified: artist.verified,
      featured: artist.featured,
      artistOfTheWeek: artist.artistOfTheWeek,
      artistOfTheMonth: artist.artistOfTheMonth,
      isNewlyEmerged: artist.isNewlyEmerged,
      monthlyListeners: artist.monthlyListeners,
      followersCount: artist.followersCount,
      upcomingRelease: artist.upcomingRelease || '',
      interviewSummary: artist.interviewSummary || '',
    });
  };

  React.useEffect(() => {
    if (selectedArtist && !creatingNew) {
      startEdit(selectedArtist);
    }
  }, [selectedArtist?.id]);

  const handleCreateStart = () => {
    setCreatingNew(true);
    setEditDraft({
      name: '',
      genres: 'Electronic, Pop',
      region: 'Global',
      bio: '',
      avatarUrl: '',
      verified: true,
      featured: false,
      artistOfTheWeek: false,
      artistOfTheMonth: false,
      isNewlyEmerged: true,
      monthlyListeners: 12000,
      followersCount: 3500,
      upcomingRelease: '',
      interviewSummary: '',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (creatingNew) {
        const res = await apiFetch<{ artist: Artist }>('/api/admin/artists', {
          method: 'POST',
          body: JSON.stringify({
            ...editDraft,
            monthlyListeners: Number(editDraft.monthlyListeners) || 0,
            followersCount: Number(editDraft.followersCount) || 0,
            avatarUrl: String(editDraft.avatarUrl || '').trim() || null,
          }),
        });
        showToast(`Registered artist "${res.artist.name}" added to directory & genre dropdown.`);
        setCreatingNew(false);
        setSelectedId(res.artist.id);
      } else if (selectedArtist) {
        await apiFetch(`/api/admin/artists/${selectedArtist.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...editDraft,
            monthlyListeners: Number(editDraft.monthlyListeners) || 0,
            followersCount: Number(editDraft.followersCount) || 0,
            avatarUrl: String(editDraft.avatarUrl || '').trim() || null,
          }),
        });
        showToast(`Updated artist "${String(editDraft.name)}" live across the site.`);
      }
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save artist.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (artist: Artist) => {
    try {
      await apiFetch(`/api/admin/artists/${artist.id}`, { method: 'DELETE' });
      showToast(`Removed artist "${artist.name}".`);
      await onRefreshAll();
      setSelectedId(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not delete artist.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="console-panel flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search registered artists..."
              className="console-well w-full rounded-md py-2 pl-9 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={genreFilter}
            onChange={(e) => setGenreFilter(e.target.value)}
            className="console-well rounded-md px-3 py-2 text-xs text-slate-200"
          >
            {allGenres.map((g) => (
              <option key={g} value={g}>
                {g === 'All' ? `All Genres (${artists.length})` : g}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleCreateStart}
          className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Register New Artist
        </button>
      </div>

      {/* Main Two-Column Registered Artists Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Scrollable Table of ALL Registered Artists */}
        <div className="console-panel rounded-lg p-5 xl:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl font-bold text-white">
              All Registered Artists ({filteredArtists.length})
            </h3>
            <span className="text-[11px] text-slate-400">
              Synced with Homepage Genre Dropdown
            </span>
          </div>

          <div className="max-h-[600px] divide-y divide-slate-800/80 overflow-y-auto pr-1">
            {filteredArtists.map((artist) => {
              const active = !creatingNew && selectedArtist?.id === artist.id;
              return (
                <button
                  key={artist.id}
                  type="button"
                  onClick={() => startEdit(artist)}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition-colors rounded-md ${
                    active ? 'bg-blue-600/15 border border-blue-500/40' : 'hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-md border border-slate-700/80">
                      <StudioArtwork src={artist.avatarUrl} title={artist.name} compact />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-sm text-white">
                        {artist.name}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {artist.genres} · {artist.region}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px]">
                        {artist.artistOfTheMonth && (
                          <span className="text-violet-300 font-semibold">AI Artist of Month</span>
                        )}
                        {artist.artistOfTheWeek && (
                          <span className="text-amber-300 font-semibold">Polo Energy Spotlight</span>
                        )}
                        {artist.isNewlyEmerged && (
                          <span className="text-blue-300 font-semibold">Newly Emerged</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    <div>{artist.monthlyListeners.toLocaleString()}</div>
                    <div className="text-[10px] text-slate-500">monthly</div>
                  </div>
                </button>
              );
            })}
            {filteredArtists.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">
                No registered artists match your filter.
              </div>
            )}
          </div>
        </div>

        {/* Right: Artist Full Field & Picture Editor */}
        <form
          onSubmit={handleSave}
          className="console-panel-double rounded-lg p-6 xl:col-span-6 space-y-4 h-fit"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-400">
                {creatingNew ? 'New Artist Record' : 'Edit Registered Artist'}
              </div>
              <h3 className="font-display text-2xl font-bold text-white">
                {creatingNew ? 'Create Artist Profile' : selectedArtist?.name || 'Select Artist'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {!creatingNew && selectedArtist && (
                <button
                  type="button"
                  onClick={() => void handleDelete(selectedArtist)}
                  className="tactile-btn inline-flex items-center gap-1 rounded-md px-3 py-2 text-xs text-rose-300 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : creatingNew ? 'Register Artist' : 'Save Artist'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Artist Name</label>
              <input
                type="text"
                required
                value={String(editDraft.name || '')}
                onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Genres (comma-separated for Dropdown Sections)
              </label>
              <input
                type="text"
                required
                value={String(editDraft.genres || '')}
                onChange={(e) => setEditDraft((p) => ({ ...p, genres: e.target.value }))}
                placeholder="Electronic, Hip-Hop, Pop"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Region</label>
              <input
                type="text"
                value={String(editDraft.region || '')}
                onChange={(e) => setEditDraft((p) => ({ ...p, region: e.target.value }))}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Upcoming Release</label>
              <input
                type="text"
                value={String(editDraft.upcomingRelease || '')}
                onChange={(e) => setEditDraft((p) => ({ ...p, upcomingRelease: e.target.value }))}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Monthly Listeners</label>
              <input
                type="number"
                min={0}
                value={Number(editDraft.monthlyListeners ?? 0)}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, monthlyListeners: Number(e.target.value) }))
                }
                className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Followers Count</label>
              <input
                type="number"
                min={0}
                value={Number(editDraft.followersCount ?? 0)}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, followersCount: Number(e.target.value) }))
                }
                className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Artist Portrait Picture (URL or Upload)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={String(editDraft.avatarUrl || '')}
                onChange={(e) => setEditDraft((p) => ({ ...p, avatarUrl: e.target.value }))}
                placeholder="/src/assets/images/... or upload"
                className="console-well flex-1 rounded-md px-3 py-2 text-xs text-white"
              />
              <label className="tactile-btn inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-2 text-xs font-semibold text-slate-200 whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                Upload
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await fileToDataUrl(file);
                      const res = await apiFetch<{ url: string }>('/api/admin/upload-media', {
                        method: 'POST',
                        body: JSON.stringify({ dataUrl, kind: 'image' }),
                      });
                      setEditDraft((p) => ({ ...p, avatarUrl: res.url }));
                      showToast('Artist portrait uploaded.');
                    } catch (err: unknown) {
                      showToast(err instanceof Error ? err.message : 'Upload failed.');
                    }
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Artist Bio</label>
            <textarea
              rows={3}
              required
              value={String(editDraft.bio || '')}
              onChange={(e) => setEditDraft((p) => ({ ...p, bio: e.target.value }))}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              Studio Interview Excerpt
            </label>
            <textarea
              rows={2}
              value={String(editDraft.interviewSummary || '')}
              onChange={(e) => setEditDraft((p) => ({ ...p, interviewSummary: e.target.value }))}
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 border-t border-slate-800 pt-3 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editDraft.verified)}
                onChange={(e) => setEditDraft((p) => ({ ...p, verified: e.target.checked }))}
                className="h-4 w-4 accent-blue-500"
              />
              Verified Artist
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editDraft.isNewlyEmerged)}
                onChange={(e) => setEditDraft((p) => ({ ...p, isNewlyEmerged: e.target.checked }))}
                className="h-4 w-4 accent-blue-400"
              />
              Newly Emerged (Front Page Left)
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editDraft.artistOfTheMonth)}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, artistOfTheMonth: e.target.checked }))
                }
                className="h-4 w-4 accent-violet-500"
              />
              AI Artist of the Month (Right)
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editDraft.artistOfTheWeek)}
                onChange={(e) =>
                  setEditDraft((p) => ({ ...p, artistOfTheWeek: e.target.checked }))
                }
                className="h-4 w-4 accent-amber-400"
              />
              Polo Energy 7-Day Spotlight
            </label>
          </div>
        </form>
      </div>

      {/* Pending Artist Portal Applications */}
      <div className="console-panel rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-blue-400" />
          <h3 className="font-display text-2xl font-bold text-white">
            Incoming Artist Applications ({artistApplications.length})
          </h3>
        </div>
        {artistApplications.length === 0 ? (
          <p className="text-xs text-slate-500">
            Artist applications submitted through the Artist Portal appear here in real time.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {artistApplications.map((app) => (
              <div
                key={app.id}
                className="console-well flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-white">
                    {app.stageName}{' '}
                    <span className="font-normal text-slate-400">({app.legalName})</span>
                  </div>
                  <div className="text-slate-400">
                    {app.primaryGenres} · {app.region} ·{' '}
                    <span className="font-mono capitalize text-blue-300">
                      {app.status.replace('_', ' ')}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void onReviewApplication(
                        app.id,
                        'approved',
                        'Verified Polo Energy artist credentials approved.',
                      )
                    }
                    className="tactile-btn-primary inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <Check className="h-3 w-3" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onReviewApplication(
                        app.id,
                        'rejected',
                        'Additional rights documentation requested.',
                      )
                    }
                    className="tactile-btn inline-flex items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] text-rose-300"
                  >
                    <X className="h-3 w-3" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
