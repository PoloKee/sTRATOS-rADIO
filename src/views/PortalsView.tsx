import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Disc3,
  Heart,
  History,
  ListMusic,
  LogOut,
  Mic2,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRadio } from '../context/RadioContext';
import { AdminControlCenter } from '../components/AdminControlCenter';

interface PortalsViewProps {
  initialTab?: string;
}

interface TrackAnalysisResponse {
  recommendedStationIds: number[];
  primaryGenreNormalized: string;
  energyLevel: string;
  rotationTier: string;
  potentialDuplicate: boolean;
  rightsReviewNote: string;
  transparentRationale: string;
}

export const PortalsView: React.FC<PortalsViewProps> = ({ initialTab = 'listener' }) => {
  const { firebaseUser, authLoading, signInWithGoogle, logout } = useAuth();
  const { data, apiFetch, refreshData, playTrack, tuneStation, showToast } = useRadio();

  const [portalTab, setPortalTab] = useState<'listener' | 'artist' | 'producer' | 'admin'>(
    initialTab === 'artist' || initialTab === 'producer' || initialTab === 'admin'
      ? initialTab
      : 'listener',
  );

  // Listener custom playlist state
  const [playlistName, setPlaylistName] = useState('');
  const [playlistDesc, setPlaylistDesc] = useState('');
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);

  // Artist profile registration state
  const [artName, setArtName] = useState('');
  const [artGenres, setArtGenres] = useState('Electronic, Synth-Pop');
  const [artRegion, setArtRegion] = useState('Global');
  const [artBio, setArtBio] = useState('');
  const [artUpcoming, setArtUpcoming] = useState('');
  const [artHandle, setArtHandle] = useState('');
  const [savingArtist, setSavingArtist] = useState(false);

  // Structured Music Submission Form State
  const [subTitle, setSubTitle] = useState('');
  const [subArtist, setSubArtist] = useState('');
  const [subFeatured, setSubFeatured] = useState('');
  const [subProducer, setSubProducer] = useState('');
  const [subGenre, setSubGenre] = useState('Electronic');
  const [subSubgenre, setSubSubgenre] = useState('');
  const [subMood, setSubMood] = useState('Kinetic');
  const [subLanguage, setSubLanguage] = useState('English');
  const [subReleaseDate, setSubReleaseDate] = useState('2026-12-01');
  const [subDuration, setSubDuration] = useState(210);
  const [subBpm, setSubBpm] = useState(124);
  const [subKey, setSubKey] = useState('Cm');
  const [subExplicit, setSubExplicit] = useState(false);
  const [subPremiere, setSubPremiere] = useState(false);
  const [subInstrumental, setSubInstrumental] = useState(false);
  const [subChannels, setSubChannels] = useState('AI Electronic Radio, New Artist Radio');
  const [subStationId, setSubStationId] = useState<string>('');
  const [subDesc, setSubDesc] = useState('');
  const [subLyrics, setSubLyrics] = useState('');
  const [subAiTools, setSubAiTools] = useState('Original Studio Mastering + Licensed Neural Synth');
  const [subAudioData, setSubAudioData] = useState<string | null>(null);
  const [subAudioFileName, setSubAudioFileName] = useState<string>('');
  const [subArtData, setSubArtData] = useState<string | null>(null);
  const [rightsOwnership, setRightsOwnership] = useState(false);
  const [rightsDistribution, setRightsDistribution] = useState(false);
  const [rightsSampleCleared, setRightsSampleCleared] = useState(false);
  const [rightsAiLicensed, setRightsAiLicensed] = useState(false);
  const [submittingTrack, setSubmittingTrack] = useState(false);

  // Gemini AI Pre-Submission Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<TrackAnalysisResponse | null>(null);
  const [aiAnalysisError, setAiAnalysisError] = useState<string | null>(null);

  // Producer portfolio state
  const [prodName, setProdName] = useState('');
  const [prodSpecialties, setProdSpecialties] = useState('Trap 808s, Spatial Mastering');
  const [prodDaw, setProdDaw] = useState('Ableton Live · Modular Rack');
  const [prodRegion, setProdRegion] = useState('Global');
  const [prodBio, setProdBio] = useState('');
  const [prodOpen, setProdOpen] = useState(true);
  const [savingProducer, setSavingProducer] = useState(false);

  const isAdmin =
    data?.user?.role === 'admin' || data?.user?.role === 'moderator';

  const mySubmissions = useMemo(() => {
    if (!data?.user) return [];
    return data.tracks.filter((t) => t.submittedByUid === data.user?.uid);
  }, [data]);

  const savedTracks = useMemo(() => {
    if (!data) return [];
    const ids = new Set(
      data.favorites.filter((f) => f.itemType === 'track').map((f) => f.itemId),
    );
    return data.tracks.filter((t) => ids.has(t.id));
  }, [data]);

  const savedStations = useMemo(() => {
    if (!data) return [];
    const ids = new Set(
      data.favorites.filter((f) => f.itemType === 'station').map((f) => f.itemId),
    );
    return data.stations.filter((s) => ids.has(s.id));
  }, [data]);

  const myPlaylists = useMemo(() => {
    if (!data?.user) return [];
    return data.playlists.filter((p) => p.userUid === data.user?.uid);
  }, [data]);

  const handleFileToDataUrl = (
    file: File | undefined,
    maxBytes: number,
    onLoad: (dataUrl: string, name: string) => void,
  ) => {
    if (!file) return;
    if (file.size > maxBytes) {
      showToast(`File exceeds ${(maxBytes / (1024 * 1024)).toFixed(0)}MB upload limit.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoad(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeTrack = async () => {
    if (!subTitle.trim()) {
      showToast('Enter at least a track title and genre before running AI Programming Analysis.');
      return;
    }
    setAnalyzing(true);
    setAiAnalysisError(null);
    try {
      const res = await apiFetch<{ analysis: TrackAnalysisResponse }>('/api/ai/analyze-track', {
        method: 'POST',
        body: JSON.stringify({
          title: subTitle,
          artistName: subArtist || data?.user?.displayName || 'Independent Artist',
          genre: subGenre,
          subgenre: subSubgenre,
          mood: subMood,
          bpm: Number(subBpm),
          description: subDesc,
          lyrics: subLyrics,
          aiToolsUsed: subAiTools,
        }),
      });
      setAiAnalysis(res.analysis);
      if (res.analysis.recommendedStationIds.length > 0 && data) {
        const names = res.analysis.recommendedStationIds
          .map((id) => data.stations.find((s) => s.id === id)?.name)
          .filter(Boolean)
          .join(', ');
        if (names) setSubChannels(names);
        setSubStationId(String(res.analysis.recommendedStationIds[0]));
      }
    } catch (err: unknown) {
      setAiAnalysisError(
        err instanceof Error ? err.message : 'Unable to analyze track metadata.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmitTrack = async (status: 'draft' | 'submitted') => {
    if (!rightsOwnership || !rightsDistribution || !rightsSampleCleared || !rightsAiLicensed) {
      showToast('Please confirm all four mandatory rights and AI licensing declarations.');
      return;
    }
    setSubmittingTrack(true);
    try {
      await apiFetch('/api/tracks', {
        method: 'POST',
        body: JSON.stringify({
          title: subTitle,
          artistName: subArtist || data?.user?.displayName || 'Independent Artist',
          featuredArtists: subFeatured || undefined,
          producerName: subProducer || undefined,
          stationId: subStationId ? Number(subStationId) : null,
          desiredChannels: subChannels,
          genre: subGenre,
          subgenre: subSubgenre || undefined,
          mood: subMood,
          language: subLanguage,
          releaseDate: subReleaseDate,
          durationSec: Number(subDuration),
          bpm: Number(subBpm),
          musicalKey: subKey,
          explicit: subExplicit,
          isPremiere: subPremiere,
          isInstrumental: subInstrumental,
          audioUrl: subAudioData,
          artworkUrl: subArtData,
          description: subDesc,
          lyrics: subLyrics || undefined,
          aiToolsUsed: subAiTools,
          rightsOwnership: true,
          rightsDistribution: true,
          rightsSampleCleared: true,
          rightsAiLicensed: true,
          submissionStatus: status,
        }),
      });
      setSubTitle('');
      setSubDesc('');
      setSubLyrics('');
      setSubAudioData(null);
      setSubAudioFileName('');
      setSubArtData(null);
      setAiAnalysis(null);
      showToast(
        status === 'draft'
          ? 'Track saved as draft in your Artist Portal.'
          : 'Track submitted to STRATOS Broadcast Programming for review.',
      );
      await refreshData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmittingTrack(false);
    }
  };

  const handleCreateArtist = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingArtist(true);
    try {
      await apiFetch('/api/artists', {
        method: 'POST',
        body: JSON.stringify({
          name: artName,
          genres: artGenres,
          region: artRegion,
          bio: artBio,
          upcomingRelease: artUpcoming || undefined,
          socialHandle: artHandle || undefined,
        }),
      });
      setArtName('');
      setArtBio('');
      setArtUpcoming('');
      showToast('Artist profile published to the Global Artist Directory.');
      await refreshData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to publish artist profile.');
    } finally {
      setSavingArtist(false);
    }
  };

  const handleCreateProducer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProducer(true);
    try {
      await apiFetch('/api/producers', {
        method: 'POST',
        body: JSON.stringify({
          name: prodName,
          specialties: prodSpecialties,
          dawTools: prodDaw,
          region: prodRegion,
          bio: prodBio,
          openForCollab: prodOpen,
        }),
      });
      setProdName('');
      setProdBio('');
      showToast('Producer portfolio published to the Producer Directory.');
      await refreshData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to publish producer portfolio.');
    } finally {
      setSavingProducer(false);
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingPlaylist(true);
    try {
      await apiFetch('/api/playlists', {
        method: 'POST',
        body: JSON.stringify({
          name: playlistName,
          description: playlistDesc,
          trackIds: savedTracks.slice(0, 8).map((t) => t.id),
        }),
      });
      setPlaylistName('');
      setPlaylistDesc('');
      showToast('Custom playlist created in your Listener Studio.');
      await refreshData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not create playlist.');
    } finally {
      setCreatingPlaylist(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      await refreshData();
    } catch {
      // ignore
    }
  };

  // Sign-In Gate when not authenticated
  if (!firebaseUser) {
    return (
      <div className="mx-auto max-w-[920px] px-5 py-16 pb-28 sm:px-8">
        <div className="console-panel-double rounded-lg p-8 sm:p-12 text-center space-y-5">
          <div className="text-xs font-medium text-blue-400">
            STRATOS Studio Access · Listener, Artist, Producer & Admin Portals
          </div>
          <h1 className="font-display text-4xl font-bold text-white sm:text-5xl">
            Sign In to Your Global Broadcast Account
          </h1>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-300">
            Sign in with Google to save stations and custom playlists, register verified Artist or Producer profiles, upload masters with rights documentation, track radio airplay, and access the Administrator Control Center.
          </p>
          <div className="pt-2">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle()}
              className="tactile-btn-primary inline-flex items-center justify-center rounded-md px-7 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {authLoading ? 'Authenticating...' : 'Continue with Google Sign-In'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1380px] space-y-8 px-5 py-10 pb-28 sm:px-8">
      {/* Portal Workspace Header */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="text-xs font-medium text-blue-400">
            Authenticated Member · {data?.user?.email || firebaseUser.email} · Role:{' '}
            <span className="capitalize">{data?.user?.role || 'listener'}</span>
          </div>
          <h1 className="mt-1 font-display text-4xl font-bold text-white sm:text-5xl">
            {portalTab === 'listener' && 'Listener Studio & Library'}
            {portalTab === 'artist' && 'Artist Broadcast Portal'}
            {portalTab === 'producer' && 'Producer Studio Portal'}
            {portalTab === 'admin' && 'Administrator Control Center'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#0E131F] p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => setPortalTab('listener')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                portalTab === 'listener' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ListMusic className="h-3.5 w-3.5" />
              Listener Studio
            </button>
            <button
              type="button"
              onClick={() => setPortalTab('artist')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                portalTab === 'artist' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Mic2 className="h-3.5 w-3.5" />
              Artist Portal
            </button>
            <button
              type="button"
              onClick={() => setPortalTab('producer')}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                portalTab === 'producer' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sliders className="h-3.5 w-3.5" />
              Producer Portal
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setPortalTab('admin')}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  portalTab === 'admin' ? 'bg-violet-600 text-white' : 'text-violet-300 hover:text-white'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Admin Command
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium text-slate-300 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* PORTAL 1: LISTENER STUDIO */}
      {portalTab === 'listener' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Saved Stations */}
            <div className="console-panel rounded-lg p-5">
              <h2 className="font-display text-2xl font-bold text-white">
                Favorite Radio Stations ({savedStations.length})
              </h2>
              {savedStations.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Save any of the 46 channels in the Radio Directory for instant one-click tuning.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {savedStations.map((st) => (
                    <div
                      key={st.id}
                      className="console-well flex items-center justify-between rounded-md p-3"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-sm font-semibold text-white">{st.name}</div>
                        <div className="text-xs text-slate-400">{st.genre}</div>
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
            </div>

            {/* Saved Tracks */}
            <div className="console-panel rounded-lg p-5">
              <div className="flex items-center gap-2">
                <Heart className="h-4 w-4 text-rose-400" />
                <h2 className="font-display text-2xl font-bold text-white">
                  Saved Masters ({savedTracks.length})
                </h2>
              </div>
              {savedTracks.length === 0 ? (
                <p className="mt-2 text-xs text-slate-400">
                  Click the heart button on any playing track to add it to your personal vault.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {savedTracks.map((tr) => (
                    <div
                      key={tr.id}
                      className="console-well flex items-center justify-between rounded-md px-3.5 py-2.5"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-sm font-semibold text-white">{tr.title}</div>
                        <div className="text-xs text-slate-400">
                          {tr.artistName} · {tr.genre}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => playTrack(tr)}
                        className="tactile-btn inline-flex h-8 w-8 items-center justify-center rounded-sm text-white shrink-0"
                        aria-label={`Play ${tr.title}`}
                      >
                        <Play className="h-3.5 w-3.5 ml-0.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Listening History */}
            <div className="console-panel rounded-lg p-5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-blue-400" />
                <h2 className="font-display text-2xl font-bold text-white">
                  Recent Listening History
                </h2>
              </div>
              <div className="mt-3 space-y-1.5">
                {(data?.listeningHistory || []).slice(0, 8).map((h) => {
                  const tr = data?.tracks.find((t) => t.id === h.trackId);
                  const st = data?.stations.find((s) => s.id === h.stationId);
                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between border-b border-slate-800/70 py-2 text-xs"
                    >
                      <span className="text-slate-200">
                        {tr ? `${tr.title} — ${tr.artistName}` : st?.name || 'Broadcast Stream'}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {new Date(h.playedAt).toLocaleTimeString()}
                      </span>
                    </div>
                  );
                })}
                {(data?.listeningHistory || []).length === 0 && (
                  <p className="text-xs text-slate-500">
                    Start streaming any station or track to populate your listening history.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right: Notifications & Custom Playlist Builder */}
          <div className="space-y-6 lg:col-span-5">
            <div className="console-panel rounded-lg p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-blue-400" />
                  <h2 className="font-display text-2xl font-bold text-white">Notifications</h2>
                </div>
                {(data?.notifications || []).some((n) => !n.read) && (
                  <button
                    type="button"
                    onClick={() => void handleMarkNotificationsRead()}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {(data?.notifications || []).map((n) => (
                  <div
                    key={n.id}
                    className={`console-well rounded-md p-3 text-xs ${
                      n.read ? 'opacity-70' : 'border-blue-500/40'
                    }`}
                  >
                    <div className="font-semibold text-white">{n.title}</div>
                    <p className="mt-0.5 text-slate-400">{n.body}</p>
                  </div>
                ))}
                {(data?.notifications || []).length === 0 && (
                  <p className="text-xs text-slate-500">
                    Submission approvals, collaboration updates, and premiere alerts appear here.
                  </p>
                )}
              </div>
            </div>

            <form
              onSubmit={handleCreatePlaylist}
              className="console-panel-double rounded-lg p-5 space-y-3.5"
            >
              <h2 className="font-display text-2xl font-bold text-white">
                Create Custom Playlist
              </h2>
              <input
                type="text"
                required
                value={playlistName}
                onChange={(e) => setPlaylistName(e.target.value)}
                placeholder="Playlist title (e.g. Late Night Studio Cuts)"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={2}
                value={playlistDesc}
                onChange={(e) => setPlaylistDesc(e.target.value)}
                placeholder="Short description..."
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={creatingPlaylist}
                className="tactile-btn-primary w-full rounded-md py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {creatingPlaylist ? 'Saving...' : 'Save Custom Playlist'}
              </button>

              {myPlaylists.length > 0 && (
                <div className="border-t border-slate-800 pt-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-200">Your Playlists</div>
                  {myPlaylists.map((pl) => (
                    <div key={pl.id} className="text-xs text-slate-300">
                      • {pl.name}
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* PORTAL 2: ARTIST PORTAL */}
      {portalTab === 'artist' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Structured Music Submission Workflow */}
          <div className="console-panel-double rounded-lg p-6 lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
                  <Upload className="h-4 w-4" />
                  Structured Radio Submission & Rights Clearance
                </div>
                <h2 className="mt-1 font-display text-3xl font-bold text-white">
                  Submit Track for Global Broadcast
                </h2>
              </div>

              <button
                type="button"
                disabled={analyzing}
                onClick={() => void handleAnalyzeTrack()}
                className="tactile-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold text-blue-300 whitespace-nowrap disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {analyzing ? 'Analyzing...' : 'AI Channel Matcher'}
              </button>
            </div>

            {aiAnalysisError && (
              <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                {aiAnalysisError}
              </div>
            )}

            {aiAnalysis && (
              <div className="console-well rounded-md p-4 space-y-2 text-xs border-blue-500/40">
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-blue-300">
                  <span>AI Programming Pre-Check · Tier: {aiAnalysis.rotationTier}</span>
                  <span>Energy: {aiAnalysis.energyLevel}</span>
                </div>
                <p className="text-slate-200">{aiAnalysis.transparentRationale}</p>
                <p className="text-slate-400">Compliance Note: {aiAnalysis.rightsReviewNote}</p>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Track Title *</label>
                <input
                  type="text"
                  required
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                  placeholder="e.g. Electric Horizon"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Primary Artist Name *</label>
                <input
                  type="text"
                  required
                  value={subArtist}
                  onChange={(e) => setSubArtist(e.target.value)}
                  placeholder={data?.user?.displayName || 'Your artist name'}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Featured Artists</label>
                <input
                  type="text"
                  value={subFeatured}
                  onChange={(e) => setSubFeatured(e.target.value)}
                  placeholder="Optional collaborators"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Producer Credit</label>
                <input
                  type="text"
                  value={subProducer}
                  onChange={(e) => setSubProducer(e.target.value)}
                  placeholder="e.g. KODA 808"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Primary Genre *</label>
                <input
                  type="text"
                  required
                  value={subGenre}
                  onChange={(e) => setSubGenre(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Subgenre & Mood</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={subSubgenre}
                    onChange={(e) => setSubSubgenre(e.target.value)}
                    placeholder="Subgenre"
                    className="console-well w-full rounded-md px-2.5 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={subMood}
                    onChange={(e) => setSubMood(e.target.value)}
                    placeholder="Mood"
                    className="console-well w-full rounded-md px-2.5 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Language & Release Date</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={subLanguage}
                    onChange={(e) => setSubLanguage(e.target.value)}
                    className="console-well w-full rounded-md px-2.5 py-2 text-xs text-white"
                  />
                  <input
                    type="date"
                    value={subReleaseDate}
                    onChange={(e) => setSubReleaseDate(e.target.value)}
                    className="console-well w-full rounded-md px-2.5 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">BPM / Key / Duration (sec)</label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={subBpm}
                    onChange={(e) => setSubBpm(Number(e.target.value))}
                    className="console-well w-full rounded-md px-2 py-2 text-xs text-white font-mono"
                    aria-label="BPM"
                  />
                  <input
                    type="text"
                    value={subKey}
                    onChange={(e) => setSubKey(e.target.value)}
                    className="console-well w-full rounded-md px-2 py-2 text-xs text-white font-mono"
                    aria-label="Musical Key"
                  />
                  <input
                    type="number"
                    value={subDuration}
                    onChange={(e) => setSubDuration(Number(e.target.value))}
                    className="console-well w-full rounded-md px-2 py-2 text-xs text-white font-mono"
                    aria-label="Duration seconds"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Target Primary Station</label>
                <select
                  value={subStationId}
                  onChange={(e) => setSubStationId(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-slate-200"
                >
                  <option value="">Auto-Match by Genre</option>
                  {(data?.stations || []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.genre})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Desired Radio Channels *</label>
                <input
                  type="text"
                  required
                  value={subChannels}
                  onChange={(e) => setSubChannels(e.target.value)}
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            {/* Real File Uploads (Audio Master & Cover Artwork) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="console-well rounded-md p-3 space-y-1.5">
                <label className="block text-xs font-medium text-slate-200">
                  Audio Master (.mp3 / .wav — optional, max 8MB)
                </label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) =>
                    handleFileToDataUrl(e.target.files?.[0], 8 * 1024 * 1024, (url, name) => {
                      setSubAudioData(url);
                      setSubAudioFileName(name);
                    })
                  }
                  className="block w-full text-[11px] text-slate-400 file:mr-2 file:rounded-sm file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-xs file:text-white"
                />
                {subAudioFileName && (
                  <div className="text-[11px] text-emerald-400 truncate">Loaded: {subAudioFileName}</div>
                )}
              </div>

              <div className="console-well rounded-md p-3 space-y-1.5">
                <label className="block text-xs font-medium text-slate-200">
                  Cover Artwork (.jpg / .png — optional, max 2MB)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    handleFileToDataUrl(e.target.files?.[0], 2 * 1024 * 1024, (url) => {
                      setSubArtData(url);
                    })
                  }
                  className="block w-full text-[11px] text-slate-400 file:mr-2 file:rounded-sm file:border-0 file:bg-slate-800 file:px-2.5 file:py-1 file:text-xs file:text-white"
                />
                {subArtData && (
                  <div className="text-[11px] text-emerald-400">Artwork image attached</div>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-300">
                AI Tools & Production Stack Declaration
              </label>
              <input
                type="text"
                value={subAiTools}
                onChange={(e) => setSubAiTools(e.target.value)}
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Song Description</label>
                <textarea
                  rows={3}
                  value={subDesc}
                  onChange={(e) => setSubDesc(e.target.value)}
                  placeholder="Story behind the track, mastering notes, and radio appeal..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-300">Lyrics (Optional)</label>
                <textarea
                  rows={3}
                  value={subLyrics}
                  onChange={(e) => setSubLyrics(e.target.value)}
                  placeholder="Paste lyrics for programming review..."
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subExplicit}
                  onChange={(e) => setSubExplicit(e.target.checked)}
                  className="accent-blue-500"
                />
                Explicit Lyrics
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subInstrumental}
                  onChange={(e) => setSubInstrumental(e.target.checked)}
                  className="accent-blue-500"
                />
                Instrumental / Beat
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={subPremiere}
                  onChange={(e) => setSubPremiere(e.target.checked)}
                  className="accent-blue-500"
                />
                Request Scheduled World Premiere
              </label>
            </div>

            {/* Mandatory Rights & Content Protection Declarations */}
            <div className="console-well rounded-md p-4 space-y-2.5">
              <div className="text-xs font-semibold text-white">
                Mandatory Music Rights & Licensing Declarations
              </div>
              {[
                {
                  checked: rightsOwnership,
                  set: setRightsOwnership,
                  text: 'I declare full master & composition ownership or verified authorization to submit this track.',
                },
                {
                  checked: rightsDistribution,
                  set: setRightsDistribution,
                  text: 'I grant STRATOS RADIO non-exclusive global digital broadcast & promotional streaming authorization.',
                },
                {
                  checked: rightsSampleCleared,
                  set: setRightsSampleCleared,
                  text: 'All third-party samples, stems, and vocal/likeness permissions are legally cleared.',
                },
                {
                  checked: rightsAiLicensed,
                  set: setRightsAiLicensed,
                  text: 'All AI music/vocal synthesis tools used carry valid commercial broadcast licensing.',
                },
              ].map((item, idx) => (
                <label
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(e) => item.set(e.target.checked)}
                    className="mt-0.5 accent-blue-500"
                  />
                  <span>{item.text}</span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={submittingTrack || !subTitle.trim()}
                onClick={() => void handleSubmitTrack('submitted')}
                className="tactile-btn-primary rounded-md px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submittingTrack ? 'Submitting...' : 'Submit for Radio Review'}
              </button>
              <button
                type="button"
                disabled={submittingTrack || !subTitle.trim()}
                onClick={() => void handleSubmitTrack('draft')}
                className="tactile-btn rounded-md px-5 py-2.5 text-xs font-semibold text-slate-200 disabled:opacity-50"
              >
                Save as Draft
              </button>
            </div>
          </div>

          {/* Right Column: Artist Profile Registration & Submission Status Tracker */}
          <div className="space-y-6 lg:col-span-5">
            <div className="console-panel rounded-lg p-5">
              <div className="flex items-center gap-2">
                <Disc3 className="h-4 w-4 text-blue-400" />
                <h3 className="font-display text-2xl font-bold text-white">
                  Your Track Submissions ({mySubmissions.length})
                </h3>
              </div>
              <div className="mt-3 space-y-2.5">
                {mySubmissions.map((tr) => (
                  <div key={tr.id} className="console-well rounded-md p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{tr.title}</span>
                      <span className="font-mono capitalize text-blue-400">
                        {tr.submissionStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-slate-400">
                      {tr.genre} · {tr.playsCount.toLocaleString()} plays ·{' '}
                      {tr.favoritesCount.toLocaleString()} saves
                    </div>
                    {tr.reviewNotes && (
                      <div className="text-[11px] text-slate-300">
                        Reviewer Note: {tr.reviewNotes}
                      </div>
                    )}
                  </div>
                ))}
                {mySubmissions.length === 0 && (
                  <p className="text-xs text-slate-500">
                    Tracks you submit appear here with real-time review status and airplay performance.
                  </p>
                )}
              </div>
            </div>

            <form
              onSubmit={handleCreateArtist}
              className="console-panel rounded-lg p-5 space-y-3.5"
            >
              <h3 className="font-display text-2xl font-bold text-white">
                Register Public Artist Profile
              </h3>
              <input
                type="text"
                required
                value={artName}
                onChange={(e) => setArtName(e.target.value)}
                placeholder="Stage / Artist Name"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={artGenres}
                  onChange={(e) => setArtGenres(e.target.value)}
                  placeholder="Genres"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  value={artRegion}
                  onChange={(e) => setArtRegion(e.target.value)}
                  placeholder="City / Country"
                  className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
                />
              </div>
              <input
                type="text"
                value={artUpcoming}
                onChange={(e) => setArtUpcoming(e.target.value)}
                placeholder="Upcoming Release Announcement (Optional)"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={artHandle}
                onChange={(e) => setArtHandle(e.target.value)}
                placeholder="Social handle (e.g. @yourartist)"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <textarea
                rows={3}
                required
                value={artBio}
                onChange={(e) => setArtBio(e.target.value)}
                placeholder="Artist biography, vocal/AI workflow, and artistic direction..."
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={savingArtist}
                className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {savingArtist ? 'Publishing...' : 'Publish Artist Profile'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PORTAL 3: PRODUCER PORTAL */}
      {portalTab === 'producer' && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleCreateProducer}
            className="console-panel-double rounded-lg p-6 lg:col-span-6 space-y-4"
          >
            <div>
              <div className="text-xs font-medium text-violet-400">
                STRATOS Producer Network · Credits & Beat Licensing
              </div>
              <h2 className="mt-1 font-display text-3xl font-bold text-white">
                Publish Producer Portfolio
              </h2>
            </div>

            <input
              type="text"
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="Producer / Studio Moniker"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              required
              value={prodSpecialties}
              onChange={(e) => setProdSpecialties(e.target.value)}
              placeholder="Specialties (e.g. Afrobeats, Trap 808s, Analog Mastering)"
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={prodDaw}
                onChange={(e) => setProdDaw(e.target.value)}
                placeholder="DAW / Hardware / AI Tools"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                required
                value={prodRegion}
                onChange={(e) => setProdRegion(e.target.value)}
                placeholder="Location"
                className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
              />
            </div>
            <textarea
              rows={4}
              required
              value={prodBio}
              onChange={(e) => setProdBio(e.target.value)}
              placeholder="Describe your signature sound, mixing approach, and artist credits..."
              className="console-well w-full rounded-md px-3 py-2 text-xs text-white"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={prodOpen}
                onChange={(e) => setProdOpen(e.target.checked)}
                className="accent-violet-500"
              />
              Accepting new artist collaboration inquiries
            </label>
            <button
              type="submit"
              disabled={savingProducer}
              className="tactile-btn-primary w-full rounded-md py-2.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {savingProducer ? 'Publishing Portfolio...' : 'Publish Producer Portfolio'}
            </button>
          </form>

          <div className="space-y-6 lg:col-span-6">
            <div className="console-panel rounded-lg p-6 space-y-3">
              <h3 className="font-display text-2xl font-bold text-white">
                Submit Instrumentals to Producer Showcase
              </h3>
              <p className="text-xs leading-relaxed text-slate-400">
                Use the structured track uploader with the <strong>Instrumental / Beat</strong> box checked and target <strong>Producer Showcase</strong> to pitch your beats directly into 24/7 global producer airplay.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubInstrumental(true);
                  setSubChannels('Producer Showcase, AI Instrumental Radio');
                  setPortalTab('artist');
                }}
                className="tactile-btn inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white"
              >
                <Upload className="h-3.5 w-3.5 text-violet-400" />
                Upload Instrumental Master
              </button>
            </div>

            <div className="console-panel rounded-lg p-6 space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <h3 className="font-display text-2xl font-bold text-white">
                  Sent Collaboration Inquiries ({data?.collabRequests.length || 0})
                </h3>
              </div>
              {(data?.collabRequests || []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  Your active producer collaboration threads and beat lease inquiries appear here.
                </p>
              ) : (
                <div className="space-y-2">
                  {data?.collabRequests.map((req) => (
                    <div key={req.id} className="console-well rounded-md p-3 text-xs">
                      <div className="flex items-center justify-between font-semibold text-white">
                        <span>{req.projectTitle}</span>
                        <span className="font-mono capitalize text-violet-400">{req.status}</span>
                      </div>
                      <p className="mt-1 text-slate-400">{req.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PORTAL 4: ADMINISTRATOR CONTROL CENTER */}
      {portalTab === 'admin' && isAdmin && <AdminControlCenter />}
    </div>
  );
};
