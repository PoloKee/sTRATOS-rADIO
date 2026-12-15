import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { radioAudioEngine } from '../audio/RadioAudioEngine';
import type { BootstrapData, Station, Track } from '../types/radio';
import { useAuth } from './AuthContext';

export type PlayerMode = 'compact' | 'expanded' | 'fullscreen';
export type VisualizerStyle = 'bars' | 'spectrum' | 'waveform' | 'circular';

interface RadioContextValue {
  data: BootstrapData | null;
  loading: boolean;
  error: string | null;
  refreshData: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;

  // Live Player State
  currentStation: Station | null;
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  elapsedSec: number;
  playerMode: PlayerMode;
  visualizerStyle: VisualizerStyle;

  // Player Actions
  tuneStation: (station: Station, autoPlay?: boolean) => void;
  playTrack: (track: Track, stationOverride?: Station | null) => void;
  togglePlayPause: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  setPlayerMode: (m: PlayerMode) => void;
  setVisualizerStyle: (s: VisualizerStyle) => void;
  addToQueue: (track: Track) => void;
  toggleFavorite: (itemType: 'track' | 'station' | 'artist', itemId: number) => Promise<void>;
  isFavorited: (itemType: 'track' | 'station' | 'artist', itemId: number) => boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const RadioContext = createContext<RadioContextValue | null>(null);

export const RadioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authReady, firebaseUser, getAuthHeaders } = useAuth();
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentStation, setCurrentStation] = useState<Station | null>(null);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolumeState] = useState(0.72);
  const [muted, setMutedState] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [playerMode, setPlayerMode] = useState<PlayerMode>('compact');
  const [visualizerStyle, setVisualizerStyle] = useState<VisualizerStyle>('bars');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3600);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown,>(url: string, options: RequestInit = {}): Promise<T> => {
      const authHeaders = await getAuthHeaders();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...authHeaders,
        ...((options.headers as Record<string, string>) || {}),
      };
      const res = await fetch(url, { ...options, headers });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || `Request failed (${res.status})`);
      }
      return body as T;
    },
    [getAuthHeaders],
  );

  const refreshData = useCallback(async () => {
    try {
      setError(null);
      const payload = await apiFetch<BootstrapData>('/api/bootstrap');
      setData(payload);

      setCurrentStation((prev) => {
        if (prev) return payload.stations.find((s) => s.id === prev.id) || prev;
        return payload.stations.find((s) => s.slug === 'ai-electronic-radio') || payload.stations[0] || null;
      });
      setCurrentTrack((prev) => {
        if (prev) return payload.tracks.find((t) => t.id === prev.id) || prev;
        const broadcastTracks = payload.tracks.filter((t) => t.submissionStatus === 'broadcasting');
        return broadcastTracks[0] || null;
      });
      setQueue((prev) => {
        if (prev.length > 0) return prev;
        return payload.tracks.filter((t) => t.submissionStatus === 'broadcasting').slice(0, 8);
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach Polo Energy AI Radio Platform server.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (!authReady) return;
    void refreshData();
  }, [authReady, firebaseUser?.uid, refreshData]);

  const recordPlayTelemetry = useCallback(
    (trackId?: number, stationId?: number) => {
      void apiFetch('/api/plays', {
        method: 'POST',
        body: JSON.stringify({ trackId, stationId }),
      }).catch(() => {});
    },
    [apiFetch],
  );

  const startEngineFor = useCallback((track: Track, station: Station | null) => {
    radioAudioEngine.start({
      id: track.id,
      title: track.title,
      bpm: track.bpm || station?.bpmBase || 120,
      musicalKey: track.musicalKey || station?.musicalKey || 'Cm',
      synthPreset: station?.synthPreset || 'electronic',
      audioUrl: track.audioUrl,
      durationSec: track.durationSec || 210,
    });
    setIsPlaying(true);
    setElapsedSec(0);
  }, []);

  const buildStationQueue = useCallback(
    (station: Station): Track[] => {
      if (!data) return [];
      const broadcasting = data.tracks.filter((t) => t.submissionStatus === 'broadcasting');
      const exact = broadcasting.filter(
        (t) =>
          t.stationId === station.id ||
          t.genre.toLowerCase().includes(station.genre.toLowerCase()) ||
          (t.desiredChannels || '').toLowerCase().includes(station.name.toLowerCase()),
      );
      const rest = broadcasting.filter((t) => !exact.some((e) => e.id === t.id));
      return [...exact, ...rest].slice(0, 10);
    },
    [data],
  );

  const tuneStation = useCallback(
    (station: Station, autoPlay = true) => {
      setCurrentStation(station);
      const nextQueue = buildStationQueue(station);
      setQueue(nextQueue);
      const leadTrack =
        nextQueue[0] || {
          id: station.id * 1000,
          title: `${station.name} Live Stream`,
          artistId: null,
          artistName: 'Polo Energy Broadcast Rotation',
          featuredArtists: null,
          producerId: null,
          producerName: null,
          stationId: station.id,
          desiredChannels: station.name,
          genre: station.genre,
          subgenre: null,
          mood: station.mood,
          language: station.language,
          releaseDate: '2026-11-27',
          durationSec: 220,
          bpm: station.bpmBase,
          musicalKey: station.musicalKey,
          explicit: false,
          audioUrl: null,
          artworkUrl: station.artworkUrl,
          description: station.description,
          lyrics: null,
          isInstrumental: false,
          isPremiere: false,
          isEditorPick: false,
          isPromoted: false,
          submissionStatus: 'broadcasting',
          reviewNotes: null,
          rightsOwnership: true,
          rightsDistribution: true,
          rightsSampleCleared: true,
          rightsAiLicensed: true,
          aiToolsUsed: null,
          playsCount: station.totalPlays,
          favoritesCount: station.listenersCount,
          submittedByUid: null,
        };
      setCurrentTrack(leadTrack);
      if (autoPlay) {
        startEngineFor(leadTrack, station);
        recordPlayTelemetry(leadTrack.id < 10000 ? leadTrack.id : undefined, station.id);
        showToast(`Tuned to ${station.name} (${station.genre})`);
      }
    },
    [buildStationQueue, startEngineFor, recordPlayTelemetry, showToast],
  );

  const playTrack = useCallback(
    (track: Track, stationOverride?: Station | null) => {
      const targetStation =
        stationOverride ??
        data?.stations.find((s) => s.id === track.stationId) ??
        currentStation;
      if (targetStation) setCurrentStation(targetStation);
      setCurrentTrack(track);
      setQueue((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [track, ...prev].slice(0, 12);
      });
      startEngineFor(track, targetStation || null);
      recordPlayTelemetry(track.id, targetStation?.id);
    },
    [data, currentStation, startEngineFor, recordPlayTelemetry],
  );

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      radioAudioEngine.stop();
      setIsPlaying(false);
    } else if (currentTrack) {
      startEngineFor(currentTrack, currentStation);
    } else if (currentStation) {
      tuneStation(currentStation, true);
    }
  }, [isPlaying, currentTrack, currentStation, startEngineFor, tuneStation]);

  const nextTrack = useCallback(() => {
    if (!queue.length) return;
    const idx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
    const next = queue[(idx + 1) % queue.length];
    if (next) playTrack(next, currentStation);
  }, [queue, currentTrack, playTrack, currentStation]);

  const prevTrack = useCallback(() => {
    if (!queue.length) return;
    const idx = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : 0;
    const prev = queue[(idx - 1 + queue.length) % queue.length];
    if (prev) playTrack(prev, currentStation);
  }, [queue, currentTrack, playTrack, currentStation]);

  // Real playback elapsed timer & automatic track rotation advance
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => {
        const dur = currentTrack.durationSec || 210;
        if (prev + 1 >= dur) {
          window.setTimeout(() => nextTrack(), 0);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, currentTrack, nextTrack]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    radioAudioEngine.setVolume(v);
    if (v > 0 && muted) {
      setMutedState(false);
      radioAudioEngine.setMuted(false);
    }
  }, [muted]);

  const toggleMute = useCallback(() => {
    setMutedState((prev) => {
      const next = !prev;
      radioAudioEngine.setMuted(next);
      return next;
    });
  }, []);

  const addToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.some((t) => t.id === track.id)) return prev;
        return [...prev, track];
      });
      showToast(`Added "${track.title}" to broadcast queue`);
    },
    [showToast],
  );

  const isFavorited = useCallback(
    (itemType: 'track' | 'station' | 'artist', itemId: number) => {
      return Boolean(
        data?.favorites.some(
          (f) => f.itemType === itemType && f.itemId === itemId,
        ),
      );
    },
    [data],
  );

  const toggleFavorite = useCallback(
    async (itemType: 'track' | 'station' | 'artist', itemId: number) => {
      if (!firebaseUser) {
        showToast('Sign in to save favorites, follow artists, and build playlists.');
        return;
      }
      try {
        const res = await apiFetch<{ favorited: boolean }>('/api/favorites/toggle', {
          method: 'POST',
          body: JSON.stringify({ itemType, itemId }),
        });
        showToast(res.favorited ? `Saved to your library` : `Removed from your library`);
        await refreshData();
      } catch (err: unknown) {
        showToast(err instanceof Error ? err.message : 'Unable to update favorite.');
      }
    },
    [firebaseUser, apiFetch, refreshData, showToast],
  );

  const value = useMemo<RadioContextValue>(
    () => ({
      data,
      loading,
      error,
      refreshData,
      apiFetch,
      currentStation,
      currentTrack,
      queue,
      isPlaying,
      volume,
      muted,
      elapsedSec,
      playerMode,
      visualizerStyle,
      tuneStation,
      playTrack,
      togglePlayPause,
      nextTrack,
      prevTrack,
      setVolume,
      toggleMute,
      setPlayerMode,
      setVisualizerStyle,
      addToQueue,
      toggleFavorite,
      isFavorited,
      toastMessage,
      showToast,
    }),
    [
      data,
      loading,
      error,
      refreshData,
      apiFetch,
      currentStation,
      currentTrack,
      queue,
      isPlaying,
      volume,
      muted,
      elapsedSec,
      playerMode,
      visualizerStyle,
      tuneStation,
      playTrack,
      togglePlayPause,
      nextTrack,
      prevTrack,
      setVolume,
      toggleMute,
      addToQueue,
      toggleFavorite,
      isFavorited,
      toastMessage,
      showToast,
    ],
  );

  return <RadioContext.Provider value={value}>{children}</RadioContext.Provider>;
};

export function useRadio() {
  const ctx = useContext(RadioContext);
  if (!ctx) throw new Error('useRadio must be used inside RadioProvider');
  return ctx;
}
