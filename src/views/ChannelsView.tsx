import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarClock,
  Heart,
  MessageSquare,
  Pause,
  Play,
  Radio,
  Search,
  SlidersHorizontal,
  Star,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useGmail } from '../context/GmailContext';
import { useRadio } from '../context/RadioContext';
import type { NavSection, Station } from '../types/radio';
import { StudioArtwork } from '../components/StudioArtwork';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { DEFAULT_SITE_CMS_CONFIG, getContrastTextMode } from '../lib/siteCmsDefaults';

interface ChannelsViewProps {
  initialStationId?: number | null;
  onNavigate: (section: NavSection, subTab?: string) => void;
}

export const ChannelsView: React.FC<ChannelsViewProps> = ({
  initialStationId,
  onNavigate,
}) => {
  const { firebaseUser, signInWithGoogle } = useAuth();
  const { queueFormEmailToPoloEnergy } = useGmail();
  const {
    data,
    currentStation,
    currentTrack,
    isPlaying,
    tuneStation,
    playTrack,
    togglePlayPause,
    toggleFavorite,
    isFavorited,
    apiFetch,
    refreshData,
    showToast,
  } = useRadio();

  const [category, setCategory] = useState<'all' | 'main' | 'specialty' | 'trending'>('all');
  const [search, setSearch] = useState('');
  const [energyFilter, setEnergyFilter] = useState('All');
  const [regionFilter, setRegionFilter] = useState('All');
  const [eraFilter, setEraFilter] = useState('All');
  const [selectedStationId, setSelectedStationId] = useState<number | null>(
    initialStationId ?? null,
  );

  // Listener Review state
  const [reviewBody, setReviewBody] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [postingReview, setPostingReview] = useState(false);

  // Commercial Sync Offer state
  const [showSyncForm, setShowSyncForm] = useState(false);
  const [syncBuyerName, setSyncBuyerName] = useState('');
  const [syncBuyerEmail, setSyncBuyerEmail] = useState('');
  const [syncUsageType, setSyncUsageType] = useState<
    'Film / Cinema' | 'Video Game' | 'Commercial Ad' | 'Podcast / Broadcast'
  >('Commercial Ad');
  const [syncTerritory, setSyncTerritory] = useState('Worldwide');
  const [syncOfferUsd, setSyncOfferUsd] = useState(1500);
  const [sendingSync, setSendingSync] = useState(false);

  const stations = useMemo(() => data?.stations || [], [data]);

  const regions = useMemo(
    () => ['All', ...Array.from(new Set(stations.map((s) => s.region))).sort()],
    [stations],
  );

  const filteredStations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stations.filter((s) => {
      if (category === 'main' && s.category !== 'main') return false;
      if (category === 'specialty' && s.category !== 'specialty') return false;
      if (category === 'trending' && !s.trending) return false;
      if (energyFilter !== 'All' && s.energy !== energyFilter) return false;
      if (regionFilter !== 'All' && s.region !== regionFilter) return false;
      if (eraFilter !== 'All' && s.era !== eraFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.genre} ${s.mood} ${s.description} ${s.instrumentation} ${s.language}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [stations, category, search, energyFilter, regionFilter, eraFilter]);

  const selectedStation: Station | null = useMemo(() => {
    if (selectedStationId) {
      return stations.find((s) => s.id === selectedStationId) || null;
    }
    return currentStation || stations[0] || null;
  }, [selectedStationId, stations, currentStation]);

  const stationPlaylist = useMemo(() => {
    if (!selectedStation || !data) return [];
    const broadcasting = data.tracks.filter((t) => t.submissionStatus === 'broadcasting');
    const matched = broadcasting.filter(
      (t) =>
        t.stationId === selectedStation.id ||
        t.genre.toLowerCase().includes(selectedStation.genre.toLowerCase()) ||
        (t.desiredChannels || '').toLowerCase().includes(selectedStation.name.toLowerCase()),
    );
    return matched.length > 0 ? matched : broadcasting.slice(0, 6);
  }, [selectedStation, data]);

  const activeFeatureTrack = useMemo(() => {
    if (currentTrack && stationPlaylist.some((t) => t.id === currentTrack.id)) {
      return currentTrack;
    }
    return stationPlaylist[0] || null;
  }, [currentTrack, stationPlaylist]);

  const stationSchedules = useMemo(() => {
    if (!selectedStation || !data?.broadcastSchedules) return [];
    return data.broadcastSchedules.filter((s) => s.stationId === selectedStation.id);
  }, [selectedStation, data]);

  const activeTrackSplits = useMemo(() => {
    if (!activeFeatureTrack || !data?.royaltySplits) return [];
    return data.royaltySplits.filter((s) => s.trackId === activeFeatureTrack.id);
  }, [activeFeatureTrack, data]);

  const activeTrackComments = useMemo(() => {
    if (!activeFeatureTrack || !data?.trackComments) return [];
    return data.trackComments.filter((c) => c.trackId === activeFeatureTrack.id);
  }, [activeFeatureTrack, data]);

  const handlePostReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFeatureTrack || !reviewBody.trim()) return;
    setPostingReview(true);
    try {
      const reviewText = reviewBody.trim();
      await apiFetch(`/api/tracks/${activeFeatureTrack.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          body: reviewText,
          rating: reviewRating,
        }),
      });
      setReviewBody('');
      showToast('Listener review posted to track feed.');
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Listener Track Review',
        subject: `[Polo Energy Review] ${reviewRating}/5 Stars — "${activeFeatureTrack.title}"`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          Track: activeFeatureTrack.title,
          Artist: activeFeatureTrack.artistName,
          Rating: `${reviewRating} / 5`,
          Review: reviewText,
          Reviewer: firebaseUser?.displayName || firebaseUser?.email || 'Authenticated Listener',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to post review.');
    } finally {
      setPostingReview(false);
    }
  };

  const handleSendSyncOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFeatureTrack) return;
    setSendingSync(true);
    try {
      const buyerNameVal = syncBuyerName.trim();
      const buyerEmailVal = syncBuyerEmail.trim();
      const usageVal = syncUsageType;
      const territoryVal = syncTerritory.trim();
      const offerVal = Number(syncOfferUsd);

      await apiFetch('/api/sync-offers', {
        method: 'POST',
        body: JSON.stringify({
          trackId: activeFeatureTrack.id,
          buyerName: buyerNameVal,
          buyerEmail: buyerEmailVal,
          usageType: usageVal,
          territory: territoryVal,
          offerUsd: offerVal,
        }),
      });
      setSyncBuyerName('');
      setSyncBuyerEmail('');
      setShowSyncForm(false);
      showToast(`Sync licensing offer submitted for "${activeFeatureTrack.title}".`);
      await queueFormEmailToPoloEnergy({
        formType: 'Commercial Sync Licensing Offer',
        subject: `[Polo Energy Sync Offer] $${offerVal} — "${activeFeatureTrack.title}"`,
        senderEmail: buyerEmailVal,
        fields: {
          Track: activeFeatureTrack.title,
          Artist: activeFeatureTrack.artistName,
          'Buyer Name': buyerNameVal,
          'Buyer Email': buyerEmailVal,
          'Usage Type': usageVal,
          Territory: territoryVal,
          'Offer (USD)': `$${offerVal}`,
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not submit sync licensing offer.');
    } finally {
      setSendingSync(false);
    }
  };

  const cms = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;

  return (
    <div className="mx-auto max-w-[1380px] space-y-8 px-5 py-10 pb-28 sm:px-8">
      {/* Header & Search */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-medium text-blue-400">
            {cms.channelsPageEyebrow} · {stations.length} Active Stations
          </div>
          <h1 className="mt-1 font-display text-4xl font-bold text-white sm:text-5xl">
            {cms.channelsPageTitle}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">
            {cms.channelsPageSubtitle}
          </p>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search genre, mood, instruments..."
            className="console-well w-full rounded-md py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="console-panel flex flex-wrap items-center justify-between gap-4 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800">
          {(
            [
              { id: 'all', label: `All (${stations.length})` },
              { id: 'main', label: `Main Channels (${stations.filter((s) => s.category === 'main').length})` },
              { id: 'specialty', label: `Specialty (${stations.filter((s) => s.category === 'specialty').length})` },
              { id: 'trending', label: 'Trending Now' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCategory(t.id)}
              className={`rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                category === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters:
          </span>
          <select
            aria-label="Filter by energy level"
            value={energyFilter}
            onChange={(e) => setEnergyFilter(e.target.value)}
            className="rounded-md border border-slate-700 bg-[#070A11] px-2.5 py-1.5 text-slate-200 focus:border-blue-500 focus:outline-none"
          >
            <option value="All">All Energy</option>
            <option value="Chill">Chill</option>
            <option value="Mid-Tempo">Mid-Tempo</option>
            <option value="High Energy">High Energy</option>
            <option value="Peak">Peak</option>
          </select>

          <select
            aria-label="Filter by region"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="rounded-md border border-slate-700 bg-[#070A11] px-2.5 py-1.5 text-slate-200 focus:border-blue-500 focus:outline-none"
          >
            {regions.map((r) => (
              <option key={r} value={r}>
                {r === 'All' ? 'All Regions' : r}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by era"
            value={eraFilter}
            onChange={(e) => setEraFilter(e.target.value)}
            className="rounded-md border border-slate-700 bg-[#070A11] px-2.5 py-1.5 text-slate-200 focus:border-blue-500 focus:outline-none"
          >
            <option value="All">All Eras</option>
            <option value="2026 Current">2026 Current</option>
            <option value="Future Wave">Future Wave</option>
            <option value="Throwback">Throwback</option>
            <option value="Timeless">Timeless</option>
          </select>
        </div>
      </div>

      {/* Selected Station Live Console Panel */}
      {selectedStation && (
        <div className="console-panel-double rounded-lg p-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <div className="h-28 w-28 shrink-0 overflow-hidden rounded-md">
                  <StudioArtwork
                    src={selectedStation.artworkUrl}
                    title={selectedStation.name}
                    subtitle={selectedStation.genre}
                    accentColor={selectedStation.accentColor}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>{selectedStation.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedStation.mood}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedStation.energy}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      {selectedStation.bpmBase} BPM / {selectedStation.musicalKey}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-3xl font-bold text-white">
                    {selectedStation.name}
                  </h2>
                  <p className="mt-2 text-sm text-slate-300">{selectedStation.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>Instrumentation: {selectedStation.instrumentation}</span>
                    <span aria-hidden="true">·</span>
                    <span>Language: {selectedStation.language}</span>
                  </div>
                </div>
              </div>

              <div className="console-well rounded-md p-3">
                <AudioVisualizer
                  styleMode="bars"
                  accentColor={selectedStation.accentColor}
                  isPlaying={isPlaying && currentStation?.id === selectedStation.id}
                  height={76}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (isPlaying && currentStation?.id === selectedStation.id) {
                        togglePlayPause();
                      } else {
                        tuneStation(selectedStation, true);
                      }
                    }}
                    style={
                      selectedStation.listenButtonColor
                        ? {
                            backgroundColor: selectedStation.listenButtonColor,
                            color:
                              getContrastTextMode(selectedStation.listenButtonColor) === 'dark'
                                ? '#090D16'
                                : '#FFFFFF',
                          }
                        : undefined
                    }
                    className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold shadow-sm transition-opacity hover:opacity-90 whitespace-nowrap"
                  >
                    {isPlaying && currentStation?.id === selectedStation.id ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {isPlaying && currentStation?.id === selectedStation.id
                      ? 'Streaming Live'
                      : selectedStation.listenButtonLabel || 'Tune Into Station'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleFavorite('station', selectedStation.id)}
                    className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold text-slate-200 whitespace-nowrap"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        isFavorited('station', selectedStation.id)
                          ? 'fill-rose-500 text-rose-500'
                          : ''
                      }`}
                    />
                    {isFavorited('station', selectedStation.id) ? 'Saved Station' : 'Save Station'}
                  </button>

                  {selectedStation.submissionEligible && (
                    <button
                      type="button"
                      onClick={() => onNavigate('portals', 'artist')}
                      className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold text-blue-300 whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Submit to Channel
                    </button>
                  )}
                </div>

                <div className="font-mono text-xs text-slate-400 tabular-nums">
                  {selectedStation.listenersCount.toLocaleString()} live ·{' '}
                  {selectedStation.totalPlays.toLocaleString()} plays
                </div>
              </div>
            </div>

            {/* Station Rotation Policy & Active Playlist */}
            <div className="console-well flex flex-col justify-between rounded-md p-4 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <span className="font-display text-lg font-bold text-white">
                    Channel Rotation Playlist
                  </span>
                  <span className="text-xs text-blue-400">{selectedStation.programmingMode}</span>
                </div>
                <div className="mt-3 space-y-1.5">
                  {stationPlaylist.map((t) => {
                    const active = currentTrack?.id === t.id && isPlaying;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => playTrack(t, selectedStation)}
                        className={`flex w-full items-center justify-between rounded-sm px-2.5 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'bg-blue-600/20 text-white'
                            : 'text-slate-300 hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate font-semibold">{t.title}</div>
                          <div className="truncate text-[11px] text-slate-400">{t.artistName}</div>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                          {t.bpm} BPM
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="mt-4 border-t border-slate-800 pt-3 text-[11px] leading-relaxed text-slate-400">
                <strong className="text-slate-200">Transparent Rotation Policy:</strong>{' '}
                {selectedStation.rotationRule}
              </div>
            </div>
          </div>

          {/* Station Broadcast Schedules + Active Track Reviews & Commercial Sync Licensing */}
          <div className="grid grid-cols-1 gap-6 border-t border-slate-800/90 pt-5 lg:grid-cols-12">
            {/* Scheduled Shows & Takeovers */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-400">
                <CalendarClock className="h-4 w-4" />
                Scheduled Station Shows & Programming Blocks
              </div>
              {stationSchedules.length > 0 ? (
                <div className="space-y-2">
                  {stationSchedules.map((sch) => (
                    <div key={sch.id} className="console-well rounded-md p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{sch.title}</span>
                        <span className="font-mono text-[10px] uppercase text-violet-300">
                          {sch.blockType.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-slate-400">
                        Host: {sch.hostName} · {sch.scheduledStart.replace('T', ' ').slice(0, 16)} UTC
                      </div>
                      {sch.policySummary && (
                        <div className="text-[11px] text-slate-500">{sch.policySummary}</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="console-well rounded-md p-3.5 text-xs text-slate-400">
                  Continuous 24/7 AI automated rotation active. Administrators can publish scheduled live takeovers from the AI Programming Engine.
                </div>
              )}
            </div>

            {/* Active Track Listener Reviews, Royalty Credits & Sync Licensing */}
            {activeFeatureTrack && (
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <MessageSquare className="h-4 w-4 text-blue-400" />
                    On-Air Track Desk: <span className="text-white">{activeFeatureTrack.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSyncForm((v) => !v)}
                    className="tactile-btn inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-[11px] font-semibold text-blue-300"
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    {showSyncForm ? 'Close Sync Form' : 'License for Film / Game / Ad'}
                  </button>
                </div>

                {activeTrackSplits.length > 0 && (
                  <div className="text-[11px] text-slate-400">
                    Verified Royalty Credits:{' '}
                    {activeTrackSplits
                      .map((sp) => `${sp.collaboratorName} (${sp.role} · ${sp.splitPercent}%)`)
                      .join(' · ')}
                  </div>
                )}

                {showSyncForm && (
                  <form
                    onSubmit={handleSendSyncOffer}
                    className="console-well rounded-md p-3.5 space-y-2.5 border-blue-500/40"
                  >
                    <div className="text-xs font-semibold text-white">
                      Submit Commercial Sync Licensing Offer — "{activeFeatureTrack.title}"
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        value={syncBuyerName}
                        onChange={(e) => setSyncBuyerName(e.target.value)}
                        placeholder="Production Company / Buyer Name"
                        className="rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="email"
                        required
                        value={syncBuyerEmail}
                        onChange={(e) => setSyncBuyerEmail(e.target.value)}
                        placeholder="Business Email"
                        className="rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <select
                        value={syncUsageType}
                        onChange={(e) => setSyncUsageType(e.target.value as typeof syncUsageType)}
                        className="rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 text-xs text-slate-200"
                      >
                        <option value="Film / Cinema">Film / Cinema</option>
                        <option value="Video Game">Video Game</option>
                        <option value="Commercial Ad">Commercial Ad</option>
                        <option value="Podcast / Broadcast">Podcast / Broadcast</option>
                      </select>
                      <input
                        type="text"
                        required
                        value={syncTerritory}
                        onChange={(e) => setSyncTerritory(e.target.value)}
                        placeholder="Territory (e.g. Worldwide)"
                        className="rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 text-xs text-white"
                      />
                      <input
                        type="number"
                        min={100}
                        required
                        value={syncOfferUsd}
                        onChange={(e) => setSyncOfferUsd(Number(e.target.value))}
                        placeholder="Offer USD"
                        className="rounded-sm border border-slate-700 bg-[#06080D] px-2.5 py-1.5 font-mono text-xs text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={sendingSync}
                      className="tactile-btn-primary rounded-sm px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {sendingSync ? 'Submitting Offer...' : 'Dispatch Sync Licensing Offer'}
                    </button>
                  </form>
                )}

                <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                  {activeTrackComments.map((c) => (
                    <div
                      key={c.id}
                      className="console-well flex items-start justify-between gap-3 rounded-md px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-white">{c.authorName}</span>
                          {c.rating && (
                            <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-amber-400">
                              <Star className="h-3 w-3 fill-amber-400" />
                              {c.rating}/5
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-slate-300">{c.body}</p>
                      </div>
                    </div>
                  ))}
                  {activeTrackComments.length === 0 && (
                    <div className="text-xs text-slate-500">
                      No listener reviews yet for this master. Be the first to leave studio feedback.
                    </div>
                  )}
                </div>

                {firebaseUser ? (
                  <form onSubmit={handlePostReview} className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Track rating"
                      value={reviewRating}
                      onChange={(e) => setReviewRating(Number(e.target.value))}
                      className="console-well rounded-md px-2 py-2 text-xs text-amber-300 font-mono"
                    >
                      <option value={5}>5★</option>
                      <option value={4}>4★</option>
                      <option value={3}>3★</option>
                      <option value={2}>2★</option>
                      <option value={1}>1★</option>
                    </select>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={reviewBody}
                      onChange={(e) => setReviewBody(e.target.value)}
                      placeholder="Leave listener review or mix feedback..."
                      className="console-well flex-1 min-w-[200px] rounded-md px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={postingReview}
                      className="tactile-btn-primary rounded-md px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {postingReview ? 'Posting...' : 'Post Review'}
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Sign in with Google to rate and review broadcasting tracks
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Station Grid */}
      {filteredStations.length === 0 ? (
        <div className="console-panel rounded-lg p-10 text-center">
          <Radio className="mx-auto h-8 w-8 text-slate-500" />
          <h3 className="mt-3 font-display text-2xl font-bold text-white">
            No matching stations
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Adjust your genre, energy, or regional filters to view all 46 Polo Energy AI Radio Platform channels.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setSearch('');
              setEnergyFilter('All');
              setRegionFilter('All');
              setEraFilter('All');
            }}
            className="tactile-btn mt-4 rounded-md px-4 py-2 text-xs font-semibold text-white"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredStations.map((station) => {
            const isSelected = selectedStation?.id === station.id;
            const active = currentStation?.id === station.id && isPlaying;
            const customBg =
              station.bgColor && station.bgColor.toLowerCase() !== '#0c1018'
                ? station.bgColor
                : undefined;
            const lightBg = customBg ? getContrastTextMode(customBg) === 'dark' : false;
            const btnBg = station.listenButtonColor || (active ? '#2563EB' : undefined);
            const btnDarkText = btnBg ? getContrastTextMode(btnBg) === 'dark' : false;

            return (
              <div
                key={station.id}
                onClick={() => setSelectedStationId(station.id)}
                style={
                  customBg
                    ? { backgroundColor: customBg, borderColor: `${station.accentColor}88` }
                    : undefined
                }
                className={`console-panel flex cursor-pointer flex-col justify-between rounded-lg p-4 transition-all ${
                  isSelected ? 'border-blue-500/70' : 'hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-start gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-sm">
                      <StudioArtwork
                        src={station.artworkUrl}
                        title={station.name}
                        accentColor={station.accentColor}
                        compact
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`truncate text-[11px] ${
                          lightBg ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {station.genre} · {station.energy}
                      </div>
                      <h3
                        className={`mt-0.5 truncate font-display text-xl font-bold ${
                          lightBg ? 'text-slate-950' : 'text-white'
                        }`}
                      >
                        {station.name}
                      </h3>
                      <div
                        className={`font-mono text-[11px] tabular-nums ${
                          lightBg ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        {station.listenersCount.toLocaleString()} live
                      </div>
                    </div>
                  </div>
                  <p
                    className={`mt-2.5 line-clamp-2 text-xs ${
                      lightBg ? 'text-slate-800' : 'text-slate-400'
                    }`}
                  >
                    {station.description}
                  </p>
                </div>

                <div
                  className={`mt-3.5 flex items-center justify-between border-t pt-3 ${
                    lightBg ? 'border-slate-900/15' : 'border-slate-800/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStationId(station.id);
                      if (active) togglePlayPause();
                      else tuneStation(station, true);
                    }}
                    style={
                      btnBg
                        ? {
                            backgroundColor: btnBg,
                            color: btnDarkText ? '#090D16' : '#FFFFFF',
                          }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-semibold ${
                      !btnBg ? 'tactile-btn text-slate-200' : 'shadow-sm hover:opacity-90'
                    }`}
                  >
                    {active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {active ? 'Live' : station.listenButtonLabel || 'Listen'}
                  </button>
                  <span
                    className={`text-[11px] ${lightBg ? 'text-slate-800' : 'text-slate-500'}`}
                  >
                    {station.region}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
