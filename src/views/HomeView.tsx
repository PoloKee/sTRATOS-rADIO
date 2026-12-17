import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Globe,
  Heart,
  Pause,
  Play,
  Plus,
  Radio,
  Settings2,
  Sparkles,
  Tv,
  Upload,
} from 'lucide-react';
import { useRadio } from '../context/RadioContext';
import type { NavSection, Station, Track } from '../types/radio';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { StudioArtwork } from '../components/StudioArtwork';
import { FrontPageMusicUploader } from '../components/FrontPageMusicUploader';
import { FrontPagePromoArea } from '../components/FrontPagePromoArea';
import { DEFAULT_SITE_CMS_CONFIG, getContrastTextMode } from '../lib/siteCmsDefaults';

interface HomeViewProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
  onSelectArtist: (artistId: number) => void;
  onSelectProducer: (producerId: number) => void;
  onSelectStation: (stationId: number) => void;
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function parseCustomFields(raw?: string): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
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

  const siteConfig = data?.siteConfig || DEFAULT_SITE_CMS_CONFIG;
  const isAdmin =
    data?.user?.role === 'super_admin' ||
    data?.user?.role === 'admin' ||
    data?.user?.role === 'moderator';

  const broadcastingTracks = useMemo(
    () => (data?.tracks || []).filter((t) => t.submissionStatus === 'broadcasting'),
    [data],
  );

  const featuredStations = useMemo(
    () => (data?.stations || []).filter((s) => s.featured && s.status !== 'disabled').slice(0, 6),
    [data],
  );

  // Highlighted Flagship Station (default: AI Top 40 HIGH ENERGY in Yellow)
  const highlightStation: Station | null = useMemo(() => {
    const all = data?.stations || [];
    return (
      all.find((s) => s.slug === siteConfig.flagshipHighlightStationSlug) ||
      all.find((s) => s.slug === 'ai-top-40') ||
      featuredStations[0] ||
      all[0] ||
      null
    );
  }, [data?.stations, siteConfig.flagshipHighlightStationSlug, featuredStations]);

  const customRegistryHomepageFields = useMemo(
    () =>
      (data?.stationFieldRegistry || []).filter(
        (f) => !f.isCore && f.showOnHomepage,
      ),
    [data?.stationFieldRegistry],
  );

  const poloEnergyFeaturedArtist = useMemo(
    () => data?.artists.find((a) => a.artistOfTheWeek) || data?.artists[0] || null,
    [data],
  );

  const artistOfTheMonth = useMemo(
    () =>
      data?.artists.find((a) => a.artistOfTheMonth) ||
      data?.artists.find((a) => a.name === 'Nyx Solaris') ||
      data?.artists[1] ||
      data?.artists[0] ||
      null,
    [data],
  );

  const newlyEmergedArtists = useMemo(() => {
    const all = data?.artists || [];
    const flagged = all.filter((a) => a.isNewlyEmerged);
    if (flagged.length >= 3) return flagged.slice(0, 4);
    return [...all]
      .filter((a) => a.id !== artistOfTheMonth?.id)
      .slice(-4)
      .reverse();
  }, [data, artistOfTheMonth]);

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
    () =>
      (data?.communityPosts || [])
        .filter((p) => p.postType === 'event' || p.postType === 'takeover')
        .slice(0, 3),
    [data],
  );

  const flagshipStation =
    currentStation || highlightStation || featuredStations[0] || data?.stations[0] || null;

  return (
    <div className="space-y-16 pb-28">
      {/* 1. Cinematic Broadcast Hero Section (Fully Editable via Admin Site CMS) */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div className="absolute inset-0">
          <img
            src={siteConfig.heroImageUrl}
            alt="Polo Energy AI Radio Platform Global Mastering Broadcast Studio"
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
                  <span>{siteConfig.heroEyebrow}</span>
                </div>

                <h1 className="mt-4 font-display text-[clamp(2.6rem,5vw,4.5rem)] font-bold leading-[0.98] tracking-tight text-white">
                  {siteConfig.heroHeadline}
                </h1>

                <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300">
                  {siteConfig.heroSubheadline}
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
                  {isPlaying ? 'Pause Live Stream' : siteConfig.heroPrimaryCtaLabel}
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('watch')}
                  className="tactile-btn inline-flex items-center gap-2 rounded-md border border-blue-500/40 bg-blue-600/15 px-5 py-3 text-sm font-semibold text-blue-200 hover:bg-blue-600/25 whitespace-nowrap"
                >
                  <Tv className="h-4 w-4 text-blue-400" />
                  Watch Live TV
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('portals', 'artist')}
                  className="tactile-btn inline-flex items-center gap-2 rounded-md px-5 py-3 text-sm font-semibold text-slate-100 whitespace-nowrap"
                >
                  <Upload className="h-4 w-4 text-blue-400" />
                  {siteConfig.heroSecondaryCtaLabel}
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('channels')}
                  className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-slate-300 hover:text-white whitespace-nowrap"
                >
                  {siteConfig.heroExploreCtaLabel}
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
                      title={currentTrack?.title || flagshipStation?.name || 'Polo Energy AI Radio'}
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

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-800/90 pt-4 text-xs">
                <span className="text-slate-400 truncate pr-2">
                  {flagshipStation?.programmingMode || 'Curated Programming'}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('watch')}
                    className="font-semibold text-amber-300 hover:text-amber-200 whitespace-nowrap"
                  >
                    Watch Live
                  </button>
                  <button
                    type="button"
                    onClick={() => flagshipStation && onSelectStation(flagshipStation.id)}
                    className="font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
                  >
                    Station Console
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Full-Width 4-Column Proof Strip */}
          <div className="mt-10 grid grid-cols-2 gap-4 border-t border-slate-800/80 pt-8 md:grid-cols-4">
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                {data?.stations.length || siteConfig.heroStat1Value}
              </div>
              <div className="mt-1 text-xs text-slate-400">{siteConfig.heroStat1Label}</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                {formatCompact(totalLiveListeners || 368400)}
              </div>
              <div className="mt-1 text-xs text-slate-400">{siteConfig.heroStat2Label}</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                {broadcastingTracks.length}
              </div>
              <div className="mt-1 text-xs text-slate-400">{siteConfig.heroStat3Label}</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-white tabular-nums sm:text-3xl">
                {siteConfig.heroStat4Value}
              </div>
              <div className="mt-1 text-xs text-slate-400">{siteConfig.heroStat4Label}</div>
            </div>
          </div>
        </div>
      </section>

      {/* 1A. Highlighted Flagship Station Banner (Yellow AI Top 40 HIGH ENERGY Radio — Fully Admin Editable) */}
      {highlightStation && (() => {
        const bgHex = highlightStation.bgColor || '#2B2105';
        const accentHex = highlightStation.accentColor || '#FACC15';
        const btnHex = highlightStation.listenButtonColor || accentHex;
        const btnLabel = highlightStation.listenButtonLabel || 'Listen Live';
        const darkText = getContrastTextMode(bgHex) === 'dark';
        const btnDarkText = getContrastTextMode(btnHex) === 'dark';
        const active = currentStation?.id === highlightStation.id && isPlaying;
        const customMap = parseCustomFields(highlightStation.customFieldsJson);

        return (
          <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
            <div
              className="rounded-lg border p-6 sm:p-7 shadow-2xl transition-colors"
              style={{
                backgroundColor: bgHex,
                borderColor: `${accentHex}70`,
              }}
            >
              <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
                <div className="flex items-start gap-5 lg:col-span-8">
                  <div
                    className="h-24 w-24 shrink-0 overflow-hidden rounded-md border"
                    style={{ borderColor: `${accentHex}80` }}
                  >
                    <StudioArtwork
                      src={highlightStation.artworkUrl}
                      title={highlightStation.name}
                      subtitle={highlightStation.genre}
                      accentColor={accentHex}
                      compact
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em]"
                      style={{ color: darkText ? '#1E293B' : accentHex }}
                    >
                      <span>{highlightStation.energy}</span>
                      <span aria-hidden="true">·</span>
                      <span>{highlightStation.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Globe className="h-3.5 w-3.5" />
                        {highlightStation.region}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {highlightStation.listenersCount.toLocaleString()} live now
                      </span>
                    </div>

                    <h2
                      className={`mt-1.5 font-display text-3xl font-bold sm:text-4xl ${
                        darkText ? 'text-slate-950' : 'text-white'
                      }`}
                    >
                      {highlightStation.name}{' '}
                      <span
                        className="font-display text-2xl sm:text-3xl"
                        style={{ color: darkText ? '#713F12' : accentHex }}
                      >
                        {highlightStation.energy} Radio
                      </span>
                    </h2>

                    {highlightStation.tagline && (
                      <div
                        className={`mt-1 text-xs font-medium ${
                          darkText ? 'text-slate-800' : 'text-slate-200'
                        }`}
                      >
                        {highlightStation.tagline}
                      </div>
                    )}

                    <p
                      className={`mt-2 max-w-3xl text-sm leading-relaxed ${
                        darkText ? 'text-slate-900' : 'text-slate-200'
                      }`}
                    >
                      {highlightStation.description}
                    </p>

                    {customRegistryHomepageFields.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        {customRegistryHomepageFields.map((field) => {
                          const val = customMap[field.fieldKey] || field.defaultValue;
                          if (!val) return null;
                          return (
                            <span
                              key={field.fieldKey}
                              className={darkText ? 'text-slate-800' : 'text-slate-300'}
                            >
                              <strong className={darkText ? 'text-slate-950' : 'text-white'}>
                                {field.label}:
                              </strong>{' '}
                              {val}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 lg:col-span-4 lg:justify-end">
                  <button
                    type="button"
                    onClick={() => (active ? togglePlayPause() : tuneStation(highlightStation, true))}
                    className="inline-flex items-center gap-2 rounded-md px-5 py-3 text-xs font-bold shadow-lg transition-transform active:translate-y-px whitespace-nowrap"
                    style={{
                      backgroundColor: btnHex,
                      color: btnDarkText ? '#090D16' : '#FFFFFF',
                    }}
                  >
                    {active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {active ? 'On Air · Playing' : btnLabel}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectStation(highlightStation.id)}
                    className={`rounded-md border px-4 py-3 text-xs font-semibold whitespace-nowrap ${
                      darkText
                        ? 'border-slate-900/30 bg-slate-900/10 text-slate-950 hover:bg-slate-900/20'
                        : 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                    }`}
                  >
                    Station Deck
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onNavigate('admin', `station-template:${highlightStation.id}`)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-3 text-xs font-semibold whitespace-nowrap ${
                        darkText
                          ? 'border-slate-900/30 text-slate-900 hover:bg-slate-900/15'
                          : 'border-white/20 text-slate-200 hover:bg-white/10'
                      }`}
                      title="Edit this station template in Admin"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* 1B. Front-Page Promotional Area (Pictures, Music, Videos, Announcements) */}
      <FrontPagePromoArea onNavigate={onNavigate} />

      {/* 1C. Front-Page Dual Spotlight: Newly Emerged AI Artists (Left) & AI Artist of the Month (Right) */}
      {siteConfig.showDualSpotlight && (
        <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
            {/* Left Hand Side: Newly Emerged AI Artists */}
            <div className="console-panel rounded-lg p-6 lg:col-span-6 flex flex-col justify-between">
              <div>
                <div className="flex items-end justify-between gap-3 border-b border-slate-800/90 pb-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-400">
                      {siteConfig.newlyEmergedEyebrow}
                    </div>
                    <h2 className="mt-1 font-display text-3xl font-bold text-white">
                      {siteConfig.newlyEmergedTitle}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('directory', 'artists')}
                    className="text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
                  >
                    All Artists
                  </button>
                </div>

                <div className="mt-4 divide-y divide-slate-800/80">
                  {newlyEmergedArtists.map((artist, idx) => {
                    const artistTrack = broadcastingTracks.find((t) => t.artistId === artist.id);
                    const isTrackActive =
                      artistTrack && currentTrack?.id === artistTrack.id && isPlaying;
                    return (
                      <div
                        key={artist.id}
                        className="flex items-center justify-between gap-4 py-3.5 first:pt-1 last:pb-1"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <span className="font-mono text-xs text-slate-500 w-5 shrink-0 tabular-nums">
                            0{idx + 1}
                          </span>
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md border border-slate-700/80">
                            <StudioArtwork
                              src={artist.avatarUrl}
                              title={artist.name}
                              compact
                            />
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onSelectArtist(artist.id)}
                              className="truncate font-display text-xl font-bold text-white hover:text-blue-400 text-left block"
                            >
                              {artist.name}
                            </button>
                            <div className="truncate text-xs text-slate-400">
                              {artist.genres} · {artist.region}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="hidden sm:inline font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatCompact(artist.monthlyListeners)}/mo
                          </span>
                          {artistTrack && (
                            <button
                              type="button"
                              aria-label={`Play ${artist.name}`}
                              onClick={() =>
                                isTrackActive ? togglePlayPause() : playTrack(artistTrack)
                              }
                              className={`flex h-9 w-9 items-center justify-center rounded-md ${
                                isTrackActive
                                  ? 'bg-blue-600 text-white'
                                  : 'tactile-btn text-slate-200 hover:text-white'
                              }`}
                            >
                              {isTrackActive ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5 ml-0.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-4 text-xs">
                <span className="text-slate-400">
                  40% guaranteed broadcast rotation reserved for emerging creators
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('portals', 'artist')}
                  className="font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
                >
                  Apply Now
                </button>
              </div>
            </div>

            {/* Right Hand Side: AI Artist of the Month */}
            {artistOfTheMonth && (
              <div className="console-panel-double overflow-hidden rounded-lg lg:col-span-6 flex flex-col justify-between">
                <div className="grid grid-cols-1 sm:grid-cols-12 flex-1">
                  <div className="relative min-h-[240px] sm:col-span-5">
                    <img
                      src={artistOfTheMonth.avatarUrl || siteConfig.artistOfMonthImageUrl}
                      alt={`AI Artist of the Month — ${artistOfTheMonth.name}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#06080D]/85 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-3 right-3">
                      <div className="font-mono text-[11px] text-violet-300">
                        MONTHLY HONORS · GLOBAL ROTATION
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between p-6 sm:col-span-7">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-[0.14em] text-violet-400">
                        {siteConfig.artistOfMonthEyebrow}
                      </div>
                      <h2 className="mt-1 font-display text-4xl font-bold text-white">
                        {artistOfTheMonth.name}
                      </h2>
                      <div className="mt-1.5 text-xs text-slate-400">
                        {artistOfTheMonth.genres} · {artistOfTheMonth.region}
                      </div>
                      <p className="mt-3 text-xs leading-relaxed text-slate-300 line-clamp-4">
                        {artistOfTheMonth.bio}
                      </p>
                      <div className="console-well mt-4 grid grid-cols-2 gap-3 rounded-md p-3 text-xs">
                        <div>
                          <div className="font-mono text-lg font-semibold text-white tabular-nums">
                            {formatCompact(artistOfTheMonth.monthlyListeners)}
                          </div>
                          <div className="text-[11px] text-slate-400">Monthly Listeners</div>
                        </div>
                        <div>
                          <div className="font-mono text-lg font-semibold text-violet-300 tabular-nums">
                            {formatCompact(artistOfTheMonth.followersCount)}
                          </div>
                          <div className="text-[11px] text-slate-400">Network Followers</div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const tr = broadcastingTracks.find(
                            (t) => t.artistId === artistOfTheMonth.id,
                          );
                          if (tr) playTrack(tr);
                        }}
                        className="tactile-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Play Top Track
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectArtist(artistOfTheMonth.id)}
                        className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold text-slate-200"
                      >
                        View Artist Profile
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 1D. Front-Page Direct Music Uploader + Visual Box (Picture OR YouTube Video) */}
      {siteConfig.showFrontPageUploader && <FrontPageMusicUploader />}

      {/* 2. Flagship Global Radio Channels (Respecting Station Template Colors, Buttons & Live Counts) */}
      {siteConfig.showFlagshipChannels && (
        <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                {siteConfig.flagshipSectionTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {siteConfig.flagshipSectionSubtitle}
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
              const bgHex = station.bgColor || '#0F1523';
              const accentHex = station.accentColor || '#3B82F6';
              const btnHex = station.listenButtonColor || accentHex;
              const btnLabel = station.listenButtonLabel || 'Tune Live';
              const darkText = getContrastTextMode(bgHex) === 'dark';
              const btnDarkText = getContrastTextMode(btnHex) === 'dark';
              const isCustomBg = bgHex.toLowerCase() !== '#0f1523';

              return (
                <div
                  key={station.id}
                  className={`group flex flex-col justify-between rounded-lg p-4 transition-colors ${
                    isCustomBg ? 'border shadow-lg' : 'console-panel hover:border-slate-600/80'
                  }`}
                  style={
                    isCustomBg
                      ? {
                          backgroundColor: bgHex,
                          borderColor: `${accentHex}66`,
                        }
                      : undefined
                  }
                >
                  <div>
                    <div className="flex items-start gap-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-md">
                        <StudioArtwork
                          src={station.artworkUrl}
                          title={station.name}
                          subtitle={station.genre}
                          accentColor={accentHex}
                          compact
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className="flex flex-wrap items-center gap-1.5 text-xs font-medium"
                          style={{ color: darkText ? '#334155' : accentHex }}
                        >
                          <span>{station.energy}</span>
                          <span aria-hidden="true">·</span>
                          <span className={darkText ? 'text-slate-700' : 'text-slate-400'}>
                            {station.genre}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono tabular-nums ${
                              darkText ? 'text-slate-700' : 'text-slate-400'
                            }`}
                          >
                            {station.bpmBase} BPM
                          </span>
                        </div>
                        <h3
                          className={`mt-1 truncate font-display text-2xl font-bold ${
                            darkText ? 'text-slate-950' : 'text-white'
                          }`}
                        >
                          {station.name}
                        </h3>
                        <div
                          className={`mt-1 font-mono text-xs tabular-nums ${
                            darkText ? 'text-slate-800' : 'text-slate-300'
                          }`}
                        >
                          {station.listenersCount.toLocaleString()} live · {station.region}
                        </div>
                      </div>
                    </div>
                    <p
                      className={`mt-3 line-clamp-2 text-xs leading-relaxed ${
                        darkText ? 'text-slate-800' : 'text-slate-300'
                      }`}
                    >
                      {station.description}
                    </p>
                  </div>

                  <div
                    className={`mt-4 flex items-center justify-between border-t pt-3 ${
                      darkText ? 'border-slate-900/15' : 'border-slate-800/90'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => (active ? togglePlayPause() : tuneStation(station, true))}
                      className="inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-transform active:translate-y-px"
                      style={{
                        backgroundColor: active ? accentHex : btnHex,
                        color: (active ? getContrastTextMode(accentHex) === 'dark' : btnDarkText)
                          ? '#090D16'
                          : '#FFFFFF',
                      }}
                    >
                      {active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {active ? 'On Air' : btnLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectStation(station.id)}
                      className={`text-xs font-medium whitespace-nowrap ${
                        darkText
                          ? 'text-slate-800 hover:text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Playlist &amp; Rules
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Releases, Most Played & World Premieres */}
      {siteConfig.showRotationTable && (
        <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                {siteConfig.rotationSectionTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {siteConfig.rotationSectionSubtitle}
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
                  <th className="px-3 py-3.5">Artist &amp; Producer</th>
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
      )}

      {/* 4. Polo Energy Editorial Feature */}
      {siteConfig.showPoloEnergyFeature && poloEnergyFeaturedArtist && (
        <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="console-panel-double overflow-hidden rounded-lg">
            <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
              <div className="relative min-h-[320px] lg:col-span-5">
                <img
                  src={poloEnergyFeaturedArtist.avatarUrl || siteConfig.poloEnergyFallbackImageUrl}
                  alt={poloEnergyFeaturedArtist.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06080D]/80 via-transparent to-transparent" />
              </div>

              <div className="flex flex-col justify-between p-7 sm:p-9 lg:col-span-7">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-400">
                    {siteConfig.poloEnergyEyebrow}
                  </div>
                  <h2 className="mt-2 font-display text-4xl font-bold text-white sm:text-5xl">
                    {poloEnergyFeaturedArtist.name}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>{poloEnergyFeaturedArtist.genres}</span>
                    <span aria-hidden="true">·</span>
                    <span>{poloEnergyFeaturedArtist.region}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {poloEnergyFeaturedArtist.monthlyListeners.toLocaleString()} monthly listeners
                    </span>
                  </div>

                  <p className="mt-5 text-sm leading-relaxed text-slate-300">
                    {poloEnergyFeaturedArtist.bio}
                  </p>

                  {poloEnergyFeaturedArtist.interviewSummary && (
                    <div className="console-well mt-5 rounded-md p-4">
                      <div className="text-xs font-semibold text-slate-200">
                        Polo Energy Studio Interview Excerpt
                      </div>
                      <p className="mt-1 text-sm text-slate-300">
                        “{poloEnergyFeaturedArtist.interviewSummary}”
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const track = broadcastingTracks.find(
                        (t) => t.artistId === poloEnergyFeaturedArtist.id,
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
                    onClick={() => onSelectArtist(poloEnergyFeaturedArtist.id)}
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
      {siteConfig.showProducersEvents && (
        <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Producer Showcase */}
            <div className="lg:col-span-7 space-y-5">
              <div className="flex items-end justify-between">
                <div>
                  <h2 className="font-display text-3xl font-bold text-white">
                    {siteConfig.producersSectionTitle}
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
                    {siteConfig.eventsSectionTitle}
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
                    src={siteConfig.eventsHeaderImageUrl}
                    alt="Polo Energy AI Radio Platform Producer Modular Showcase"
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
      )}

      {/* 6. Creator Call-To-Action & Transparent AI Discovery Banner */}
      {siteConfig.showCtaBanner && (
        <section className="mx-auto max-w-[1380px] px-5 sm:px-8">
          <div className="console-panel-double rounded-lg p-7 sm:p-10">
            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <div className="text-xs font-medium text-blue-400">
                  {siteConfig.ctaBannerEyebrow}
                </div>
                <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
                  {siteConfig.ctaBannerHeadline}
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                  {siteConfig.ctaBannerBody}
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate('portals', 'artist')}
                  className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-3 text-xs font-semibold text-white whitespace-nowrap"
                >
                  <Radio className="h-4 w-4" />
                  {siteConfig.ctaBannerPrimaryLabel}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('directory', 'discover')}
                  className="tactile-btn inline-flex items-center gap-2 rounded-md px-5 py-3 text-xs font-semibold text-slate-100 whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4 text-violet-400" />
                  {siteConfig.ctaBannerSecondaryLabel}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
