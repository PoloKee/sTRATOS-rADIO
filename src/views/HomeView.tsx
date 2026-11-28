import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Heart,
  Pause,
  Play,
  Plus,
  Radio,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import type { NavSection, Track } from '../types/radio';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { StudioArtwork } from '../components/StudioArtwork';

interface HomeViewProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
  onSelectArtist: (artistId: number) => void;
  onSelectProducer: (producerId: number) => void;
  onSelectStation: (stationId: number) => void;
}

const HERO_STUDIO_IMG = '/src/assets/images/hero_broadcast_studio_1795842091073.jpg';
const ARTIST_SPOTLIGHT_IMG = '/src/assets/images/artist_spotlight_portrait_1795842094108.jpg';
const PRODUCER_CONSOLE_IMG = '/src/assets/images/producer_modular_console_1795842094778.jpg';

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onSelectArtist,
  onSelectProducer,
  onSelectStation,
}) => {
  const {
    data,
    currentStation,
    currentTrack,
    isPlaying,
    tuneStation,
    playTrack,
    togglePlayPause,
    addToQueue,
    toggleFavorite,
    isFavorited,
  } = useRadio();

  const [releaseFilter, setReleaseFilter] = useState<'new' | 'most_played' | 'premieres'>('new');

  const broadcastingTracks = useMemo(
    () => (data?.tracks || []).filter((t) => t.submissionStatus === 'broadcasting'),
    [data],
  );

  const featuredStations = useMemo(
    () => (data?.stations || []).filter((s) => s.featured).slice(0, 6),
    [data],
  );

  const artistOfWeek = useMemo(
    () => data?.artists.find((a) => a.artistOfTheWeek) || data?.artists[0] || null,
    [data],
  );

  const filteredReleases = useMemo(() => {
    if (releaseFilter === 'most_played') {
      return [...broadcastingTracks].sort((a, b) => b.playsCount - a.playsCount).slice(0, 6);
    }
    if (releaseFilter === 'premieres') {
      return broadcastingTracks.filter((t) => t.isPremiere).slice(0, 6);
    }
    return [...broadcastingTracks]
      .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
      .slice(0, 6);
  }, [broadcastingTracks, releaseFilter]);

  const totalLiveListeners = useMemo(
    () => (data?.stations || []).reduce((acc, s) => acc + s.listenersCount, 0),
    [data],
  );

  const featuredProducers = useMemo(() => (data?.producers || []).slice(0, 4), [data]);
  const upcomingEvents = useMemo(
    () => (data?.communityPosts || []).filter((p) => p.postType === 'event' || p.postType === 'takeover').slice(0, 3),
    [data],
  );

  const flagshipStation =
    currentStation || featuredStations[0] || data?.stations[0] || null;

  return (
    <div className="space-y-16 pb-28">
      {/* 1. Cinematic Broadcast Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div className="absolute inset-0">
          <img
            src={HERO_STUDIO_IMG}
            alt="STRATOS RADIO Global Mastering Broadcast Studio"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06080D] via-[#06080D]/88 to-[#06080D]/60" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#06080D] via-transparent to-[#06080D]/40" />
        </div>

        <div className="relative mx-auto max-w-[1380px] px-5 pt-12 pb-14 sm:px-8 lg:pt-16 lg:pb-16">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Hero Editorial Lead */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
                  <span>Global AI Music Broadcasting Network</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-300">46 Live Genre & Specialty Channels</span>
                </div>

                <h1 className="mt-4 font-display text-[clamp(2.6rem,5vw,4.5rem)] font-bold leading-[0.98] tracking-tight text-white">
                  Where AI Artists and Producers Broadcast to the World
                </h1>

                <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300">
                  Every independent creator deserves transparent radio rotation. Stream 46 dedicated genre stations in real time, discover verified AI artists and studio beatmakers, and submit cleared masters directly to global programming desks.
                </p>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    if (isPlaying) {
                      togglePlayPause();
                    } else if (flagshipStation) {
                      tuneStation(flagshipStation, true);
                    }
                  }}
                  className="tactile-btn-primary inline-flex items-center gap-2.5 rounded-md px-6 py-3 text-sm font-semibold text-white whitespace-nowrap"
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlaying ? 'Pause Live Stream' : 'Tune Live Broadcast'}
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('portals', 'artist')}
                  className="tactile-btn inline-flex items-center gap-2 rounded-md px-5 py-3 text-sm font-semibold text-slate-100 whitespace-nowrap"
                >
                  <Upload className="h-4 w-4 text-blue-400" />
                  Submit Your Track
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('channels')}
                  className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-slate-300 hover:text-white whitespace-nowrap"
                >
                  Explore All 46 Channels
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Right Dominant Focal Hardware Module: Live Broadcast Deck */}
            <div className="console-panel-double flex flex-col justify-between rounded-lg p-6 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-medium text-slate-200">
                    On Air · {flagshipStation?.name || 'AI Electronic Radio'}
                  </span>
                  <span className="font-mono tabular-nums text-blue-400">
                    {formatCompact(flagshipStation?.listenersCount || 15210)} listening
                  </span>
                </div>

                <div className="mt-4 flex items-center gap-4">
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-md border border-slate-700/80">
                    <StudioArtwork
                      src={currentTrack?.artworkUrl || flagshipStation?.artworkUrl}
                      title={currentTrack?.title || flagshipStation?.name || 'STRATOS'}
                      accentColor={flagshipStation?.accentColor}
                      compact
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400">
                      {currentTrack?.genre || flagshipStation?.genre} ·{' '}
                      {currentTrack?.bpm || flagshipStation?.bpmBase || 126} BPM
                    </div>
                    <h2 className="mt-1 truncate font-display text-2xl font-bold text-white">
                      {currentTrack?.title || 'Signal Horizon'}
                    </h2>
                    <div className="truncate text-sm text-slate-300">
                      {currentTrack?.artistName || 'Kairo Vance'}
                      {currentTrack?.producerName ? ` · Prod. ${currentTrack.producerName}` : ''}
                    </div>
                  </div>
                </div>

                <div className="console-well mt-5 rounded-md p-3">
                  <AudioVisualizer
                    styleMode="spectrum"
                    accentColor={flagshipStation?.accentColor || '#3B82F6'}
                    isPlaying={isPlaying}
                    height={92}
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-800/90 pt-4 text-xs">
                <span className="text-slate-400 truncate pr-3">
                  {flagshipStation?.programmingMode || 'Curated Programming'}
                </span>
                <button
                  type="button"
                  onClick={() => flagshipStation && onSelectStation(flagshipStation.id)}
                  className="font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap shrink-0"
                >
                  Open Station Console
                </button>
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column Proof Strip */}
          <div className="mt-10 grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-8 md:grid-cols-4">
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                {data?.stations.length || 46}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Active Global Genre & Specialty Stations
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                {formatCompact(totalLiveListeners || 368400)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Concurrent Global Radio Listeners
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                {broadcastingTracks.length}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Rights-Cleared Masters in Live Rotation
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                60 / 40
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Audited Established-to-Emerging Ratio
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Flagship Global Radio Channels */}
      <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Flagship Broadcast Channels
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Continuous genre-specific programming with real-time Web Audio streaming and open creator submissions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('channels')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
          >
            Browse All {data?.stations.length || 46} Channels
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredStations.map((station) => {
            const active = currentStation?.id === station.id && isPlaying;
            return (
              <div
                key={station.id}
                className="console-panel group flex flex-col justify-between rounded-lg p-4 transition-colors hover:border-slate-600/80"
              >
                <div>
                  <div className="flex items-start gap-4">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-md">
                      <StudioArtwork
                        src={station.artworkUrl}
                        title={station.name}
                        subtitle={station.genre}
                        accentColor={station.accentColor}
                        compact
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span>{station.genre}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{station.bpmBase} BPM</span>
                      </div>
                      <h3 className="mt-1 truncate font-display text-2xl font-bold text-white">
                        {station.name}
                      </h3>
                      <div className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                        {formatCompact(station.listenersCount)} listeners · {station.region}
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {station.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-800/90 pt-3">
                  <button
                    type="button"
                    onClick={() => (active ? togglePlayPause() : tuneStation(station, true))}
                    className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                      active ? 'tactile-btn-primary text-white' : 'tactile-btn text-slate-100'
                    }`}
                  >
                    {active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {active ? 'On Air' : 'Tune Live'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStation(station.id)}
                    className="text-xs font-medium text-slate-400 hover:text-white whitespace-nowrap"
                  >
                    Playlist & Rules
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Releases, Most Played & World Premieres */}
      <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Global Broadcast Rotation
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Verified releases currently spinning across STRATOS channels.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-md bg-[#0E131F] p-1 border border-slate-800">
            {(
              [
                { id: 'new', label: 'New Releases' },
                { id: 'most_played', label: 'Most Played' },
                { id: 'premieres', label: 'Premieres' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReleaseFilter(tab.id)}
                className={`rounded-sm px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  releaseFilter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="console-panel mt-6 overflow-x-auto rounded-lg">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                <th className="py-3.5 pl-5 pr-3">Track</th>
                <th className="px-3 py-3.5">Artist & Producer</th>
                <th className="px-3 py-3.5">Genre / Mood</th>
                <th className="px-3 py-3.5 text-right">Plays</th>
                <th className="px-3 py-3.5 text-right">BPM</th>
                <th className="py-3.5 pl-3 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredReleases.map((track: Track) => {
                const active = currentTrack?.id === track.id && isPlaying;
                const liked = isFavorited('track', track.id);
                return (
                  <tr
                    key={track.id}
                    className="transition-colors hover:bg-slate-800/35"
                  >
                    <td className="py-3 pl-5 pr-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => (active ? togglePlayPause() : playTrack(track))}
                          aria-label={active ? `Pause ${track.title}` : `Play ${track.title}`}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-sm ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-800/90 text-slate-200 hover:bg-blue-600 hover:text-white'
                          }`}
                        >
                          {active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                        </button>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-white">
                            {track.title}
                          </div>
                          <div className="text-xs text-slate-400">
                            {track.isPremiere ? 'World Premiere · ' : ''}
                            {track.isPromoted ? 'Sponsored Placement · ' : ''}
                            {track.releaseDate}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => track.artistId && onSelectArtist(track.artistId)}
                        className="font-medium text-slate-200 hover:text-blue-400"
                      >
                        {track.artistName}
                      </button>
                      {track.producerName && (
                        <div className="text-xs text-slate-400">Prod. {track.producerName}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-300">
                      {track.genre} · {track.mood}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-slate-200 tabular-nums">
                      {track.playsCount.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-xs text-slate-400 tabular-nums">
                      {track.bpm}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => addToQueue(track)}
                          aria-label={`Queue ${track.title}`}
                          className="rounded-sm p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleFavorite('track', track.id)}
                          aria-label={`Favorite ${track.title}`}
                          className="rounded-sm p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                        >
                          <Heart className={`h-4 w-4 ${liked ? 'fill-rose-500 text-rose-500' : ''}`} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. Artist of the Week Editorial Feature */}
      {artistOfWeek && (
        <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="console-panel-double overflow-hidden rounded-lg">
            <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
              <div className="relative min-h-[320px] lg:col-span-5">
                <img
                  src={artistOfWeek.avatarUrl || ARTIST_SPOTLIGHT_IMG}
                  alt={artistOfWeek.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06080D]/80 via-transparent to-transparent" />
              </div>

              <div className="flex flex-col justify-between p-7 sm:p-9 lg:col-span-7">
                <div>
                  <div className="text-xs font-medium text-blue-400">
                    Artist of the Week · Dedicated 7-Day Global Rotation
                  </div>
                  <h2 className="mt-2 font-display text-4xl font-bold text-white sm:text-5xl">
                    {artistOfWeek.name}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>{artistOfWeek.genres}</span>
                    <span aria-hidden="true">·</span>
                    <span>{artistOfWeek.region}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {artistOfWeek.monthlyListeners.toLocaleString()} monthly listeners
                    </span>
                  </div>

                  <p className="mt-5 text-sm leading-relaxed text-slate-300">
                    {artistOfWeek.bio}
                  </p>

                  {artistOfWeek.interviewSummary && (
                    <div className="console-well mt-5 rounded-md p-4">
                      <div className="text-xs font-semibold text-slate-200">
                        Studio Interview Excerpt
                      </div>
                      <p className="mt-1 text-sm text-slate-300">
                        “{artistOfWeek.interviewSummary}”
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const track = broadcastingTracks.find(
                        (t) => t.artistId === artistOfWeek.id,
                      );
                      if (track) playTrack(track);
                    }}
                    className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Play Featured Master
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectArtist(artistOfWeek.id)}
                    className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold text-slate-200 whitespace-nowrap"
                  >
                    Full Artist Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('charts', 'awards')}
                    className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-slate-400 hover:text-white whitespace-nowrap"
                  >
                    Vote in AI Music Awards
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 5. Producer Spotlight & Upcoming Premieres / Radio Takeovers */}
      <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Producer Showcase */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="font-display text-3xl font-bold text-white">
                  Featured Producers
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Beat architects and mastering engineers open for artist collaborations.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('directory', 'producers')}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Producer Directory
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {featuredProducers.map((prod) => (
                <div
                  key={prod.id}
                  className="console-panel flex flex-col justify-between rounded-lg p-4"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{prod.region}</span>
                      <span className="font-mono text-violet-400 tabular-nums">
                        {prod.radioPlacements} placements
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-2xl font-bold text-white">
                      {prod.name}
                    </h3>
                    <div className="mt-1 text-xs text-slate-300">{prod.specialties}</div>
                    <p className="mt-2 line-clamp-2 text-xs text-slate-400">{prod.bio}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-xs">
                    <span className="text-slate-400">
                      {prod.openForCollab ? 'Open for Collaborations' : 'Booked'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectProducer(prod.id)}
                      className="font-semibold text-blue-400 hover:text-blue-300"
                    >
                      View Portfolio
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Upcoming Events & Radio Takeovers */}
          <div className="lg:col-span-5 space-y-5">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="font-display text-3xl font-bold text-white">
                  Live Events & Takeovers
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Listening parties, beat battles, and artist-curated radio blocks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('charts', 'community')}
                className="text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Full Schedule
              </button>
            </div>

            <div className="console-panel overflow-hidden rounded-lg">
              <div className="relative h-40 w-full overflow-hidden border-b border-slate-800">
                <img
                  src={PRODUCER_CONSOLE_IMG}
                  alt="STRATOS Producer Modular Showcase"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover opacity-80"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F18] via-transparent to-transparent" />
              </div>
              <div className="divide-y divide-slate-800/80">
                {upcomingEvents.map((ev) => (
                  <div key={ev.id} className="p-4">
                    <div className="flex items-center gap-2 text-xs text-blue-400">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{ev.scheduledDate || 'Upcoming'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-400">{ev.genre}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-white">{ev.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-400">{ev.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Creator Call-To-Action & Transparent AI Discovery Banner */}
      <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
        <div className="console-panel-double rounded-lg p-7 sm:p-10">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div className="text-xs font-medium text-blue-400">
                Open Global Creator Network · Zero Label Gatekeepers
              </div>
              <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
                Ready to Put Your Music into Global Rotation?
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                Register your artist or producer profile, declare transparent ownership and AI tool licensing, and submit your masters directly to any of our 46 broadcast stations.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
              <button
                type="button"
                onClick={() => onNavigate('portals', 'artist')}
                className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-3 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Radio className="h-4 w-4" />
                Open Artist Portal
              </button>
              <button
                type="button"
                onClick={() => onNavigate('directory', 'discover')}
                className="tactile-btn inline-flex items-center gap-2 rounded-md px-5 py-3 text-xs font-semibold text-slate-100 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4 text-violet-400" />
                AI Music Discovery
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
