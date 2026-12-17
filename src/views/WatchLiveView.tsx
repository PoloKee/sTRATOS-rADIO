import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Captions,
  Film,
  Flame,
  Maximize2,
  MessageSquare,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  Send,
  Sparkles,
  Tv,
  Users,
  Vote,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRadio } from '../context/RadioContext';
import type { BroadcastSchedule, NavSection } from '../types/radio';
import type {
  BroadcastRecording,
  BroadcastScene,
  BroadcastSession,
  CountdownEntry,
  CountdownShow,
  LiveChatMessage,
  LivePoll,
  SegmentTemplate,
  SongRequestItem,
} from '../types/studio';
import { StudioRealtimeClient, type WsConnectionState } from '../studio/StudioRealtimeClient';
import { AudioVisualizer } from '../components/AudioVisualizer';
import { StudioArtwork } from '../components/StudioArtwork';

interface LiveStatusResponse {
  session: BroadcastSession | null;
  activeScene: BroadcastScene | null;
  activeSegmentTemplate: SegmentTemplate | null;
  activeCountdown: CountdownShow | null;
  countdownShows: CountdownShow[];
  countdownEntries: CountdownEntry[];
  chatMessages: LiveChatMessage[];
  polls: LivePoll[];
  vodRecordings: BroadcastRecording[];
  songRequests: SongRequestItem[];
  schedules: BroadcastSchedule[];
  liveCounts: { listeners: number; viewers: number; total: number };
}

interface WatchLiveViewProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
}

export const WatchLiveView: React.FC<WatchLiveViewProps> = ({ onNavigate }) => {
  const { authUser, getAuthHeaders } = useAuth();
  const { data, currentStation, currentTrack, isPlaying, tuneStation, togglePlayPause, showToast } = useRadio();

  const [liveData, setLiveData] = useState<LiveStatusResponse | null>(null);
  const [audienceMode, setAudienceMode] = useState<'watch' | 'listen'>('watch');
  const [quality, setQuality] = useState<'1080p' | '720p' | '480p' | 'audio'>('720p');
  const [captionsOn, setCaptionsOn] = useState(true);
  const [pipFloating, setPipFloating] = useState(false);
  const [liveFrameDataUrl, setLiveFrameDataUrl] = useState<string | null>(null);
  const [lastFrameTs, setLastFrameTs] = useState<number>(0);
  const [videoReturnedPrompt, setVideoReturnedPrompt] = useState(false);

  const [rightTab, setRightTab] = useState<'chat' | 'countdown' | 'polls' | 'requests' | 'schedule' | 'vod'>('chat');
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [liveCounts, setLiveCounts] = useState({ listeners: 0, viewers: 0, total: 0 });
  const [reactionsBurst, setReactionsBurst] = useState<{ id: number; emoji: string; sender: string }[]>([]);

  // Interactive Forms
  const [chatName, setChatName] = useState(authUser?.displayName || 'Listener');
  const [chatInput, setChatInput] = useState('');
  const [reqTitle, setReqTitle] = useState('');
  const [reqArtist, setReqArtist] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [selectedVod, setSelectedVod] = useState<BroadcastRecording | null>(null);

  const theaterRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<StudioRealtimeClient | null>(null);
  const clientKeyRef = useRef<string>(
    (() => {
      try {
        const stored = localStorage.getItem('polo_viewer_key');
        if (stored) return stored;
        const gen = `v_${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('polo_viewer_key', gen);
        return gen;
      } catch {
        return `v_${Math.random().toString(36).slice(2, 10)}`;
      }
    })(),
  );

  const loadLiveStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/live/status');
      if (!res.ok) return;
      const json = (await res.json()) as LiveStatusResponse;
      setLiveData(json);
      if (json.liveCounts) setLiveCounts(json.liveCounts);
    } catch {
      // Transient retry handled cleanly
    }
  }, []);

  useEffect(() => {
    void loadLiveStatus();
  }, [loadLiveStatus]);

  const session = liveData?.session || null;
  const activeStation = useMemo(
    () =>
      data?.stations.find((s) => s.id === (session?.stationId || currentStation?.id || 1)) ||
      data?.stations[0] ||
      null,
    [data?.stations, session?.stationId, currentStation?.id],
  );

  // Realtime WebSocket Connection
  useEffect(() => {
    const stationId = session?.stationId || 1;
    const client = new StudioRealtimeClient({
      stationId,
      role: 'audience',
      mode: audienceMode,
      displayName: authUser?.displayName || chatName || 'Viewer',
    });
    wsRef.current = client;

    const unsubState = client.onStateChange((s) => setWsState(s));
    const unsubEvent = client.onEvent((ev) => {
      const t = ev.type;
      if (t === 'connected' || t === 'joined' || t === 'audience:counts') {
        const counts = ev.counts as typeof liveCounts | undefined;
        if (counts) setLiveCounts(counts);
        if (ev.latestFrame && typeof (ev.latestFrame as { dataUrl?: string }).dataUrl === 'string') {
          setLiveFrameDataUrl((ev.latestFrame as { dataUrl: string }).dataUrl);
          setLastFrameTs(Date.now());
        }
      } else if (t === 'program:frame' && typeof ev.dataUrl === 'string') {
        setLiveFrameDataUrl(ev.dataUrl);
        setLastFrameTs(Date.now());
      } else if (t === 'session:state') {
        const nextSess = ev.session as BroadcastSession | undefined;
        const wasCamOff = !liveData?.session?.cameraEnabled;
        if (nextSess && wasCamOff && nextSess.cameraEnabled && audienceMode === 'listen') {
          setVideoReturnedPrompt(true);
        }
        setLiveData((prev) =>
          prev
            ? {
                ...prev,
                session: nextSess || prev.session,
                activeScene: (ev.activeScene as BroadcastScene) || prev.activeScene,
                activeSegmentTemplate: (ev.activeSegmentTemplate as SegmentTemplate) || prev.activeSegmentTemplate,
              }
            : prev,
        );
      } else if (t === 'chat:message') {
        const msg = ev.message as LiveChatMessage | undefined;
        if (msg) {
          setLiveData((prev) =>
            prev && !prev.chatMessages.some((m) => m.id === msg.id)
              ? { ...prev, chatMessages: [...prev.chatMessages.slice(-59), msg] }
              : prev,
          );
        }
      } else if (t === 'chat:moderate') {
        const id = Number(ev.messageId);
        const modStatus = String(ev.moderatedStatus);
        setLiveData((prev) =>
          prev
            ? {
                ...prev,
                chatMessages: prev.chatMessages
                  .map((m) => (m.id === id ? { ...m, moderatedStatus: modStatus } : m))
                  .filter((m) => m.moderatedStatus === 'visible' || m.moderatedStatus === 'pinned'),
              }
            : prev,
        );
      } else if (t === 'poll:update') {
        const poll = ev.poll as LivePoll | undefined;
        if (poll) {
          setLiveData((prev) => {
            if (!prev) return prev;
            const exists = prev.polls.some((p) => p.id === poll.id);
            return {
              ...prev,
              polls: exists ? prev.polls.map((p) => (p.id === poll.id ? poll : p)) : [poll, ...prev.polls],
            };
          });
        }
      } else if (t === 'countdown:vote') {
        const entryId = Number(ev.entryId);
        const votesCount = Number(ev.votesCount);
        setLiveData((prev) =>
          prev
            ? {
                ...prev,
                countdownEntries: prev.countdownEntries.map((e) =>
                  e.id === entryId ? { ...e, votesCount } : e,
                ),
              }
            : prev,
        );
      } else if (t === 'reaction:burst') {
        const id = Date.now() + Math.random();
        setReactionsBurst((prev) => [
          ...prev.slice(-8),
          { id, emoji: String(ev.emoji || '🔥'), sender: String(ev.senderName || 'Fan') },
        ]);
        window.setTimeout(() => {
          setReactionsBurst((prev) => prev.filter((r) => r.id !== id));
        }, 2400);
      }
    });

    client.connect();
    return () => {
      unsubState();
      unsubEvent();
      client.disconnect();
    };
  }, [session?.stationId]);

  // Update mode cleanly without disconnecting audience WebSocket
  const switchAudienceMode = (nextMode: 'watch' | 'listen') => {
    setAudienceMode(nextMode);
    setVideoReturnedPrompt(false);
    wsRef.current?.updateMode(nextMode);
    if (nextMode === 'listen' && !isPlaying && activeStation) {
      tuneStation(activeStation, true);
    }
  };

  // Real Measured Analytics Heartbeat
  useEffect(() => {
    const sendBeat = () => {
      const w = window.innerWidth;
      const deviceCategory = w < 640 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';
      void fetch('/api/live/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientKey: clientKeyRef.current,
          stationId: session?.stationId || 1,
          mode: audienceMode,
          deviceCategory,
          regionLabel: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Global',
          durationDeltaSec: 15,
        }),
      }).catch(() => {});
    };
    sendBeat();
    const timer = window.setInterval(sendBeat, 15_000);
    return () => window.clearInterval(timer);
  }, [audienceMode, session?.stationId]);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch('/api/live/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          stationId: session?.stationId || 1,
          authorName: authUser?.displayName || chatName || 'Listener',
          message: chatInput.trim(),
          kind: 'chat',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Chat failed.');
      setChatInput('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send chat.');
    }
  };

  const handleVoteCountdown = async (entryId: number) => {
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/live/countdowns/${entryId}/vote`, {
        method: 'POST',
        headers: authHeaders,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Vote failed.');
      showToast(`Vote counted for "${json.entry.trackTitle}"!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Vote error.');
    }
  };

  const handleVotePoll = async (pollId: number, optionId: string) => {
    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/live/polls/${pollId}/vote`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({ optionId, voterKey: clientKeyRef.current }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to submit poll vote.');
      showToast('Poll vote recorded!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Poll error.');
    }
  };

  const handleSongRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle.trim() || !reqArtist.trim()) return;
    try {
      const res = await fetch('/api/live/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stationId: session?.stationId || 1,
          requesterName: authUser?.displayName || chatName || 'Listener',
          trackTitle: reqTitle.trim(),
          artistName: reqArtist.trim(),
          dedicationNote: reqNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Song request failed.');
      setReqTitle('');
      setReqArtist('');
      setReqNote('');
      showToast('Song request sent straight to the live Broadcast Studio desk!');
      void loadLiveStatus();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed.');
    }
  };

  const isStudioFrameFresh = Boolean(liveFrameDataUrl && Date.now() - lastFrameTs < 10_000);
  const currentCountdownEntry = useMemo(() => {
    const list = liveData?.countdownEntries || [];
    if (list.length === 0) return null;
    return list.find((e) => e.position === session?.activeCountdownPosition) || list[0];
  }, [liveData?.countdownEntries, session?.activeCountdownPosition]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-8 pb-32 sm:px-8">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-400">
            <Tv className="h-4 w-4" />
            <span>Polo Energy Television &amp; Live Radio Network</span>
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">
            {session?.title || 'AI Top 40 HIGH ENERGY — Live Broadcast'}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <span>Host: {session?.hostName || 'Polo Energy Live'}</span>
            <span>·</span>
            <span>Mode: {(session?.mode || 'audio_only').replace('_', ' ').toUpperCase()}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-mono">
              <span className={`h-2 w-2 rounded-full ${wsState === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {liveCounts.viewers} watching · {liveCounts.listeners} listening
            </span>
          </div>
        </div>

        {/* Watch Live <-> Listen Only Instant Switch */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-800 bg-[#0B101B] p-1">
            <button
              type="button"
              onClick={() => switchAudienceMode('watch')}
              className={`rounded px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 ${
                audienceMode === 'watch' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Tv className="h-3.5 w-3.5" />
              Watch Live
            </button>
            <button
              type="button"
              onClick={() => switchAudienceMode('listen')}
              className={`rounded px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 ${
                audienceMode === 'listen' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              Listen Only
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="tactile-btn rounded-md px-3.5 py-2 text-xs font-semibold text-slate-200"
          >
            Broadcast Studio
          </button>
        </div>
      </div>

      {/* Host Camera Restored Prompt */}
      {videoReturnedPrompt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-500/50 bg-blue-950/50 px-4 py-3 text-xs text-blue-100">
          <span>Host live camera video has resumed in the studio! Switch back to Watch Live Video?</span>
          <button
            type="button"
            onClick={() => switchAudienceMode('watch')}
            className="rounded bg-blue-600 px-3 py-1.5 font-bold text-white"
          >
            Return to Live Video
          </button>
        </div>
      )}

      {/* Main Theater + Interactive Sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT: Broadcast Stage (8 cols) */}
        <div className="space-y-4 lg:col-span-8">
          <div
            ref={theaterRef}
            className={`console-panel-double relative overflow-hidden rounded-lg border border-slate-800 ${
              pipFloating ? 'fixed bottom-24 right-5 z-40 w-[340px] shadow-2xl' : ''
            }`}
          >
            {/* ON AIR / Mode Badge */}
            <div className="flex items-center justify-between border-b border-slate-800 bg-[#080C15] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                {session?.status === 'live' ? (
                  <span className="inline-flex items-center gap-1.5 rounded bg-red-600 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                    ON AIR
                  </span>
                ) : (
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                    {session?.status?.toUpperCase() || 'CONTINUOUS RADIO'}
                  </span>
                )}
                <span className="font-semibold text-white truncate">
                  {activeStation?.name || 'AI Top 40 HIGH ENERGY'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={quality}
                  onChange={(e) => {
                    const q = e.target.value as typeof quality;
                    setQuality(q);
                    if (q === 'audio') switchAudienceMode('listen');
                    else switchAudienceMode('watch');
                  }}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200"
                >
                  <option value="1080p">1080p HD</option>
                  <option value="720p">720p</option>
                  <option value="480p">480p</option>
                  <option value="audio">Audio Only</option>
                </select>
                <button
                  type="button"
                  onClick={() => setCaptionsOn((v) => !v)}
                  className={`rounded p-1 ${captionsOn ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  title="Toggle Captions / Subtitles"
                >
                  <Captions className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPipFloating((v) => !v)}
                  className={`rounded p-1 ${pipFloating ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                  title="Picture-in-Picture Floating Player"
                >
                  <PictureInPicture2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (theaterRef.current && document.fullscreenEnabled) {
                      if (document.fullscreenElement) void document.exitFullscreen();
                      else void theaterRef.current.requestFullscreen();
                    }
                  }}
                  className="rounded p-1 text-slate-400 hover:text-white"
                  title="Fullscreen Theater"
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Video / Visualizer Stage */}
            <div className="relative aspect-video bg-[#05080F] flex items-center justify-center">
              {audienceMode === 'watch' && isStudioFrameFresh && liveFrameDataUrl ? (
                <img
                  src={liveFrameDataUrl}
                  alt="Live Broadcast Video Program Feed"
                  className="h-full w-full object-contain"
                />
              ) : (
                /* Automatic Seamless Visual Fallback (Station Artwork + Reactive FFT Spectrum + Countdown Slate) */
                <div className="relative flex h-full w-full flex-col items-center justify-between p-6 text-center">
                  <div className="flex items-center gap-4 text-left w-full max-w-2xl my-auto">
                    <div className="h-24 w-24 sm:h-32 sm:w-32 shrink-0 overflow-hidden rounded-lg border border-slate-700">
                      <StudioArtwork
                        src={currentCountdownEntry?.artworkUrl || currentTrack?.artworkUrl || activeStation?.artworkUrl}
                        title={currentTrack?.title || activeStation?.name || 'Polo Energy'}
                        accentColor={activeStation?.accentColor}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-blue-400">
                        {audienceMode === 'listen'
                          ? 'AUDIO-ONLY STREAMING MODE'
                          : session?.mode === 'faceless'
                            ? 'FACELESS VISUAL RADIO'
                            : 'AUTOMATED RADIO & TELEVISION STAGE'}
                      </div>
                      <h2 className="truncate font-display text-2xl sm:text-3xl font-bold text-white">
                        {currentTrack?.title || currentCountdownEntry?.trackTitle || activeStation?.name}
                      </h2>
                      <div className="truncate text-sm text-slate-300">
                        {currentTrack?.artistName || currentCountdownEntry?.artistName || 'Polo Energy Network'}
                      </div>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isPlaying) togglePlayPause();
                            else if (activeStation) tuneStation(activeStation, true);
                          }}
                          className="tactile-btn-primary inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold text-white"
                        >
                          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {isPlaying ? 'Pause Audio Stream' : 'Start Live Audio Stream'}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="w-full max-w-2xl">
                    <AudioVisualizer
                      styleMode="spectrum"
                      accentColor={activeStation?.accentColor || '#3B82F6'}
                      isPlaying={isPlaying}
                      height={76}
                    />
                  </div>
                </div>
              )}

              {/* Live Captions / Subtitles Strip */}
              {captionsOn && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 max-w-[90%] rounded bg-black/80 px-3.5 py-1.5 text-center font-mono text-[11px] text-white">
                  [CC] {activeStation?.name}: {currentTrack?.title || session?.title} — {currentTrack?.artistName || session?.hostName}
                </div>
              )}

              {/* Floating Live Reactions */}
              <div className="pointer-events-none absolute bottom-12 right-4 flex flex-col items-end gap-1">
                {reactionsBurst.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-full bg-slate-900/90 border border-slate-700 px-2.5 py-1 text-xs text-white shadow-lg"
                  >
                    {r.emoji} <span className="text-[10px] text-slate-300">{r.sender}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Reaction Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#080C15] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>Live Reactions:</span>
                {['🔥', '🎵', '👏', '⚡'].map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => wsRef.current?.sendReaction(em)}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-sm hover:bg-slate-800"
                  >
                    {em}
                  </button>
                ))}
              </div>
              <div className="text-xs text-slate-400">
                {session?.aiAvatarEnabled && (
                  <span className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300">
                    AI Virtual Presenter Disclosed
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* VOD Preview Modal / Player if user picked an approved recording */}
          {selectedVod && (
            <div className="console-panel rounded-lg p-4 space-y-2 border border-emerald-500/40">
              <div className="flex items-center justify-between">
                <div className="font-display text-xl font-bold text-white">
                  VOD Replay: {selectedVod.title}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVod(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close VOD
                </button>
              </div>
              {selectedVod.captionsText && (
                <p className="text-xs text-slate-300">{selectedVod.captionsText}</p>
              )}
              <div className="text-[11px] text-emerald-400">
                Rights Cleared &amp; Approved by {selectedVod.approvedByEmail || 'Polo Energy Admin'} · Duration: {selectedVod.durationSec}s
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Chat, Countdown Voting, Live Polls, Song Requests, Schedule & Approved VODs (4 cols) */}
        <div className="console-panel rounded-lg p-4 flex flex-col justify-between lg:col-span-4 space-y-4">
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1 rounded-md bg-[#06080D] p-1 border border-slate-800 text-[11px]">
              {(
                [
                  { id: 'chat', label: 'Chat' },
                  { id: 'countdown', label: 'Vote Chart' },
                  { id: 'polls', label: 'Polls' },
                  { id: 'requests', label: 'Request' },
                  { id: 'schedule', label: 'Schedule' },
                  { id: 'vod', label: 'VODs' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id)}
                  className={`rounded py-1.5 font-semibold ${
                    rightTab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {rightTab === 'chat' && (
              <div className="space-y-3">
                <div className="h-[340px] space-y-2 overflow-y-auto pr-1">
                  {(liveData?.chatMessages || []).map((m) => (
                    <div
                      key={m.id}
                      className={`rounded p-2 text-xs ${
                        m.moderatedStatus === 'pinned'
                          ? 'border border-amber-500/40 bg-amber-500/10'
                          : 'console-well'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-bold text-blue-300">{m.authorName}</span>
                        <span>{m.moderatedStatus === 'pinned' ? 'PINNED' : m.authorRole}</span>
                      </div>
                      <div className="mt-0.5 text-slate-100">{m.message}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendChat} className="space-y-2">
                  {!authUser && (
                    <input
                      type="text"
                      value={chatName}
                      onChange={(e) => setChatName(e.target.value)}
                      placeholder="Your Display Name"
                      className="console-well w-full rounded px-2.5 py-1.5 text-xs text-white"
                    />
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Say hello to the live show..."
                      className="console-well flex-1 rounded px-3 py-2 text-xs text-white"
                    />
                    <button type="submit" className="tactile-btn-primary rounded px-3 py-2 text-white">
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </form>
              </div>
            )}

            {rightTab === 'countdown' && (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                <div className="text-xs font-bold text-amber-300">
                  {liveData?.activeCountdown?.title || 'Live Countdown Voting'}
                </div>
                {(liveData?.countdownEntries || []).map((entry) => (
                  <div key={entry.id} className="console-well flex items-center justify-between gap-2 rounded p-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        #{entry.position} · {entry.trackTitle}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {entry.artistName} · {entry.votesCount} votes
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleVoteCountdown(entry.id)}
                      className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-500 shrink-0"
                    >
                      <Vote className="inline h-3 w-3 mr-1" />
                      Vote
                    </button>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'polls' && (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {(liveData?.polls || []).map((poll) => {
                  const totalVotes = Math.max(1, poll.options.reduce((a, b) => a + b.votes, 0));
                  return (
                    <div key={poll.id} className="console-well rounded p-3 space-y-2 text-xs">
                      <div className="font-bold text-white">{poll.question}</div>
                      {poll.options.map((opt) => {
                        const pct = Math.round((opt.votes / totalVotes) * 100);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => void handleVotePoll(poll.id, opt.id)}
                            className="w-full rounded border border-slate-700 bg-slate-900 p-2 text-left hover:border-blue-500"
                          >
                            <div className="flex justify-between text-slate-200">
                              <span>{opt.label}</span>
                              <span className="font-mono text-[10px] text-blue-300">
                                {opt.votes} ({pct}%)
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            {rightTab === 'requests' && (
              <form onSubmit={handleSongRequest} className="space-y-2.5 text-xs">
                <div className="font-bold text-white">Request a Song for Live Air</div>
                <input
                  type="text"
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="Song Title"
                  className="console-well w-full rounded px-2.5 py-2 text-white"
                  required
                />
                <input
                  type="text"
                  value={reqArtist}
                  onChange={(e) => setReqArtist(e.target.value)}
                  placeholder="Artist Name"
                  className="console-well w-full rounded px-2.5 py-2 text-white"
                  required
                />
                <textarea
                  rows={2}
                  value={reqNote}
                  onChange={(e) => setReqNote(e.target.value)}
                  placeholder="Dedication / Shoutout for Host (optional)"
                  className="console-well w-full rounded px-2.5 py-2 text-white"
                />
                <button type="submit" className="tactile-btn-primary w-full rounded py-2 font-bold text-white">
                  Submit Song Request
                </button>
              </form>
            )}

            {rightTab === 'schedule' && (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 text-xs">
                {(liveData?.schedules || []).map((sc) => (
                  <div key={sc.id} className="console-well rounded p-2.5">
                    <div className="font-bold text-white">{sc.title}</div>
                    <div className="text-[11px] text-blue-300">Host: {sc.hostName}</div>
                    <div className="font-mono text-[10px] text-slate-400 mt-1">
                      {sc.scheduledStart} → {sc.scheduledEnd}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'vod' && (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 text-xs">
                {(liveData?.vodRecordings || []).map((vod) => (
                  <button
                    key={vod.id}
                    type="button"
                    onClick={() => setSelectedVod(vod)}
                    className="console-well w-full rounded p-2.5 text-left hover:border-blue-500 border border-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white truncate">{vod.title}</span>
                      <span className="font-mono text-[10px] text-emerald-400">{vod.durationSec}s</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Rights Cleared · Click to open VOD player &amp; chapters
                    </div>
                  </button>
                ))}
                {(liveData?.vodRecordings || []).length === 0 && (
                  <div className="text-slate-400">No published VOD shows yet.</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
