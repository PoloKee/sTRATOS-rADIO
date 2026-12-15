import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Globe,
  Layers,
  Lock,
  Play,
  Plus,
  PlusCircle,
  Save,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type {
  Station,
  StationFieldDefinition,
  StationTemplate,
} from '../../types/radio';
import { getContrastTextMode } from '../../lib/siteCmsDefaults';
import { StudioArtwork } from '../StudioArtwork';

interface StationTemplateRegistryPanelProps {
  stations: Station[];
  fieldRegistry: StationFieldDefinition[];
  templates: StationTemplate[];
  initialStationId?: number | null;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  onRefreshAll: () => Promise<void>;
  showToast: (msg: string) => void;
  onTuneStation: (station: Station) => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const StationTemplateRegistryPanel: React.FC<StationTemplateRegistryPanelProps> = ({
  stations,
  fieldRegistry,
  templates,
  initialStationId,
  apiFetch,
  onRefreshAll,
  showToast,
  onTuneStation,
}) => {
  const [subMode, setSubMode] = useState<'template' | 'registry' | 'new'>('template');
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [currentIndex, setCurrentIndex] = useState(0);

  // Ordered stations (AI Top 40 first so yellow flagship is immediately accessible)
  const orderedStations = useMemo(() => {
    const list = [...stations].sort((a, b) => {
      if (a.slug === 'ai-top-40') return -1;
      if (b.slug === 'ai-top-40') return 1;
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    if (genreFilter === 'All') return list;
    return list.filter((s) => s.genre === genreFilter);
  }, [stations, genreFilter]);

  const genres = useMemo(
    () => ['All', ...Array.from(new Set(stations.map((s) => s.genre))).sort()],
    [stations],
  );

  useEffect(() => {
    if (initialStationId && orderedStations.length > 0) {
      const idx = orderedStations.findIndex((s) => s.id === initialStationId);
      if (idx >= 0) setCurrentIndex(idx);
    }
  }, [initialStationId, orderedStations]);

  useEffect(() => {
    if (currentIndex >= orderedStations.length && orderedStations.length > 0) {
      setCurrentIndex(0);
    }
  }, [orderedStations.length, currentIndex]);

  const activeStation = orderedStations[currentIndex] || null;

  // Draft state for currently viewed station page
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [customDraft, setCustomDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // New custom registry field state
  const [regKey, setRegKey] = useState('');
  const [regLabel, setRegLabel] = useState('');
  const [regType, setRegType] = useState<'text' | 'textarea' | 'number' | 'color' | 'select'>('text');
  const [regDefault, setRegDefault] = useState('');
  const [regHomepage, setRegHomepage] = useState(true);
  const [addingField, setAddingField] = useState(false);

  // New station creation state
  const [stName, setStName] = useState('');
  const [stGenre, setStGenre] = useState('Electronic');
  const [stMood, setStMood] = useState('Kinetic');
  const [stEnergy, setStEnergy] = useState<'Chill' | 'Mid-Tempo' | 'High Energy' | 'Peak'>('High Energy');
  const [stRegion, setStRegion] = useState('Global');
  const [stAccent, setStAccent] = useState('#FACC15');
  const [stBpm, setStBpm] = useState(124);
  const [stCategory, setStCategory] = useState<'main' | 'specialty'>('main');
  const [stPreset, setStPreset] = useState<'electronic' | 'hiphop' | 'lofi' | 'pop' | 'rock' | 'afro' | 'ambient'>('electronic');
  const [stDescription, setStDescription] = useState('');
  const [creatingStation, setCreatingStation] = useState(false);

  useEffect(() => {
    if (!activeStation) return;
    setDraft({
      name: activeStation.name,
      genre: activeStation.genre,
      energy: activeStation.energy,
      listenersCount: activeStation.listenersCount,
      tagline: activeStation.tagline || '',
      description: activeStation.description,
      bgColor: activeStation.bgColor || '#0F1523',
      accentColor: activeStation.accentColor || '#3B82F6',
      listenButtonLabel: activeStation.listenButtonLabel || 'Listen Live',
      listenButtonColor: activeStation.listenButtonColor || activeStation.accentColor || '#3B82F6',
      artworkUrl: activeStation.artworkUrl || '',
      region: activeStation.region,
      language: activeStation.language,
      category: activeStation.category,
      status: activeStation.status,
      featured: activeStation.featured,
      trending: activeStation.trending,
      submissionEligible: activeStation.submissionEligible,
      mood: activeStation.mood,
      era: activeStation.era,
      instrumentation: activeStation.instrumentation,
      programmingMode: activeStation.programmingMode,
      rotationRule: activeStation.rotationRule,
      bpmBase: activeStation.bpmBase,
      musicalKey: activeStation.musicalKey,
      synthPreset: activeStation.synthPreset,
      fieldsLocked: Boolean(activeStation.fieldsLocked),
    });
    setCustomDraft(safeParseJson<Record<string, string>>(activeStation.customFieldsJson, {}));
  }, [activeStation]);

  const goPrev = () => {
    if (orderedStations.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + orderedStations.length) % orderedStations.length);
  };

  const goNext = () => {
    if (orderedStations.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % orderedStations.length);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (subMode !== 'template') return;
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleSaveStation = async () => {
    if (!activeStation) return;
    setSaving(true);
    try {
      await apiFetch(`/api/admin/stations/${activeStation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...draft,
          listenersCount: Number(draft.listenersCount) || 0,
          bpmBase: Number(draft.bpmBase) || 120,
          artworkUrl: String(draft.artworkUrl || '').trim() || null,
          tagline: String(draft.tagline || '').trim() || null,
          customFieldsJson: JSON.stringify(customDraft),
        }),
      });
      showToast(`Saved "${String(draft.name)}" — live on Homepage & Channels.`);
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to save station.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLock = async () => {
    if (!activeStation) return;
    const nextLocked = !Boolean(draft.fieldsLocked);
    try {
      await apiFetch(`/api/admin/stations/${activeStation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fieldsLocked: nextLocked }),
      });
      setDraft((prev) => ({ ...prev, fieldsLocked: nextLocked }));
      showToast(
        nextLocked
          ? `"${activeStation.name}" locked against accidental edits.`
          : `"${activeStation.name}" unlocked for editing.`,
      );
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not change station lock state.');
    }
  };

  const handleApplyTemplate = (tpl: StationTemplate) => {
    if (draft.fieldsLocked) {
      showToast('Unlock this station first before applying a template.');
      return;
    }
    const parsed = safeParseJson<Record<string, unknown>>(tpl.templateJson, {});
    setDraft((prev) => ({ ...prev, ...parsed }));
    showToast(`Applied template "${tpl.name}" to preview. Click Save Station to publish.`);
  };

  const handleSaveAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;
    setSavingTemplate(true);
    try {
      const snippet = {
        bgColor: draft.bgColor,
        accentColor: draft.accentColor,
        listenButtonLabel: draft.listenButtonLabel,
        listenButtonColor: draft.listenButtonColor,
        energy: draft.energy,
        region: draft.region,
        programmingMode: draft.programmingMode,
        rotationRule: draft.rotationRule,
      };
      await apiFetch('/api/admin/station-templates', {
        method: 'POST',
        body: JSON.stringify({
          name: newTemplateName.trim(),
          description: `Captured from ${String(draft.name || 'Station')}`,
          templateJson: JSON.stringify(snippet),
        }),
      });
      setNewTemplateName('');
      showToast('Station template saved to library.');
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleAddRegistryField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regKey.trim() || !regLabel.trim()) return;
    setAddingField(true);
    try {
      await apiFetch('/api/admin/field-registry', {
        method: 'POST',
        body: JSON.stringify({
          fieldKey: regKey.trim(),
          label: regLabel.trim(),
          fieldType: regType,
          sectionGroup: 'custom',
          defaultValue: regDefault.trim() || null,
          showOnHomepage: regHomepage,
        }),
      });
      setRegKey('');
      setRegLabel('');
      setRegDefault('');
      showToast('Custom field registered — now available on every station template page.');
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not add field to registry.');
    } finally {
      setAddingField(false);
    }
  };

  const handleToggleRegistryHomepage = async (f: StationFieldDefinition) => {
    try {
      await apiFetch(`/api/admin/field-registry/${f.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ showOnHomepage: !f.showOnHomepage }),
      });
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update field.');
    }
  };

  const handleDeleteRegistryField = async (id: number) => {
    try {
      await apiFetch(`/api/admin/field-registry/${id}`, { method: 'DELETE' });
      showToast('Custom registry field removed.');
      await onRefreshAll();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not delete field.');
    }
  };

  const handleCreateStation = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingStation(true);
    try {
      const res = await apiFetch<{ station: Station }>('/api/admin/stations', {
        method: 'POST',
        body: JSON.stringify({
          name: stName,
          category: stCategory,
          genre: stGenre,
          mood: stMood,
          energy: stEnergy,
          region: stRegion,
          accentColor: stAccent,
          bpmBase: Number(stBpm),
          synthPreset: stPreset,
          description: stDescription,
        }),
      });
      setStName('');
      setStDescription('');
      showToast(`Launched "${res.station.name}" live across the network.`);
      await onRefreshAll();
      setSubMode('template');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to create station.');
    } finally {
      setCreatingStation(false);
    }
  };

  const previewBg = String(draft.bgColor || '#0F1523');
  const previewAccent = String(draft.accentColor || '#FACC15');
  const previewBtnBg = String(draft.listenButtonColor || previewAccent);
  const previewDarkText = getContrastTextMode(previewBg) === 'dark';
  const previewBtnDark = getContrastTextMode(previewBtnBg) === 'dark';
  const isLocked = Boolean(draft.fieldsLocked);

  const customFields = fieldRegistry.filter((f) => !f.isCore);

  return (
    <div className="space-y-6">
      {/* Sub-navigation Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => setSubMode('template')}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              subMode === 'template' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Station Template Editor ({orderedStations.length})
          </button>
          <button
            type="button"
            onClick={() => setSubMode('registry')}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              subMode === 'registry' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Station Field Registry ({fieldRegistry.length})
          </button>
          <button
            type="button"
            onClick={() => setSubMode('new')}
            className={`inline-flex items-center gap-1.5 rounded-sm px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              subMode === 'new' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Launch New Station
          </button>
        </div>

        {subMode === 'template' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Genre filter:</span>
            <select
              value={genreFilter}
              onChange={(e) => {
                setGenreFilter(e.target.value);
                setCurrentIndex(0);
              }}
              className="rounded-md border border-slate-700 bg-[#070A11] px-2.5 py-1.5 text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              {genres.map((g) => (
                <option key={g} value={g}>
                  {g === 'All' ? `All Genres (${stations.length})` : g}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* MODE 1: ARROW-NAVIGABLE STATION TEMPLATE PAGE */}
      {subMode === 'template' && activeStation && (
        <div className="space-y-6">
          {/* Top Arrow Navigation Bar (Cycle Between Genres / Stations) */}
          <div className="console-panel-double flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
            <button
              type="button"
              onClick={goPrev}
              className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous Genre / Station
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-xs text-amber-400 tabular-nums">
                Station {currentIndex + 1} / {orderedStations.length}
              </span>
              <select
                aria-label="Jump to station"
                value={activeStation.id}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  const idx = orderedStations.findIndex((s) => s.id === id);
                  if (idx >= 0) setCurrentIndex(idx);
                }}
                className="console-well rounded-md px-3 py-2 text-xs font-semibold text-white min-w-[240px]"
              >
                {orderedStations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} — {st.genre} ({st.energy})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleToggleLock()}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                  isLocked
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                }`}
                title="Lock or unlock fields on this station"
              >
                {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {isLocked ? 'Fields Locked' : 'Unlocked'}
              </button>
            </div>

            <button
              type="button"
              onClick={goNext}
              className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              Next Genre / Station
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* LEFT: Standardized Station Fields Form */}
            <div className="console-panel rounded-lg p-6 space-y-6 xl:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-400">
                    Unified Station Page Template · Same Fields Across All Genres
                  </div>
                  <h3 className="mt-1 font-display text-3xl font-bold text-white">
                    {String(draft.name || activeStation.name)}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={saving || isLocked}
                  onClick={() => void handleSaveStation()}
                  className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Station Changes'}
                </button>
              </div>

              {isLocked && (
                <div className="rounded-md border border-amber-500/40 bg-amber-950/20 px-4 py-3 text-xs text-amber-200">
                  This station is currently locked to prevent accidental alterations. Click <strong>Fields Locked</strong> above to unlock editing.
                </div>
              )}

              {/* Group 1: Core Broadcast & Live Count Fields */}
              <div className="space-y-4">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  01. Core Identity, Live Count &amp; Description
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Station Title
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={String(draft.name || '')}
                      onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Genre
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={String(draft.genre || '')}
                      onChange={(e) => setDraft((p) => ({ ...p, genre: e.target.value }))}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Energy Label (e.g. HIGH ENERGY)
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={String(draft.energy || '')}
                      onChange={(e) => setDraft((p) => ({ ...p, energy: e.target.value }))}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-amber-300 mb-1">
                      How Many Are Live (Live Listeners Count)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={isLocked}
                      value={Number(draft.listenersCount ?? 0)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, listenersCount: Number(e.target.value) }))
                      }
                      className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white tabular-nums disabled:opacity-50"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Station Tagline / Headline Subtext
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={String(draft.tagline || '')}
                    onChange={(e) => setDraft((p) => ({ ...p, tagline: e.target.value }))}
                    placeholder="High Energy Global Countdown · 24/7 Live"
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Station Description
                  </label>
                  <textarea
                    rows={3}
                    disabled={isLocked}
                    value={String(draft.description || '')}
                    onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                    className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                  />
                </div>
              </div>

              {/* Group 2: Background Color, Listen Button & Station Picture */}
              <div className="space-y-4 border-t border-slate-800 pt-5">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  02. Background Color, Accent, Listen Button &amp; Picture
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Background Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        disabled={isLocked}
                        value={previewBg}
                        onChange={(e) => setDraft((p) => ({ ...p, bgColor: e.target.value }))}
                        className="h-9 w-12 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        disabled={isLocked}
                        value={previewBg}
                        onChange={(e) => setDraft((p) => ({ ...p, bgColor: e.target.value }))}
                        className="console-well w-full rounded-md px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Highlight / Accent Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        disabled={isLocked}
                        value={previewAccent}
                        onChange={(e) => setDraft((p) => ({ ...p, accentColor: e.target.value }))}
                        className="h-9 w-12 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        disabled={isLocked}
                        value={previewAccent}
                        onChange={(e) => setDraft((p) => ({ ...p, accentColor: e.target.value }))}
                        className="console-well w-full rounded-md px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Listen Button Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        disabled={isLocked}
                        value={previewBtnBg}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, listenButtonColor: e.target.value }))
                        }
                        className="h-9 w-12 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        disabled={isLocked}
                        value={previewBtnBg}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, listenButtonColor: e.target.value }))
                        }
                        className="console-well w-full rounded-md px-2.5 py-2 font-mono text-xs text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Listen Button Text
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={String(draft.listenButtonLabel || 'Listen Live')}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, listenButtonLabel: e.target.value }))
                      }
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Station Picture (URL or Upload Image)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        disabled={isLocked}
                        value={String(draft.artworkUrl || '')}
                        onChange={(e) => setDraft((p) => ({ ...p, artworkUrl: e.target.value }))}
                        placeholder="/src/assets/images/... or upload"
                        className="console-well w-full rounded-md px-2.5 py-2 text-xs text-white disabled:opacity-50"
                      />
                      <label className="tactile-btn inline-flex cursor-pointer items-center gap-1 rounded-md px-3 py-2 text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0">
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isLocked}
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
                              setDraft((p) => ({ ...p, artworkUrl: res.url }));
                              showToast('Station picture uploaded.');
                            } catch (err: unknown) {
                              showToast(err instanceof Error ? err.message : 'Upload failed.');
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Group 3: Global Options & Broadcast Controls */}
              <div className="space-y-4 border-t border-slate-800 pt-5">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  03. Global Options, Region, Status &amp; Audio Engine
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Global / Region Option
                    </label>
                    <select
                      disabled={isLocked}
                      value={String(draft.region || 'Global')}
                      onChange={(e) => setDraft((p) => ({ ...p, region: e.target.value }))}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                    >
                      <option value="Global">Global</option>
                      <option value="North America">North America</option>
                      <option value="Europe">Europe</option>
                      <option value="Asia-Pacific">Asia-Pacific</option>
                      <option value="Africa & Global">Africa &amp; Global</option>
                      <option value="Latin America">Latin America</option>
                      <option value="Caribbean & Americas">Caribbean &amp; Americas</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Broadcast Status
                    </label>
                    <select
                      disabled={isLocked}
                      value={String(draft.status || 'live')}
                      onChange={(e) => setDraft((p) => ({ ...p, status: e.target.value }))}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                    >
                      <option value="live">Live</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="disabled">Disabled</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Channel Tier
                    </label>
                    <select
                      disabled={isLocked}
                      value={String(draft.category || 'main')}
                      onChange={(e) => setDraft((p) => ({ ...p, category: e.target.value }))}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white disabled:opacity-50"
                    >
                      <option value="main">Main Channel</option>
                      <option value="specialty">Specialty Station</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Mood
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      value={String(draft.mood || '')}
                      onChange={(e) => setDraft((p) => ({ ...p, mood: e.target.value }))}
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Base BPM
                    </label>
                    <input
                      type="number"
                      min={40}
                      max={220}
                      disabled={isLocked}
                      value={Number(draft.bpmBase ?? 120)}
                      onChange={(e) => setDraft((p) => ({ ...p, bpmBase: Number(e.target.value) }))}
                      className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Programming Mode
                    </label>
                    <select
                      disabled={isLocked}
                      value={String(draft.programmingMode || 'Continuous Rotation')}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, programmingMode: e.target.value }))
                      }
                      className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                    >
                      <option>Continuous Rotation</option>
                      <option>Curated Programming</option>
                      <option>Trending Music</option>
                      <option>New Releases</option>
                      <option>Artist Spotlight</option>
                      <option>Producer Spotlight</option>
                      <option>Special Events</option>
                      <option>Scheduled Shows</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={Boolean(draft.featured)}
                      onChange={(e) => setDraft((p) => ({ ...p, featured: e.target.checked }))}
                      className="h-4 w-4 accent-amber-400"
                    />
                    Feature on Homepage
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={Boolean(draft.trending)}
                      onChange={(e) => setDraft((p) => ({ ...p, trending: e.target.checked }))}
                      className="h-4 w-4 accent-blue-500"
                    />
                    Trending Now
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={isLocked}
                      checked={Boolean(draft.submissionEligible)}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, submissionEligible: e.target.checked }))
                      }
                      className="h-4 w-4 accent-emerald-500"
                    />
                    Open for Music Submissions
                  </label>
                </div>
              </div>

              {/* Group 4: Custom Registered Fields */}
              {customFields.length > 0 && (
                <div className="space-y-4 border-t border-slate-800 pt-5">
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-400">
                    04. Custom Registered Fields (From Field Registry)
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {customFields.map((field) => (
                      <div key={field.fieldKey}>
                        <label className="block text-[11px] font-medium text-slate-300 mb-1">
                          {field.label}{' '}
                          <span className="font-mono text-[10px] text-slate-500">
                            ({field.fieldKey})
                          </span>
                        </label>
                        <input
                          type={field.fieldType === 'number' ? 'number' : field.fieldType === 'color' ? 'color' : 'text'}
                          disabled={isLocked}
                          value={customDraft[field.fieldKey] ?? field.defaultValue ?? ''}
                          onChange={(e) =>
                            setCustomDraft((prev) => ({
                              ...prev,
                              [field.fieldKey]: e.target.value,
                            }))
                          }
                          className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT: Real-Time Homepage Card Preview & Reusable Templates */}
            <div className="space-y-6 xl:col-span-5">
              <div className="console-panel rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-400">
                    Live Homepage Station Preview
                  </div>
                  <button
                    type="button"
                    onClick={() => onTuneStation(activeStation)}
                    className="text-xs font-semibold text-blue-400 hover:text-blue-300"
                  >
                    Monitor Audio
                  </button>
                </div>

                {/* Live Styled Card */}
                <div
                  className="rounded-lg border p-5 shadow-xl transition-colors"
                  style={{
                    backgroundColor: previewBg,
                    borderColor: `${previewAccent}77`,
                  }}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className="h-20 w-20 shrink-0 overflow-hidden rounded-md border"
                      style={{ borderColor: `${previewAccent}80` }}
                    >
                      <StudioArtwork
                        src={String(draft.artworkUrl || '') || null}
                        title={String(draft.name || '')}
                        subtitle={String(draft.genre || '')}
                        accentColor={previewAccent}
                        compact
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.1em]"
                        style={{ color: previewDarkText ? '#1E293B' : previewAccent }}
                      >
                        <span>{String(draft.energy || 'HIGH ENERGY')}</span>
                        <span>·</span>
                        <span>{String(draft.genre || '')}</span>
                      </div>
                      <h4
                        className={`mt-1 font-display text-3xl font-bold ${
                          previewDarkText ? 'text-slate-950' : 'text-white'
                        }`}
                      >
                        {String(draft.name || '')}
                      </h4>
                      <div
                        className={`mt-1 flex items-center gap-2 font-mono text-xs tabular-nums ${
                          previewDarkText ? 'text-slate-800' : 'text-slate-200'
                        }`}
                      >
                        <span>{Number(draft.listenersCount ?? 0).toLocaleString()} live</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3" />
                          {String(draft.region || 'Global')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {Boolean(draft.tagline) && (
                    <div
                      className={`mt-3 text-xs font-medium ${
                        previewDarkText ? 'text-slate-900' : 'text-slate-200'
                      }`}
                    >
                      {String(draft.tagline)}
                    </div>
                  )}

                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      previewDarkText ? 'text-slate-800' : 'text-slate-300'
                    }`}
                  >
                    {String(draft.description || '')}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                    <span
                      className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold"
                      style={{
                        backgroundColor: previewBtnBg,
                        color: previewBtnDark ? '#090D16' : '#FFFFFF',
                      }}
                    >
                      <Play className="h-3.5 w-3.5" />
                      {String(draft.listenButtonLabel || 'Listen Live')}
                    </span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        previewDarkText ? 'text-slate-800' : 'text-slate-300'
                      }`}
                    >
                      {Number(draft.bpmBase ?? 120)} BPM · {String(draft.status || 'live')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Reusable Templates Panel */}
              <div className="console-panel rounded-lg p-5 space-y-4">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-400">
                  Station Design Templates
                </div>
                <div className="space-y-2">
                  {templates.map((tpl) => {
                    const tplData = safeParseJson<Record<string, string>>(tpl.templateJson, {});
                    return (
                      <div
                        key={tpl.id}
                        className="console-well flex items-center justify-between gap-3 rounded-md p-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-6 w-6 rounded border shrink-0"
                            style={{
                              backgroundColor: tplData.bgColor || '#0F1523',
                              borderColor: tplData.accentColor || '#3B82F6',
                            }}
                          />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-white">{tpl.name}</div>
                            {tpl.description && (
                              <div className="truncate text-[11px] text-slate-400">
                                {tpl.description}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          className="tactile-btn rounded-sm px-2.5 py-1 text-[11px] font-semibold text-amber-300 whitespace-nowrap shrink-0"
                        >
                          Apply
                        </button>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSaveAsTemplate} className="flex gap-2 pt-2 border-t border-slate-800">
                  <input
                    type="text"
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    placeholder="Save current style as template..."
                    className="console-well flex-1 rounded-md px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={savingTemplate}
                    className="tactile-btn-primary rounded-md px-3 py-2 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Save Template
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: STATION FIELD REGISTRY */}
      {subMode === 'registry' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddRegistryField}
            className="console-panel-double rounded-lg p-5 lg:col-span-4 h-fit space-y-4"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
              <Plus className="h-4 w-4" />
              Register New Station Field
            </div>
            <p className="text-xs text-slate-400">
              Every field registered here automatically appears on all {stations.length} station template pages.
            </p>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Field Key (camelCase)</label>
              <input
                type="text"
                required
                value={regKey}
                onChange={(e) => setRegKey(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                placeholder="e.g. sponsorBannerText"
                className="console-well w-full rounded-md px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Display Label</label>
              <input
                type="text"
                required
                value={regLabel}
                onChange={(e) => setRegLabel(e.target.value)}
                placeholder="e.g. Sponsor Banner Text"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Field Type</label>
                <select
                  value={regType}
                  onChange={(e) => setRegType(e.target.value as typeof regType)}
                  className="console-well w-full rounded-md px-2.5 py-2 text-xs text-white"
                >
                  <option value="text">Text</option>
                  <option value="textarea">Long Text</option>
                  <option value="number">Number</option>
                  <option value="color">Color Picker</option>
                  <option value="select">Select</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Default Value</label>
                <input
                  type="text"
                  value={regDefault}
                  onChange={(e) => setRegDefault(e.target.value)}
                  placeholder="Optional"
                  className="console-well w-full rounded-md px-2.5 py-2 text-xs text-white"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={regHomepage}
                onChange={(e) => setRegHomepage(e.target.checked)}
                className="h-4 w-4 accent-amber-400"
              />
              Show field on Homepage Station Banner
            </label>
            <button
              type="submit"
              disabled={addingField}
              className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white"
            >
              {addingField ? 'Adding Field...' : 'Add to Station Field Registry'}
            </button>
          </form>

          <div className="console-panel overflow-x-auto rounded-lg p-5 lg:col-span-8">
            <h3 className="font-display text-2xl font-bold text-white mb-4">
              Registered Station Fields ({fieldRegistry.length})
            </h3>
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5">Field Label &amp; Key</th>
                  <th className="py-2.5">Group</th>
                  <th className="py-2.5">Type</th>
                  <th className="py-2.5 text-center">Homepage</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {fieldRegistry.map((f) => (
                  <tr key={f.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5">
                      <div className="font-semibold text-white">{f.label}</div>
                      <div className="font-mono text-[11px] text-slate-500">{f.fieldKey}</div>
                    </td>
                    <td className="py-2.5 capitalize text-slate-300">{f.sectionGroup}</td>
                    <td className="py-2.5 font-mono text-slate-400">{f.fieldType}</td>
                    <td className="py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => void handleToggleRegistryHomepage(f)}
                        className={`rounded-sm px-2.5 py-1 text-[11px] font-semibold ${
                          f.showOnHomepage
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {f.showOnHomepage ? 'Visible' : 'Hidden'}
                      </button>
                    </td>
                    <td className="py-2.5 text-right">
                      {f.isCore ? (
                        <span className="text-[11px] text-slate-500">Core Field</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleDeleteRegistryField(f.id)}
                          className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODE 3: LAUNCH NEW STATION */}
      {subMode === 'new' && (
        <form
          onSubmit={handleCreateStation}
          className="console-panel-double max-w-2xl rounded-lg p-6 space-y-4"
        >
          <h3 className="font-display text-2xl font-bold text-white">
            Launch New Broadcast Station
          </h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              required
              value={stName}
              onChange={(e) => setStName(e.target.value)}
              placeholder="Station Name (e.g. AI Hyperpop Global)"
              className="console-well rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              value={stGenre}
              onChange={(e) => setStGenre(e.target.value)}
              placeholder="Genre"
              className="console-well rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              value={stMood}
              onChange={(e) => setStMood(e.target.value)}
              placeholder="Mood"
              className="console-well rounded-md px-3 py-2 text-xs text-white"
            />
            <select
              value={stEnergy}
              onChange={(e) => setStEnergy(e.target.value as typeof stEnergy)}
              className="console-well rounded-md px-3 py-2 text-xs text-white"
            >
              <option value="High Energy">High Energy</option>
              <option value="Peak">Peak</option>
              <option value="Mid-Tempo">Mid-Tempo</option>
              <option value="Chill">Chill</option>
            </select>
            <select
              value={stCategory}
              onChange={(e) => setStCategory(e.target.value as 'main' | 'specialty')}
              className="console-well rounded-md px-3 py-2 text-xs text-white"
            >
              <option value="main">Main Channel</option>
              <option value="specialty">Specialty Station</option>
            </select>
            <input
              type="text"
              value={stRegion}
              onChange={(e) => setStRegion(e.target.value)}
              placeholder="Region (Global, Europe...)"
              className="console-well rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              min={60}
              max={190}
              value={stBpm}
              onChange={(e) => setStBpm(Number(e.target.value))}
              className="console-well rounded-md px-3 py-2 font-mono text-xs text-white"
            />
            <select
              value={stPreset}
              onChange={(e) => setStPreset(e.target.value as typeof stPreset)}
              className="console-well rounded-md px-3 py-2 text-xs text-white"
            >
              <option value="electronic">Electronic Audio</option>
              <option value="hiphop">Hip-Hop / 808</option>
              <option value="lofi">Lo-Fi / Rhodes</option>
              <option value="pop">Pop / Synth</option>
              <option value="afro">Afrobeats</option>
              <option value="rock">Rock / Alt</option>
              <option value="ambient">Ambient / Score</option>
            </select>
          </div>
          <div className="flex items-center gap-3">
            <label className="text-xs text-slate-400">Accent Color:</label>
            <input
              type="color"
              value={stAccent}
              onChange={(e) => setStAccent(e.target.value)}
              className="h-9 w-16 rounded border border-slate-700 bg-transparent p-0.5"
            />
          </div>
          <textarea
            rows={3}
            required
            value={stDescription}
            onChange={(e) => setStDescription(e.target.value)}
            placeholder="Station description..."
            className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            disabled={creatingStation}
            className="tactile-btn-primary rounded-md px-5 py-2.5 text-xs font-semibold text-white"
          >
            {creatingStation ? 'Launching...' : 'Launch Station Live'}
          </button>
        </form>
      )}
    </div>
  );
};
