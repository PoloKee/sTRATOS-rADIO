import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
  Share2,
  SkipBack,
  SkipForward,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRadio, type VisualizerStyle } from '../context/RadioContext';
import { AudioVisualizer } from './AudioVisualizer';
import { StudioArtwork } from './StudioArtwork';

interface PersistentPlayerProps {
  onSelectArtistName?: (artistName: string) => void;
  onOpenChannel?: (stationId: number) => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const VIZ_MODES: { id: VisualizerStyle; label: string }[] = [
  { id: 'bars', label: 'EQ Bars' },
  { id: 'spectrum', label: 'Spectrum' },
  { id: 'waveform', label: 'Waveform' },
  { id: 'circular', label: 'Radial' },
];

export const PersistentPlayer: React.FC<PersistentPlayerProps> = ({
  onSelectArtistName,
  onOpenChannel,
}) => {
  const {
    currentStation,
    currentTrack,
    queue,
    isPlaying,
    volume,
    muted,
    elapsedSec,
    playerMode,
    visualizerStyle,
    togglePlayPause,
    nextTrack,
    prevTrack,
    setVolume,
    toggleMute,
    setPlayerMode,
    setVisualizerStyle,
    playTrack,
    toggleFavorite,
    isFavorited,
    showToast,
  } = useRadio();

  const [drawerTab, setDrawerTab] = useState<'queue' | 'info'>('queue');

  if (!currentTrack && !currentStation) return null;

  const accent = currentStation?.accentColor || '#3B82F6';
  const duration = currentTrack?.durationSec || 210;
  const progressPct = Math.min(100, (elapsedSec / duration) * 100);
  const trackLiked = currentTrack ? isFavorited('track', currentTrack.id) : false;
  const stationLiked = currentStation ? isFavorited('station', currentStation.id) : false;

  const handleShare = () => {
    const shareText = `Listening to "${currentTrack?.title || 'Live Broadcast'}" by ${currentTrack?.artistName || 'Polo Energy AI Radio Platform'} on ${currentStation?.name || 'Polo Energy AI Radio Platform'}`;
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(shareText);
    }
    showToast('Broadcast link and track details copied to clipboard');
  };

  // Fullscreen Studio Listening Console
  if (playerMode === 'fullscreen') {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-[#05070C] text-slate-100 overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4 sm:px-10">
          <div className="flex items-center gap-4 min-w-0">
            <span className="font-display text-xl font-bold tracking-wider text-white whitespace-nowrap">
              POLO ENERGY AI RADIO
            </span>
            <span className="text-slate-600" aria-hidden="true">/</span>
            <span className="truncate text-sm text-slate-300">
              {currentStation?.name || 'Global Master Feed'}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1 rounded-md bg-[#0E131F] p-1 border border-slate-800">
              {VIZ_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVisualizerStyle(m.id)}
                  className={`rounded-sm px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    visualizerStyle === m.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPlayerMode('compact')}
              className="tactile-btn inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold text-slate-200 whitespace-nowrap"
            >
              <Minimize2 className="h-4 w-4" />
              Exit Full Screen
            </button>
          </div>
        </div>

        <div className="mx-auto grid w-full max-w-[1320px] flex-1 grid-cols-1 gap-8 px-6 py-8 lg:grid-cols-12 sm:px-10">
          {/* Left: Artwork + Live Telemetry + Controls */}
          <div className="flex flex-col justify-between gap-6 lg:col-span-7">
            <div className="console-well rounded-lg p-6">
              <div className="mb-4 flex items-center justify-between text-xs text-slate-400">
                <span className="flex items-center gap-2 font-medium text-slate-200">
                  {isPlaying && (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: accent }}
                      aria-hidden="true"
                    />
                  )}
                  {isPlaying ? 'Live Audio Stream Active' : 'Broadcast Standby'}
                </span>
                <span className="font-mono tabular-nums">
                  {currentTrack?.bpm || currentStation?.bpmBase || 120} BPM · Key{' '}
                  {currentTrack?.musicalKey || currentStation?.musicalKey || 'Cm'}
                </span>
              </div>
              <AudioVisualizer
                styleMode={visualizerStyle === 'bars' ? 'circular' : visualizerStyle}
                accentColor={accent}
                isPlaying={isPlaying}
                height={260}
              />
            </div>

            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-md border border-slate-700/70">
                <StudioArtwork
                  src={currentTrack?.artworkUrl || currentStation?.artworkUrl}
                  title={currentTrack?.title || currentStation?.name || 'Polo Energy AI Radio'}
                  accentColor={accent}
                  compact
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{currentTrack?.genre || currentStation?.genre}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentStation?.programmingMode || 'Continuous Rotation'}</span>
                </div>
                <h2 className="mt-1 truncate font-display text-3xl font-bold text-white sm:text-4xl">
                  {currentTrack?.title || currentStation?.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-300">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentTrack?.artistName && onSelectArtistName) {
                        setPlayerMode('compact');
                        onSelectArtistName(currentTrack.artistName);
                      }
                    }}
                    className="hover:text-blue-400 transition-colors"
                  >
                    {currentTrack?.artistName || 'Polo Energy Broadcast'}
                  </button>
                  {currentTrack?.producerName && (
                    <>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-400">Prod. {currentTrack.producerName}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Progress & Main Transport */}
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${progressPct}%`, backgroundColor: accent }}
                  />
                </div>
                <div className="flex justify-between font-mono text-xs text-slate-400 tabular-nums">
                  <span>{formatTime(elapsedSec)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={prevTrack}
                    aria-label="Previous track"
                    className="tactile-btn flex h-11 w-11 items-center justify-center rounded-md text-slate-200"
                  >
                    <SkipBack className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause broadcast' : 'Play broadcast'}
                    className="tactile-btn-primary flex h-12 w-12 items-center justify-center rounded-md text-white"
                  >
                    {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={nextTrack}
                    aria-label="Next track"
                    className="tactile-btn flex h-11 w-11 items-center justify-center rounded-md text-slate-200"
                  >
                    <SkipForward className="h-5 w-5" />
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => currentTrack && void toggleFavorite('track', currentTrack.id)}
                    className={`tactile-btn inline-flex h-10 items-center gap-2 rounded-md px-3 text-xs font-medium ${
                      trackLiked ? 'text-rose-400 border-rose-500/40' : 'text-slate-300'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${trackLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                    {trackLiked ? 'Saved' : 'Save Track'}
                  </button>
                  <button
                    type="button"
                    onClick={() => currentStation && void toggleFavorite('station', currentStation.id)}
                    className={`tactile-btn inline-flex h-10 items-center gap-2 rounded-md px-3 text-xs font-medium ${
                      stationLiked ? 'text-blue-400 border-blue-500/40' : 'text-slate-300'
                    }`}
                  >
                    <Radio className="h-4 w-4" />
                    {stationLiked ? 'Station Saved' : 'Save Station'}
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="tactile-btn inline-flex h-10 items-center gap-2 rounded-md px-3 text-xs font-medium text-slate-300"
                  >
                    <Share2 className="h-4 w-4" />
                    Share
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Rotation Queue & Track Rights Metadata */}
          <div className="console-panel flex flex-col rounded-lg p-5 lg:col-span-5">
            <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-display text-lg font-bold tracking-wide text-white">
                Station Rotation Queue
              </h3>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {queue.length} tracks
              </span>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto max-h-[380px] pr-1">
              {queue.map((t) => {
                const active = currentTrack?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => playTrack(t, currentStation)}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-blue-600/15 border border-blue-500/35 text-white'
                        : 'hover:bg-slate-800/60 text-slate-300 border border-transparent'
                    }`}
                  >
                    <div className="min-w-0 pr-3">
                      <div className="truncate text-sm font-semibold">{t.title}</div>
                      <div className="truncate text-xs text-slate-400">
                        {t.artistName} · {t.genre}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                      {formatTime(t.durationSec)}
                    </span>
                  </button>
                );
              })}
            </div>
            {currentTrack?.description && (
              <div className="mt-5 border-t border-slate-800 pt-4 text-xs leading-relaxed text-slate-400">
                <div className="mb-1 font-semibold text-slate-200">Broadcast Program Notes</div>
                <p>{currentTrack.description}</p>
                {currentTrack.aiToolsUsed && (
                  <p className="mt-2 text-slate-500">
                    Declared Production Stack: {currentTrack.aiToolsUsed}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-700/70 bg-[#080B13]/95 backdrop-blur-xl shadow-[0_-12px_40px_rgba(0,0,0,0.75)]">
      {/* Hairline progress track across top edge */}
      <div className="h-[2px] w-full bg-slate-800">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${progressPct}%`, backgroundColor: accent }}
        />
      </div>

      {/* Expanded Drawer Panel */}
      {playerMode === 'expanded' && (
        <div className="border-b border-slate-800 bg-[#0B0F1A]">
          <div className="mx-auto grid max-w-[1380px] grid-cols-1 gap-6 px-5 py-5 lg:grid-cols-12 sm:px-8">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-300">
                  Live Studio Spectrum · {currentStation?.name}
                </div>
                <div className="flex items-center gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800">
                  {VIZ_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setVisualizerStyle(m.id)}
                      className={`rounded-sm px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                        visualizerStyle === m.id
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="console-well rounded-md p-3">
                <AudioVisualizer
                  styleMode={visualizerStyle}
                  accentColor={accent}
                  isPlaying={isPlaying}
                  height={116}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentTrack?.artistName && onSelectArtistName) {
                        setPlayerMode('compact');
                        onSelectArtistName(currentTrack.artistName);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-slate-200 hover:text-blue-400"
                  >
                    <User className="h-3.5 w-3.5" />
                    Artist Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentStation && onOpenChannel) {
                        setPlayerMode('compact');
                        onOpenChannel(currentStation.id);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-slate-200 hover:text-blue-400"
                  >
                    <Radio className="h-3.5 w-3.5" />
                    Station Console
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1.5 text-slate-200 hover:text-blue-400"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share Broadcast
                  </button>
                </div>
                <span className="font-mono tabular-nums">
                  {formatTime(elapsedSec)} / {formatTime(duration)} · {currentTrack?.bpm || 120} BPM
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('queue')}
                    className={`rounded-sm px-3 py-1 text-xs font-medium ${
                      drawerTab === 'queue' ? 'bg-slate-800 text-white' : 'text-slate-400'
                    }`}
                  >
                    Queue ({queue.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('info')}
                    className={`rounded-sm px-3 py-1 text-xs font-medium ${
                      drawerTab === 'info' ? 'bg-slate-800 text-white' : 'text-slate-400'
                    }`}
                  >
                    Track & Rights Info
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setPlayerMode('fullscreen')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Full Screen
                </button>
              </div>

              {drawerTab === 'queue' ? (
                <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {queue.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => playTrack(t, currentStation)}
                      className={`flex w-full items-center justify-between rounded-sm px-2.5 py-1.5 text-left text-xs ${
                        currentTrack?.id === t.id
                          ? 'bg-blue-600/20 text-white'
                          : 'text-slate-300 hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="truncate pr-2 font-medium">
                        {t.title} — <span className="text-slate-400 font-normal">{t.artistName}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatTime(t.durationSec)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2 text-xs text-slate-300">
                  <p>{currentTrack?.description || currentStation?.description}</p>
                  <div className="text-slate-400">
                    Rotation Policy: {currentStation?.rotationRule}
                  </div>
                  {currentTrack?.aiToolsUsed && (
                    <div className="text-slate-400">
                      Production Declaration: {currentTrack.aiToolsUsed}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Persistent Compact Bar (Mobile <= 68px height) */}
      <div className="mx-auto flex h-[66px] max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-8">
        {/* Track & Station Identity */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-sm border border-slate-700/80">
            <StudioArtwork
              src={currentTrack?.artworkUrl || currentStation?.artworkUrl}
              title={currentTrack?.title || currentStation?.name || 'Polo Energy AI Radio'}
              accentColor={accent}
              compact
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {isPlaying && (
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: accent }}
                  aria-label="Live audio streaming"
                />
              )}
              <span className="truncate text-sm font-semibold text-white">
                {currentTrack?.title || currentStation?.name}
              </span>
            </div>
            <div className="flex items-center gap-1.5 truncate text-xs text-slate-400">
              <span className="truncate">{currentTrack?.artistName || 'Polo Energy AI Radio Platform'}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-slate-300">{currentStation?.name}</span>
            </div>
          </div>
        </div>

        {/* Center Transport Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={prevTrack}
            aria-label="Previous track"
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Pause radio' : 'Play radio'}
            className="tactile-btn-primary inline-flex h-10 w-10 items-center justify-center rounded-md text-white"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={nextTrack}
            aria-label="Next track"
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        {/* Mini Live Equalizer + Volume + Mode Toggles */}
        <div className="hidden md:flex flex-1 items-center justify-end gap-4">
          <div className="w-28 overflow-hidden rounded-sm bg-[#05070B] px-1.5 py-1 border border-slate-800/90">
            <AudioVisualizer
              styleMode="bars"
              accentColor={accent}
              isPlaying={isPlaying}
              height={26}
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="text-slate-400 hover:text-white"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Master broadcast volume"
              className="w-20 accent-blue-500 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => currentTrack && void toggleFavorite('track', currentTrack.id)}
            aria-label="Favorite current track"
            className="text-slate-400 hover:text-rose-400"
          >
            <Heart className={`h-4 w-4 ${trackLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setPlayerMode(playerMode === 'expanded' ? 'compact' : 'expanded')}
            aria-label="Toggle expanded player console"
            className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap"
          >
            <ListMusic className="h-4 w-4" />
            {playerMode === 'expanded' ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setPlayerMode('fullscreen')}
            aria-label="Open full-screen listening deck"
            className="text-slate-400 hover:text-white"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>

        {/* Mobile Expand Trigger */}
        <button
          type="button"
          onClick={() => setPlayerMode(playerMode === 'expanded' ? 'compact' : 'expanded')}
          aria-label="Expand player"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 md:hidden"
        >
          {playerMode === 'expanded' ? (
            <ChevronDown className="h-5 w-5" />
          ) : (
            <ChevronUp className="h-5 w-5" />
          )}
        </button>
      </div>
    </div>
  );
};
