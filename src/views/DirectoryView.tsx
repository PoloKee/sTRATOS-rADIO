import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Film,
  Heart,
  Mail,
  Play,
  Radio,
  Search,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import { useAuth } from '../context/AuthContext';
import { useGmail } from '../context/GmailContext';
import type { Artist, Producer, Station, Track } from '../types/radio';
import { StudioArtwork } from '../components/StudioArtwork';
import { DEFAULT_SITE_CMS_CONFIG } from '../lib/siteCmsDefaults';

interface DirectoryViewProps {
  initialTab?: string;
  initialArtistId?: number | null;
  initialGenre?: string | null;
  initialProducerId?: number | null;
  onSelectStation: (stationId: number) => void;
}

interface AiDiscoveryResult {
  playlistTitle: string;
  curatorNote: string;
  stationIds: number[];
  trackIds: number[];
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  initialTab = 'artists',
  initialArtistId = null,
  initialGenre = null,
  initialProducerId = null,
  onSelectStation,
}) => {
  const {
    data,
    apiFetch,
    playTrack,
    tuneStation,
    toggleFavorite,
    isFavorited,
    showToast,
    refreshData,
  } = useRadio();
  const { firebaseUser, signInWithGoogle } = useAuth();
  const { queueFormEmailToPoloEnergy } = useGmail();
  const cms = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;

  const [tab, setTab] = useState<'artists' | 'producers' | 'discover' | 'videos'>(
    initialTab === 'producers' || initialTab === 'discover' || initialTab === 'videos'
      ? initialTab
      : 'artists',
  );
  const [search, setSearch] = useState('');
  const [genreFilter, setGenreFilter] = useState<string>(initialGenre || 'All');
  const [selectedArtistId, setSelectedArtistId] = useState<number | null>(initialArtistId);
  const [selectedProducerId, setSelectedProducerId] = useState<number | null>(initialProducerId);

  // Collab request form state
  const [collabProject, setCollabProject] = useState('');
  const [collabMessage, setCollabMessage] = useState('');
  const [collabBudget, setCollabBudget] = useState('50/50 Master Split');
  const [collabSubmitting, setCollabSubmitting] = useState(false);

  // AI Discovery state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiDiscoveryResult | null>(null);

  const artists = useMemo(() => data?.artists || [], [data]);
  const producers = useMemo(() => data?.producers || [], [data]);
  const tracks = useMemo(
    () => (data?.tracks || []).filter((t) => t.submissionStatus === 'broadcasting'),
    [data],
  );
  const videos = useMemo(
    () => (data?.communityPosts || []).filter((p) => p.postType === 'video'),
    [data],
  );

  const artistGenres = useMemo(() => {
    const set = new Set<string>();
    for (const a of artists) {
      (a.genres || '')
        .split(/[,/|]+/)
        .map((g) => g.trim())
        .filter(Boolean)
        .forEach((g) => set.add(g));
    }
    return ['All', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [artists]);

  const filteredArtists = useMemo(() => {
    const q = search.trim().toLowerCase();
    return artists.filter((a) => {
      if (genreFilter !== 'All') {
        const tokens = (a.genres || '')
          .split(/[,/|]+/)
          .map((g) => g.trim().toLowerCase());
        if (!tokens.includes(genreFilter.toLowerCase())) return false;
      }
      if (!q) return true;
      return `${a.name} ${a.genres} ${a.region} ${a.bio}`.toLowerCase().includes(q);
    });
  }, [artists, search, genreFilter]);

  const filteredProducers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return producers;
    return producers.filter((p) =>
      `${p.name} ${p.specialties} ${p.dawTools} ${p.region} ${p.bio}`.toLowerCase().includes(q),
    );
  }, [producers, search]);

  const activeArtist: Artist | null = useMemo(
    () => artists.find((a) => a.id === selectedArtistId) || filteredArtists[0] || null,
    [artists, selectedArtistId, filteredArtists],
  );

  const activeProducer: Producer | null = useMemo(
    () => producers.find((p) => p.id === selectedProducerId) || filteredProducers[0] || null,
    [producers, selectedProducerId, filteredProducers],
  );

  const handleSendCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProducer) return;
    if (!firebaseUser) {
      showToast('Sign in to send producer collaboration requests.');
      await signInWithGoogle();
      return;
    }
    setCollabSubmitting(true);
    try {
      const projTitle = collabProject;
      const projMsg = collabMessage;
      const projBudget = collabBudget;
      await apiFetch('/api/collab-requests', {
        method: 'POST',
        body: JSON.stringify({
          producerId: activeProducer.id,
          projectTitle: projTitle,
          message: projMsg,
          budgetTier: projBudget,
        }),
      });
      setCollabProject('');
      setCollabMessage('');
      showToast(`Collaboration request sent to ${activeProducer.name}`);
      await refreshData();
      await queueFormEmailToPoloEnergy({
        formType: 'Producer Collaboration Inquiry',
        subject: `[Polo Energy Collab] "${projTitle}" for Producer ${activeProducer.name}`,
        senderEmail: firebaseUser?.email || null,
        fields: {
          Producer: activeProducer.name,
          'Project Title': projTitle,
          'Budget / Split Tier': projBudget,
          Message: projMsg,
          'Sender Email': firebaseUser?.email || 'Authenticated Creator',
        },
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setCollabSubmitting(false);
    }
  };

  const handleAiDiscover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await apiFetch<{ recommendation: AiDiscoveryResult }>('/api/ai/discover', {
        method: 'POST',
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      setAiResult(res.recommendation);
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'AI discovery service is temporarily unavailable.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  const aiRecommendedStations: Station[] = useMemo(() => {
    if (!aiResult || !data) return [];
    return aiResult.stationIds
      .map((id) => data.stations.find((s) => s.id === id))
      .filter((s): s is Station => Boolean(s));
  }, [aiResult, data]);

  const aiRecommendedTracks: Track[] = useMemo(() => {
    if (!aiResult) return [];
    return aiResult.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
  }, [aiResult, tracks]);

  return (
    <div className="mx-auto max-w-[1380px] space-y-8 px-5 py-10 pb-28 sm:px-8">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-medium text-blue-400">
            {cms.directoryPageEyebrow}
          </div>
          <h1 className="mt-1 font-display text-4xl font-bold text-white sm:text-5xl">
            {tab === 'artists' && cms.directoryPageTitle}
            {tab === 'producers' && 'Studio Producer Directory'}
            {tab === 'discover' && 'AI Music Discovery Engine'}
            {tab === 'videos' && 'Music Video Network'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-md bg-[#0E131F] p-1 border border-slate-800">
            {(
              [
                { id: 'artists', label: `Artists (${artists.length})` },
                { id: 'producers', label: `Producers (${producers.length})` },
                { id: 'discover', label: 'AI Discovery' },
                { id: 'videos', label: 'Video Network' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'artists' && (
            <select
              aria-label="Filter artists by genre"
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="console-well rounded-md px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              {artistGenres.map((g) => (
                <option key={g} value={g}>
                  {g === 'All' ? 'All Genres' : g}
                </option>
              ))}
            </select>
          )}

          {(tab === 'artists' || tab === 'producers') && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${tab}...`}
                className="console-well w-full rounded-md py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: ARTIST DIRECTORY */}
      {tab === 'artists' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {filteredArtists.map((artist) => {
              const selected = activeArtist?.id === artist.id;
              return (
                <div
                  key={artist.id}
                  onClick={() => setSelectedArtistId(artist.id)}
                  className={`console-panel cursor-pointer rounded-lg p-4 transition-colors ${
                    selected ? 'border-blue-500/70' : 'hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md">
                      <StudioArtwork
                        src={artist.avatarUrl}
                        title={artist.name}
                        accentColor={artist.artistOfTheWeek ? '#3B82F6' : '#8B5CF6'}
                        compact
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate font-display text-2xl font-bold text-white">
                          {artist.name}
                        </h3>
                        {artist.verified && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-400" aria-label="Verified artist" />
                        )}
                      </div>
                      <div className="truncate text-xs text-slate-400">{artist.genres}</div>
                      <div className="mt-1 font-mono text-xs text-slate-300 tabular-nums">
                        {artist.monthlyListeners.toLocaleString()} monthly · {artist.region}
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-xs text-slate-400">{artist.bio}</p>
                </div>
              );
            })}
          </div>

          {/* Active Artist Full Profile Panel */}
          {activeArtist && (
            <div className="console-panel-double rounded-lg p-6 lg:col-span-5 h-fit sticky top-20">
              <div className="flex items-start gap-4">
                <div className="h-24 w-24 shrink-0 overflow-hidden rounded-md">
                  <StudioArtwork
                    src={activeArtist.avatarUrl}
                    title={activeArtist.name}
                    subtitle={activeArtist.region}
                    accentColor="#3B82F6"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-blue-400">
                    {activeArtist.artistOfTheWeek
                      ? 'Polo Energy Spotlight · Verified'
                      : activeArtist.verified
                        ? 'Verified Polo Energy Artist'
                        : 'Emerging Independent Artist'}
                  </div>
                  <h2 className="mt-1 font-display text-3xl font-bold text-white">
                    {activeArtist.name}
                  </h2>
                  <div className="mt-1 text-xs text-slate-400">
                    {activeArtist.genres} · {activeArtist.region}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 border-y border-slate-800 py-4">
                <div>
                  <div className="font-mono text-lg font-semibold text-white tabular-nums">
                    {activeArtist.monthlyListeners.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-400">Monthly Listeners</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-semibold text-white tabular-nums">
                    {activeArtist.followersCount.toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-400">Network Followers</div>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-slate-300">{activeArtist.bio}</p>

              {activeArtist.upcomingRelease && (
                <div className="console-well mt-4 rounded-md p-3 text-xs">
                  <span className="font-semibold text-slate-200">Upcoming Release: </span>
                  <span className="text-slate-300">{activeArtist.upcomingRelease}</span>
                </div>
              )}

              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void toggleFavorite('artist', activeArtist.id)}
                  className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold ${
                    isFavorited('artist', activeArtist.id)
                      ? 'tactile-btn-primary text-white'
                      : 'tactile-btn text-slate-100'
                  }`}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {isFavorited('artist', activeArtist.id) ? 'Following Artist' : 'Follow Artist'}
                </button>
              </div>

              {/* Artist Discography */}
              <div className="mt-6 border-t border-slate-800 pt-4">
                <h3 className="font-display text-lg font-bold text-white">
                  Broadcasting Discography
                </h3>
                <div className="mt-3 space-y-2">
                  {tracks
                    .filter((t) => t.artistId === activeArtist.id)
                    .map((track) => (
                      <div
                        key={track.id}
                        className="flex items-center justify-between rounded-md bg-[#080B12] px-3 py-2.5 border border-slate-800/80"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="truncate text-xs font-semibold text-white">
                            {track.title}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {track.genre} · {track.playsCount.toLocaleString()} plays
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => playTrack(track)}
                          className="tactile-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-white"
                          aria-label={`Play ${track.title}`}
                        >
                          <Play className="h-3.5 w-3.5 ml-0.5" />
                        </button>
                      </div>
                    ))}
                  {tracks.filter((t) => t.artistId === activeArtist.id).length === 0 && (
                    <p className="text-xs text-slate-500">
                      New masters scheduled for upcoming rotation.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PRODUCER DIRECTORY */}
      {tab === 'producers' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
            {filteredProducers.map((producer) => {
              const selected = activeProducer?.id === producer.id;
              return (
                <div
                  key={producer.id}
                  onClick={() => setSelectedProducerId(producer.id)}
                  className={`console-panel cursor-pointer rounded-lg p-4 transition-colors ${
                    selected ? 'border-violet-500/70' : 'hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 text-xs text-slate-400">
                    <span>{producer.region}</span>
                    <span className="font-mono text-violet-400 tabular-nums">
                      {producer.radioPlacements} radio placements
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <h3 className="font-display text-2xl font-bold text-white">{producer.name}</h3>
                    {producer.verified && <CheckCircle2 className="h-4 w-4 text-violet-400" />}
                  </div>
                  <div className="mt-1 text-xs text-slate-300">{producer.specialties}</div>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-400">{producer.bio}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5 text-[11px] text-slate-400">
                    <span className="font-mono tabular-nums">{producer.beatsCount} catalog beats</span>
                    <span className={producer.openForCollab ? 'text-emerald-400' : 'text-slate-500'}>
                      {producer.openForCollab ? 'Accepting Inquiries' : 'Waitlist Only'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {activeProducer && (
            <div className="console-panel-double rounded-lg p-6 lg:col-span-5 h-fit sticky top-20 space-y-5">
              <div>
                <div className="text-xs text-violet-400">
                  Verified Producer Portfolio · {activeProducer.region}
                </div>
                <h2 className="mt-1 font-display text-3xl font-bold text-white">
                  {activeProducer.name}
                </h2>
                <p className="mt-2 text-sm text-slate-300">{activeProducer.bio}</p>
              </div>

              <div className="console-well rounded-md p-3.5 text-xs space-y-1.5">
                <div>
                  <span className="text-slate-400">Specialties: </span>
                  <span className="text-slate-100">{activeProducer.specialties}</span>
                </div>
                <div>
                  <span className="text-slate-400">Studio Stack: </span>
                  <span className="text-slate-100">{activeProducer.dawTools}</span>
                </div>
              </div>

              {/* Featured Productions */}
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Featured Radio Productions
                </h3>
                <div className="mt-2 space-y-2">
                  {tracks
                    .filter((t) => t.producerId === activeProducer.id)
                    .map((track) => (
                      <div
                        key={track.id}
                        className="flex items-center justify-between rounded-md bg-[#080B12] px-3 py-2 border border-slate-800"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate text-xs font-semibold text-white">
                            {track.title}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {track.artistName} · {track.bpm} BPM
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => playTrack(track)}
                          className="tactile-btn inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-white"
                          aria-label={`Play ${track.title}`}
                        >
                          <Play className="h-3.5 w-3.5 ml-0.5" />
                        </button>
                      </div>
                    ))}
                </div>
              </div>

              {/* Direct Collaboration Request Form */}
              <form onSubmit={handleSendCollab} className="border-t border-slate-800 pt-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Mail className="h-4 w-4 text-blue-400" />
                  Request Collaboration
                </div>
                <input
                  type="text"
                  required
                  value={collabProject}
                  onChange={(e) => setCollabProject(e.target.value)}
                  placeholder="Project title (e.g., 124 BPM House Single)"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <select
                  value={collabBudget}
                  onChange={(e) => setCollabBudget(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200 focus:border-blue-500 focus:outline-none"
                >
                  <option>50/50 Master Split</option>
                  <option>Custom Beat Lease ($250–$500)</option>
                  <option>Exclusive Production Buyout</option>
                  <option>Mixing & Broadcast Mastering</option>
                </select>
                <textarea
                  rows={3}
                  required
                  value={collabMessage}
                  onChange={(e) => setCollabMessage(e.target.value)}
                  placeholder="Describe your genre, vocal direction, target Polo Energy stations, and release timeline..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={collabSubmitting}
                  className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {collabSubmitting ? 'Sending Inquiry...' : 'Send Collaboration Request'}
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: AI MUSIC DISCOVERY ENGINE */}
      {tab === 'discover' && (
        <div className="space-y-8">
          {/* Interactive Ollama (qwen3.5) AI Discovery Console */}
          <div className="console-panel-double rounded-lg p-6">
            <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
              <Sparkles className="h-4 w-4" />
              Polo Energy AI Discovery Curator
            </div>
            <h2 className="mt-1 font-display text-3xl font-bold text-white">
              Describe Your Mood, Setting, or Sonic Texture
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Our server-side AI matches your prompt against live stations, BPM profiles, and verified catalog tracks.
            </p>

            <form onSubmit={handleAiDiscover} className="mt-5 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. Late night cyberpunk coding with dusty analog Rhodes and deep sub-bass..."
                className="console-well flex-1 rounded-md px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="tactile-btn-primary inline-flex items-center justify-center gap-2 rounded-md px-6 py-3 text-xs font-semibold text-white whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                {aiLoading ? 'Curating Feed...' : 'Curate My Stream'}
              </button>
            </form>

            {aiError && (
              <div className="mt-4 rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                {aiError}
              </div>
            )}

            {aiResult && (
              <div className="mt-6 space-y-5 border-t border-slate-800 pt-5">
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">
                    {aiResult.playlistTitle}
                  </h3>
                  <p className="mt-1 text-sm text-slate-300">{aiResult.curatorNote}</p>
                </div>

                {aiRecommendedStations.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {aiRecommendedStations.map((st) => (
                      <div
                        key={st.id}
                        className="console-well flex items-center justify-between rounded-md p-3"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate text-sm font-semibold text-white">{st.name}</div>
                          <div className="text-xs text-slate-400">
                            {st.genre} · {st.mood}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => tuneStation(st, true)}
                          className="tactile-btn-primary rounded-sm px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                        >
                          Tune
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {aiRecommendedTracks.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {aiRecommendedTracks.map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => playTrack(tr)}
                        className="console-panel flex items-center justify-between rounded-md px-3.5 py-2.5 text-left hover:border-blue-500/60"
                      >
                        <div className="min-w-0 pr-3">
                          <div className="truncate text-sm font-semibold text-white">{tr.title}</div>
                          <div className="text-xs text-slate-400">
                            {tr.artistName} · {tr.genre} · {tr.bpm} BPM
                          </div>
                        </div>
                        <Play className="h-4 w-4 shrink-0 text-blue-400" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Curated Playlists & Editor Picks */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="console-panel rounded-lg p-6">
              <h3 className="font-display text-2xl font-bold text-white">
                AI-Curated Collections
              </h3>
              <div className="mt-4 space-y-3">
                {(data?.playlists || [])
                  .filter((p) => p.isCurated)
                  .map((pl) => {
                    let ids: number[] = [];
                    try {
                      ids = JSON.parse(pl.trackIds);
                    } catch {
                      ids = [];
                    }
                    const firstTrack = tracks.find((t) => ids.includes(t.id)) || tracks[0];
                    return (
                      <div
                        key={pl.id}
                        className="console-well flex items-center justify-between gap-4 rounded-md p-4"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white">{pl.name}</div>
                          <div className="mt-0.5 text-xs text-slate-400">{pl.description}</div>
                          <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                            {ids.length} curated masters
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => firstTrack && playTrack(firstTrack)}
                          className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-white shrink-0"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Play Set
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="console-panel rounded-lg p-6">
              <h3 className="font-display text-2xl font-bold text-white">
                Editor’s Picks & Hidden Gems
              </h3>
              <div className="mt-4 space-y-2.5">
                {tracks
                  .filter((t) => t.isEditorPick || t.playsCount < 300000)
                  .slice(0, 6)
                  .map((tr) => (
                    <div
                      key={tr.id}
                      className="flex items-center justify-between rounded-md bg-[#080B12] px-3.5 py-2.5 border border-slate-800"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="truncate text-sm font-semibold text-white">{tr.title}</div>
                        <div className="text-xs text-slate-400">
                          {tr.artistName} · {tr.genre} ·{' '}
                          {tr.isEditorPick ? 'Editor Selection' : 'Hidden Gem'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => playTrack(tr)}
                          className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-sm text-white"
                          aria-label={`Play ${tr.title}`}
                        >
                          <Play className="h-3.5 w-3.5 ml-0.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleFavorite('track', tr.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-400"
                          aria-label={`Favorite ${tr.title}`}
                        >
                          <Heart
                            className={`h-4 w-4 ${
                              isFavorited('track', tr.id) ? 'fill-rose-500 text-rose-500' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MUSIC VIDEO NETWORK */}
      {tab === 'videos' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {videos.map((vid) => (
              <div key={vid.id} className="console-panel overflow-hidden rounded-lg flex flex-col">
                <div className="relative aspect-video w-full bg-[#07090F]">
                  <StudioArtwork
                    src={vid.mediaUrl}
                    title={vid.title}
                    subtitle={vid.genre || '4K Visual'}
                    accentColor="#3B82F6"
                    className="h-full w-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#06080D]/80 via-transparent to-transparent" />
                  <button
                    type="button"
                    onClick={() => {
                      const matchTrack =
                        tracks.find((t) =>
                          vid.title.toLowerCase().includes(t.title.toLowerCase()),
                        ) || tracks[0];
                      if (matchTrack) playTrack(matchTrack);
                      showToast(`Streaming audio soundtrack for "${vid.title}"`);
                    }}
                    className="tactile-btn-primary absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Film className="h-3.5 w-3.5" />
                    Stream Visual Audio
                  </button>
                </div>
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="text-xs text-blue-400">
                      {vid.genre} · {vid.scheduledDate || '4K Broadcast'}
                    </div>
                    <h3 className="mt-1 font-display text-2xl font-bold text-white">
                      {vid.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{vid.body}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
                    <span>{vid.authorName}</span>
                    <span className="font-mono tabular-nums">{vid.likesCount} likes</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="console-panel flex flex-wrap items-center justify-between gap-4 rounded-lg p-5">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                Sync Visualizers with Live Radio
              </h3>
              <p className="text-xs text-slate-400">
                Open Full-Screen Mode on the bottom broadcast console for real-time audio-reactive studio visuals.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const st = data?.stations[0];
                if (st) onSelectStation(st.id);
              }}
              className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white"
            >
              <Radio className="h-4 w-4 text-blue-400" />
              Open Live Channel Deck
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
