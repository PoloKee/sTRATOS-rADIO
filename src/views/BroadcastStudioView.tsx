import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Disc,
  Eye,
  Film,
  Layers,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  Music,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Moon,
  Tv,
  Upload,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRadio } from '../context/RadioContext';
import type { BroadcastSchedule, NavSection } from '../types/radio';
import type {
  AudioMixerConfig,
  AudioTelemetry,
  BroadcastIncident,
  BroadcastMode,
  BroadcastRecording,
  BroadcastScene,
  BroadcastSession,
  CountdownShow,
  GuestInvite,
  LiveChatMessage,
  LivePoll,
  RundownSegment,
  SceneLayer,
  SegmentTemplate,
  ShowRundown,
  SongRequestItem,
  StudioCapability,
  StudioInfrastructureSettings,
  StudioMediaAsset,
  TransitionType,
} from '../types/studio';
import {
  canAccessBroadcastStudio,
  roleHasCapability,
  type BroadcastRoleDefinition,
} from '../lib/studioRbac';
import { DEFAULT_MIXER_CONFIG, studioAudioMixer } from '../studio/StudioAudioMixerEngine';
import { drawSceneToCanvas, StudioMediaRecorderController } from '../studio/StudioVideoCompositor';
import { StudioRealtimeClient, type WsConnectionState } from '../studio/StudioRealtimeClient';
import { CountdownBuilderPanel } from '../components/studio/CountdownBuilderPanel';
import { SegmentDesignerPanel } from '../components/studio/SegmentDesignerPanel';
import { MediaLibraryPanel } from '../components/studio/MediaLibraryPanel';
import { ScheduleFailoverPanel } from '../components/studio/ScheduleFailoverPanel';
import { AnalyticsRolesSettingsPanel } from '../components/studio/AnalyticsRolesSettingsPanel';
import { PrivateAiProducerTeleprompter } from '../components/studio/PrivateAiProducerTeleprompter';

interface StudioBootstrapResponse {
  currentBroadcastRole: string;
  session: BroadcastSession;
  scenes: BroadcastScene[];
  segmentTemplates: SegmentTemplate[];
  countdownShows: CountdownShow[];
  mediaAssets: StudioMediaAsset[];
  guests: GuestInvite[];
  rundowns: ShowRundown[];
  recordings: BroadcastRecording[];
  schedules: BroadcastSchedule[];
  incidents: BroadcastIncident[];
  roles: BroadcastRoleDefinition[];
  infrastructure: StudioInfrastructureSettings;
  chatMessages: LiveChatMessage[];
  polls: LivePoll[];
  songRequests: SongRequestItem[];
  analytics: {
    measuredOnline: {
      listeners: number;
      viewers: number;
      total: number;
      studioCount: number;
      guestCount: number;
    };
    totalMeasuredSessions: number;
    uniqueAudience: number;
    peakAudience: number;
    avgDurationSec: number;
    totalBufferingEvents: number;
    totalCommercialImpressions: number;
    deviceBreakdown: { desktop: number; mobile: number; tablet: number };
    regionBreakdown: Record<string, number>;
  };
}

interface BroadcastStudioViewProps {
  onNavigate: (section: NavSection, subTab?: string) => void;
}

const MODE_LABELS: { id: BroadcastMode; label: string; desc: string }[] = [
  { id: 'audio_only', label: 'Audio-Only Radio', desc: 'Mic, music, jingles & artwork (camera locked off)' },
  { id: 'live_video', label: 'Live Video Radio', desc: 'Host camera + radio mix + background effects' },
  { id: 'tv_show', label: 'Television Show', desc: 'Full-screen TV scenes, graphics, interviews & countdowns' },
  { id: 'faceless', label: 'Faceless Visual Radio', desc: 'Visualizers, artwork, ticker & optional AI avatar' },
  { id: 'automated', label: 'Automated Broadcast', desc: '24/7 continuous playlist, schedule & failover engine' },
];

export const BroadcastStudioView: React.FC<BroadcastStudioViewProps> = ({ onNavigate }) => {
  const { authUser, getAuthHeaders: getCtxAuthHeaders, openAuthModal } = useAuth();
  const { data, currentStation, currentTrack, isPlaying, tuneStation, playTrack, togglePlayPause, showToast } =
    useRadio();

  const [studioData, setStudioData] = useState<StudioBootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState<
    'control' | 'countdowns' | 'segments' | 'media' | 'schedule' | 'analytics'
  >('control');
  const [studioLight, setStudioLight] = useState(false);

  // Local Hardware & Stream Refs
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [backgroundEffect, setBackgroundEffect] = useState<'none' | 'blur' | 'dim_studio' | 'navy_virtual'>('none');

  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const deckVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const programCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Guest WebRTC streams attached dynamically
  const [guestStreams, setGuestStreams] = useState<{ peerId: string; name: string; stream: MediaStream }[]>([]);
  const guestVideoElsRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());

  // Audio Mixer & Telemetry
  const [mixerConfig, setMixerConfig] = useState<AudioMixerConfig>({ ...DEFAULT_MIXER_CONFIG });
  const [audioTelemetry, setAudioTelemetry] = useState<AudioTelemetry>({
    peakDb: -48,
    rmsDb: -54,
    lufsApprox: -54,
    clipping: false,
    latencyMs: 18,
    silenceDetectedSec: 0,
  });

  // Realtime WebSocket
  const wsClientRef = useRef<StudioRealtimeClient | null>(null);
  const [wsState, setWsState] = useState<WsConnectionState>('disconnected');
  const [liveCounts, setLiveCounts] = useState({ listeners: 0, viewers: 0, total: 0, studioCount: 1, guestCount: 0 });

  // Pre-Go-Live Confirmation Modal Gate
  const [goLiveModalOpen, setGoLiveModalOpen] = useState(false);
  const [goLiveTitle, setGoLiveTitle] = useState('');
  const [goLiveMode, setGoLiveMode] = useState<BroadcastMode>('live_video');

  // Recording Controller
  const recorderRef = useRef(new StudioMediaRecorderController());
  const [recordingType, setRecordingType] = useState<'full_show' | 'audio_only' | 'video' | 'segment'>('full_show');
  const [localRecordingActive, setLocalRecordingActive] = useState(false);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const [replayPreviewUrl, setReplayPreviewUrl] = useState<string | null>(null);

  // Scene Transition & Inspector
  const [transitionAlpha, setTransitionAlpha] = useState(1);
  const [previewSceneId, setPreviewSceneId] = useState<number | null>(null);
  const [editingSceneLayers, setEditingSceneLayers] = useState<SceneLayer[]>([]);
  const [selectedLayerIdx, setSelectedLayerIdx] = useState<number>(0);

  // Video Playback Deck
  const [deckVideoUrl, setDeckVideoUrl] = useState<string>('');
  const [deckPlaying, setDeckPlaying] = useState(false);

  // Guest Invite Form
  const [newGuestName, setNewGuestName] = useState('');
  const [newGuestEmail, setNewGuestEmail] = useState('');
  const [newGuestRole, setNewGuestRole] = useState<'guest' | 'co_host'>('guest');

  // Poll Builder & Moderator Chat Input
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollOpt3, setPollOpt3] = useState('');
  const [studioChatText, setStudioChatText] = useState('');

  const getAuthHeaders = useCallback(async () => {
    const authHeaders = await getCtxAuthHeaders();
    return {
      'Content-Type': 'application/json',
      ...authHeaders,
    };
  }, [getCtxAuthHeaders]);

  const loadBootstrap = useCallback(async () => {
    if (!authUser) {
      setLoading(false);
      return;
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/bootstrap', { headers });
      const json = await res.json();
      if (!res.ok) {
        setAuthError(json.error || 'Access denied.');
        setStudioData(null);
      } else {
        setAuthError(null);
        setStudioData(json as StudioBootstrapResponse);
        if (json.session?.title && !goLiveTitle) {
          setGoLiveTitle(json.session.title);
        }
        if (json.session?.mode) {
          setGoLiveMode(json.session.mode);
        }
        if (json.analytics?.measuredOnline) {
          setLiveCounts(json.analytics.measuredOnline);
        }
        const activeScene =
          (json.scenes as BroadcastScene[]).find((s) => s.id === (json.session?.previewSceneId || json.session?.activeSceneId)) ||
          json.scenes[0];
        if (activeScene) {
          setPreviewSceneId((prev) => prev || activeScene.id);
          setEditingSceneLayers(activeScene.layers || []);
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach Broadcast Studio API.');
    } finally {
      setLoading(false);
    }
  }, [authUser, getAuthHeaders, goLiveTitle]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  // Enumerate devices ONLY without auto-starting camera/mic
  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        setCameraDevices(list.filter((d) => d.kind === 'videoinput'));
        setMicDevices(list.filter((d) => d.kind === 'audioinput'));
      })
      .catch(() => {
        // Ignore in restricted iframe
      });
  }, []);

  const session = studioData?.session || null;
  const activeStation = useMemo(
    () =>
      data?.stations.find((s) => s.id === (session?.stationId || currentStation?.id || 1)) ||
      data?.stations[0] ||
      null,
    [data?.stations, session?.stationId, currentStation?.id],
  );

  const activeScene = useMemo(
    () =>
      studioData?.scenes.find((s) => s.id === session?.activeSceneId) ||
      studioData?.scenes[0] ||
      null,
    [studioData?.scenes, session?.activeSceneId],
  );

  const previewScene = useMemo(
    () =>
      studioData?.scenes.find((s) => s.id === (previewSceneId || session?.previewSceneId || session?.activeSceneId)) ||
      activeScene,
    [studioData?.scenes, previewSceneId, session?.previewSceneId, session?.activeSceneId, activeScene],
  );

  useEffect(() => {
    if (previewScene) {
      setEditingSceneLayers(previewScene.layers || []);
    }
  }, [previewScene]);

  const activeSegmentTemplate = useMemo(
    () => studioData?.segmentTemplates.find((t) => t.id === session?.activeSegmentTemplateId) || null,
    [studioData?.segmentTemplates, session?.activeSegmentTemplateId],
  );

  const activeCountdownShow = useMemo(
    () => studioData?.countdownShows.find((c) => c.id === session?.activeCountdownId) || null,
    [studioData?.countdownShows, session?.activeCountdownId],
  );

  const activeCountdownEntry = useMemo(() => {
    if (!activeCountdownShow?.entries?.length) return null;
    return (
      activeCountdownShow.entries.find((e) => e.position === session?.activeCountdownPosition) ||
      activeCountdownShow.entries[0]
    );
  }, [activeCountdownShow, session?.activeCountdownPosition]);

  const activeRundownSegment: RundownSegment | null = useMemo(() => {
    if (!studioData?.rundowns.length) return null;
    for (const rd of studioData.rundowns) {
      const found = rd.segments?.find((s) => s.id === session?.activeRundownSegmentId);
      if (found) return found;
    }
    return studioData.rundowns[0]?.segments?.[0] || null;
  }, [studioData?.rundowns, session?.activeRundownSegmentId]);

  const roleMatrix = useMemo(() => {
    const m: Record<string, StudioCapability[]> = {};
    for (const r of studioData?.roles || []) {
      m[r.roleKey] = r.capabilities;
    }
    return m;
  }, [studioData?.roles]);

  const canCap = useCallback(
    (cap: StudioCapability) => {
      if (!data?.user) return false;
      return roleHasCapability(data.user.role, cap, data.user.email, roleMatrix);
    },
    [data?.user, roleMatrix],
  );

  // Send Studio Control Action to API
  const sendStudioControl = useCallback(
    async (payload: Record<string, unknown>, quiet = false) => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch('/api/studio/session/control', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Studio control failed.');
        setStudioData((prev) => (prev ? { ...prev, session: json.session } : prev));
        if (!quiet && payload.action !== 'toggle_mic' && payload.action !== 'toggle_camera') {
          showToast(`Studio updated: ${String(payload.action).replace('_', ' ')}`);
        }
        return json.session as BroadcastSession;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Studio control error.');
        return null;
      }
    },
    [getAuthHeaders, showToast],
  );

  // Setup WebSocket Hub + WebRTC Peer Negotiation
  useEffect(() => {
    if (!studioData || !session) return;
    const stationId = session.stationId || 1;
    const client = new StudioRealtimeClient({
      stationId,
      role: 'studio',
      mode: 'watch',
      displayName: data?.user?.displayName || 'Studio Director',
    });
    wsClientRef.current = client;

    const unsubState = client.onStateChange((s) => setWsState(s));
    const unsubEvent = client.onEvent(async (ev) => {
      const t = ev.type;
      if (t === 'audience:counts' || t === 'joined' || t === 'connected') {
        const counts = ev.counts as typeof liveCounts | undefined;
        if (counts) setLiveCounts(counts);
      } else if (t === 'chat:message' || t === 'chat:backstage') {
        const msg = ev.message as LiveChatMessage | undefined;
        if (msg) {
          setStudioData((prev) =>
            prev && !prev.chatMessages.some((m) => m.id === msg.id)
              ? { ...prev, chatMessages: [...prev.chatMessages.slice(-79), msg] }
              : prev,
          );
        }
      } else if (t === 'chat:moderate') {
        const msgId = Number(ev.messageId);
        const modStatus = String(ev.moderatedStatus);
        setStudioData((prev) =>
          prev
            ? {
                ...prev,
                chatMessages: prev.chatMessages.map((m) =>
                  m.id === msgId ? { ...m, moderatedStatus: modStatus } : m,
                ),
              }
            : prev,
        );
      } else if (t === 'poll:update') {
        const poll = ev.poll as LivePoll | undefined;
        if (poll) {
          setStudioData((prev) => {
            if (!prev) return prev;
            const exists = prev.polls.some((p) => p.id === poll.id);
            return {
              ...prev,
              polls: exists ? prev.polls.map((p) => (p.id === poll.id ? poll : p)) : [poll, ...prev.polls],
            };
          });
        }
      } else if (t === 'request:new') {
        const reqItem = ev.request as SongRequestItem | undefined;
        if (reqItem) {
          setStudioData((prev) =>
            prev ? { ...prev, songRequests: [reqItem, ...prev.songRequests] } : prev,
          );
        }
      } else if (t === 'guest:updated') {
        const guest = ev.guest as GuestInvite | undefined;
        if (guest) {
          setStudioData((prev) =>
            prev
              ? {
                  ...prev,
                  guests: prev.guests.some((g) => g.id === guest.id)
                    ? prev.guests.map((g) => (g.id === guest.id ? guest : g))
                    : [guest, ...prev.guests],
                }
              : prev,
          );
        }
      } else if (t === 'rtc:peer_joined' && ev.role === 'guest' && typeof ev.peerId === 'string') {
        // Initiate WebRTC offer to remote guest so studio can receive their stream & send stage program
        const targetPeerId = ev.peerId;
        const guestName = String(ev.displayName || 'Remote Guest');
        try {
          const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
          peerConnectionsRef.current.set(targetPeerId, pc);

          if (programCanvasRef.current) {
            const canvasStream = programCanvasRef.current.captureStream(20);
            canvasStream.getVideoTracks().forEach((tr) => pc.addTrack(tr, canvasStream));
          }
          const audioMix = studioAudioMixer.getBroadcastAudioStream();
          if (audioMix) {
            audioMix.getAudioTracks().forEach((tr) => pc.addTrack(tr, audioMix));
          }

          pc.onicecandidate = (e) => {
            if (e.candidate) {
              client.sendRtcSignal('rtc:ice', targetPeerId, { candidate: e.candidate.toJSON() });
            }
          };

          pc.ontrack = (e) => {
            const incoming = e.streams[0];
            if (!incoming) return;
            studioAudioMixer.attachGuestStream(targetPeerId, incoming);
            const v = document.createElement('video');
            v.srcObject = incoming;
            v.autoplay = true;
            v.muted = true; // Audio handled by studioAudioMixer
            v.playsInline = true;
            void v.play().catch(() => {});
            guestVideoElsRef.current.set(targetPeerId, v);
            setGuestStreams((prev) =>
              prev.some((g) => g.peerId === targetPeerId)
                ? prev.map((g) => (g.peerId === targetPeerId ? { ...g, stream: incoming } : g))
                : [...prev, { peerId: targetPeerId, name: guestName, stream: incoming }],
            );
          };

          const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
          await pc.setLocalDescription(offer);
          client.sendRtcSignal('rtc:offer', targetPeerId, { sdp: pc.localDescription! });
        } catch {
          // Graceful fallback if WebRTC blocked
        }
      } else if (t === 'rtc:answer' && typeof ev.fromPeerId === 'string' && ev.sdp) {
        const pc = peerConnectionsRef.current.get(ev.fromPeerId);
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(ev.sdp as RTCSessionDescriptionInit)).catch(() => {});
        }
      } else if (t === 'rtc:ice' && typeof ev.fromPeerId === 'string' && ev.candidate) {
        const pc = peerConnectionsRef.current.get(ev.fromPeerId);
        if (pc) {
          await pc.addIceCandidate(new RTCIceCandidate(ev.candidate as RTCIceCandidateInit)).catch(() => {});
        }
      } else if (t === 'rtc:peer_left' && typeof ev.peerId === 'string') {
        const pc = peerConnectionsRef.current.get(ev.peerId);
        pc?.close();
        peerConnectionsRef.current.delete(ev.peerId);
        guestVideoElsRef.current.delete(ev.peerId);
        studioAudioMixer.attachGuestStream(ev.peerId, null);
        setGuestStreams((prev) => prev.filter((g) => g.peerId !== ev.peerId));
      }
    });

    client.connect();
    return () => {
      unsubState();
      unsubEvent();
      client.disconnect();
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();
    };
  }, [studioData?.session?.stationId]);

  // Apply Audio Mixer DSP config & poll telemetry meters
  useEffect(() => {
    studioAudioMixer.applyConfig(mixerConfig);
  }, [mixerConfig]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAudioTelemetry(studioAudioMixer.getTelemetry());
    }, 150);
    return () => window.clearInterval(timer);
  }, []);

  // Recording elapsed counter
  useEffect(() => {
    if (!localRecordingActive) return;
    const t = window.setInterval(() => {
      setRecordingElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [localRecordingActive]);

  // Compositor Render Loop (Dual Monitors: Preview + Program + Frame Relay)
  useEffect(() => {
    if (!studioData || !session) return;
    let rafId = 0;
    let lastFrameSentTs = 0;

    const renderLoop = (nowMs: number) => {
      const timeSec = nowMs / 1000;
      const guestElsArr = guestStreams
        .map((g) => {
          const el = guestVideoElsRef.current.get(g.peerId);
          return el ? { name: g.name, videoEl: el } : null;
        })
        .filter((x): x is { name: string; videoEl: HTMLVideoElement } => x !== null);

      const baseState = {
        mode: session.mode,
        status: session.status,
        stationName: activeStation?.name || 'AI Top 40 HIGH ENERGY',
        showTitle: session.title,
        hostName: session.hostName,
        nowPlayingTitle: currentTrack?.title || 'Live Broadcast Feed',
        nowPlayingArtist: currentTrack?.artistName || 'Polo Energy Network',
        nowPlayingArtworkUrl: currentTrack?.artworkUrl || activeStation?.artworkUrl || null,
        segmentTemplate: activeSegmentTemplate,
        countdownShow: activeCountdownShow,
        countdownEntry: activeCountdownEntry,
        cameraVideoEl: cameraVideoRef.current,
        guestVideoEls: guestElsArr,
        deckVideoEl: deckVideoRef.current,
        screenVideoEl: screenVideoRef.current,
        cameraEnabled: session.cameraEnabled && Boolean(cameraStream),
        backgroundEffect,
        aiAvatarEnabled: session.aiAvatarEnabled,
        livePollSummary: studioData.polls[0]?.question,
        transitionType: (activeScene?.transitionType || 'fade') as TransitionType,
        transitionAlpha,
      };

      const prevCanvas = previewCanvasRef.current;
      if (prevCanvas && previewScene) {
        const ctx = prevCanvas.getContext('2d');
        if (ctx) {
          drawSceneToCanvas(
            ctx,
            prevCanvas.width,
            prevCanvas.height,
            {
              ...baseState,
              scene: { ...previewScene, layers: editingSceneLayers },
              transitionAlpha: 1,
            },
            timeSec,
          );
        }
      }

      const progCanvas = programCanvasRef.current;
      if (progCanvas) {
        const ctx = progCanvas.getContext('2d');
        if (ctx) {
          drawSceneToCanvas(
            ctx,
            progCanvas.width,
            progCanvas.height,
            { ...baseState, scene: activeScene },
            timeSec,
          );

          // Broadcast live composited frames via WebSocket (~4 fps) whenever ON AIR / break
          if (
            (session.status === 'live' || session.status === 'break') &&
            nowMs - lastFrameSentTs > 250 &&
            wsClientRef.current?.getState() === 'connected'
          ) {
            lastFrameSentTs = nowMs;
            try {
              const frameDataUrl = progCanvas.toDataURL('image/jpeg', 0.62);
              wsClientRef.current.sendProgramFrame(frameDataUrl, session.mode);
            } catch {
              // Tainted image fallback if remote artwork lacks CORS
            }
          }
        }
      }

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [
    studioData,
    session,
    activeStation,
    currentTrack,
    activeScene,
    previewScene,
    editingSceneLayers,
    activeSegmentTemplate,
    activeCountdownShow,
    activeCountdownEntry,
    cameraStream,
    guestStreams,
    backgroundEffect,
    transitionAlpha,
  ]);

  // Camera Activation / Failover Handling (Explicit Permission Only)
  const toggleCameraHardware = async () => {
    if (!session) return;
    if (session.mode === 'audio_only') {
      showToast('Audio-Only Radio mode locks camera disabled. Switch to Live Video or TV Show mode first.');
      return;
    }

    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
      if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
      await sendStudioControl({ action: 'toggle_camera', cameraEnabled: false });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: selectedCameraId
          ? { deviceId: { exact: selectedCameraId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      setCameraStream(stream);
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        void cameraVideoRef.current.play();
      }

      // Automatic Disconnect Failover Listener
      const vTrack = stream.getVideoTracks()[0];
      if (vTrack) {
        vTrack.onended = () => {
          setCameraStream(null);
          void sendStudioControl(
            {
              action: 'log_failover',
              incidentType: 'camera_drop',
              incidentSummary: 'Host camera signal disconnected unexpectedly.',
              autoActionTaken: 'Switched program video to station artwork & spectrum visualizer while preserving audio.',
            },
            true,
          );
          showToast('Camera disconnected — auto-switched audience view to artwork/visualizer while audio continues.');
        };
      }

      await sendStudioControl({ action: 'toggle_camera', cameraEnabled: true });
      const devList = await navigator.mediaDevices.enumerateDevices();
      setCameraDevices(devList.filter((d) => d.kind === 'videoinput'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission denied or unavailable.';
      await sendStudioControl(
        {
          action: 'log_failover',
          incidentType: 'camera_drop',
          incidentSummary: `Camera activation failed: ${msg}`,
          autoActionTaken: 'Maintained continuous audio stream with visual standby graphics.',
        },
        true,
      );
      showToast(`Camera error: ${msg}`);
    }
  };

  // Microphone Activation (Explicit Permission Only)
  const toggleMicHardware = async () => {
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      setMicStream(null);
      studioAudioMixer.attachMicrophoneStream(null);
      await sendStudioControl({ action: 'toggle_mic', micEnabled: false });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedMicId ? { exact: selectedMicId } : undefined,
          noiseSuppression: mixerConfig.noiseSuppression,
          echoCancellation: mixerConfig.echoCancellation,
          autoGainControl: mixerConfig.autoGainControl,
        },
      });
      setMicStream(stream);
      studioAudioMixer.attachMicrophoneStream(stream);
      await sendStudioControl({ action: 'toggle_mic', micEnabled: true });
      const devList = await navigator.mediaDevices.enumerateDevices();
      setMicDevices(devList.filter((d) => d.kind === 'audioinput'));
    } catch (err) {
      showToast(err instanceof Error ? `Microphone permission needed: ${err.message}` : 'Microphone denied.');
    }
  };

  const toggleScreenShare = async () => {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
      if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      setScreenStream(stream);
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        void screenVideoRef.current.play();
      }
      stream.getVideoTracks()[0].onended = () => setScreenStream(null);
    } catch {
      showToast('Screen share cancelled.');
    }
  };

  // Scene Transition Execution (Smooth Alpha Animation)
  const executeSwitchScene = async (targetSceneId: number) => {
    setTransitionAlpha(0.15);
    let step = 0.15;
    const anim = window.setInterval(() => {
      step = Math.min(1, step + 0.14);
      setTransitionAlpha(step);
      if (step >= 1) window.clearInterval(anim);
    }, 35);
    await sendStudioControl({ action: 'switch_scene', sceneId: targetSceneId });
  };

  // Save edited preview scene layers
  const saveSceneLayers = async () => {
    if (!previewScene) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/scenes/${previewScene.id}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          transitionType: previewScene.transitionType,
          layers: editingSceneLayers,
        }),
      });
      if (!res.ok) throw new Error('Failed to save scene layout.');
      showToast(`Saved scene layout for "${previewScene.name}".`);
      await loadBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save error.');
    }
  };

  // Recording Start / Stop / Instant Replay
  const handleToggleRecording = async () => {
    if (!programCanvasRef.current || !session) return;
    if (localRecordingActive) {
      const result = await recorderRef.current.stopRecording();
      setLocalRecordingActive(false);
      setRecordingElapsedSec(0);
      await sendStudioControl({ action: 'toggle_recording', isRecording: false }, true);
      if (result) {
        setReplayPreviewUrl(result.blobUrl);
        try {
          const headers = await getAuthHeaders();
          await fetch('/api/studio/recordings', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              title: `${session.title} (${recordingType.replace('_', ' ')})`,
              recordingType,
              stationId: session.stationId,
              durationSec: result.durationSec,
              thumbnailUrl: programCanvasRef.current.toDataURL('image/jpeg', 0.65),
              chapters: [{ label: 'Live Broadcast Recording', timeSec: 0 }],
              rightsCleared: false,
            }),
          });
          await loadBootstrap();
          showToast('Recording saved to Archive. Clear rights & approve VOD before publishing.');
        } catch {
          showToast('Local recording stopped and ready for download.');
        }
      }
      return;
    }

    const started = recorderRef.current.startRecording(programCanvasRef.current, recordingType);
    if (!started) {
      showToast('Could not initialize MediaRecorder. Ensure audio/video permissions or audio deck active.');
      return;
    }
    setLocalRecordingActive(true);
    setRecordingElapsedSec(0);
    await sendStudioControl({ action: 'toggle_recording', isRecording: true }, true);
    showToast(`Recording started (${recordingType.replace('_', ' ')}).`);
  };

  const handleInstantReplay = () => {
    const clip = recorderRef.current.exportInstantReplay();
    if (!clip) {
      showToast('Start recording first to capture a 30-second instant replay buffer.');
      return;
    }
    setReplayPreviewUrl(clip.blobUrl);
    showToast(`Captured ${clip.durationSec}s instant replay clip ready for download/preview!`);
  };

  const handlePublishRecordingVod = async (rec: BroadcastRecording, publish: boolean) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/recordings/${rec.id}/publish`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          rightsCleared: true,
          isPublishedVod: publish,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to update VOD publish status.');
      showToast(publish ? 'Approved & published to Watch Live VOD Archive!' : 'Removed from public VOD.');
      await loadBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'VOD approval failed.');
    }
  };

  const handleCreateGuestInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGuestName.trim()) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/guests', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          guestName: newGuestName.trim(),
          guestEmail: newGuestEmail.trim(),
          roleLabel: newGuestRole,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to invite guest.');
      const url = `${window.location.origin}/?guestToken=${json.guest.inviteToken}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setNewGuestName('');
      setNewGuestEmail('');
      showToast('Guest invite generated & link copied to clipboard!');
      await loadBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invite creation failed.');
    }
  };

  const handleGuestControl = async (guestId: number, patch: Record<string, unknown>) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/studio/guests/${guestId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Guest update failed.');
      await loadBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Guest control error.');
    }
  };

  const handleLaunchPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const opts = [pollOpt1.trim(), pollOpt2.trim(), pollOpt3.trim()].filter(Boolean);
    if (!pollQuestion.trim() || opts.length < 2) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/studio/polls', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          stationId: session?.stationId || 1,
          question: pollQuestion.trim(),
          options: opts,
        }),
      });
      if (!res.ok) throw new Error('Failed to launch poll.');
      setPollQuestion('');
      setPollOpt1('');
      setPollOpt2('');
      setPollOpt3('');
      showToast('Live poll launched to Watch Live audience!');
      await loadBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Poll launch error.');
    }
  };

  const handleModerateChat = async (messageId: number, action: 'pin' | 'hide' | 'delete', authorName?: string) => {
    try {
      const headers = await getAuthHeaders();
      await fetch('/api/studio/chat/moderate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ messageId, action, targetUser: authorName }),
      });
      await loadBootstrap();
    } catch {
      showToast('Moderation action failed.');
    }
  };

  const handleSendStudioChat = async (kind: 'chat' | 'backstage') => {
    if (!studioChatText.trim()) return;
    try {
      const headers = await getAuthHeaders();
      await fetch('/api/live/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          stationId: session?.stationId || 1,
          authorName: data?.user?.displayName || 'Studio Control',
          message: studioChatText.trim(),
          kind,
        }),
      });
      setStudioChatText('');
    } catch {
      showToast('Unable to send message.');
    }
  };

  // Auth & Role Gate
  if (!authUser) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <div className="console-panel-double rounded-lg p-8 text-center space-y-4">
          <Lock className="mx-auto h-9 w-9 text-amber-400" />
          <h1 className="font-display text-3xl font-bold text-white">Broadcast Studio Authentication</h1>
          <p className="text-sm text-slate-300">
            Sign in with your authorized DJ, Host, Producer, Audio Engineer, or Admin account to enter the live Television &amp; Radio Production Control Room.
          </p>
          <button
            type="button"
            onClick={() => openAuthModal()}
            className="tactile-btn-primary rounded-md px-6 py-2.5 text-xs font-semibold text-white"
          >
            Sign In to Enter Broadcast Studio
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-5 py-16 space-y-4">
        <div className="h-12 w-72 animate-pulse rounded bg-slate-800" />
        <div className="h-96 animate-pulse rounded-lg bg-slate-900" />
      </div>
    );
  }

  if (authError || !studioData || !session || (data?.user && !canAccessBroadcastStudio(data.user.role, data.user.email))) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20">
        <div className="console-panel rounded-lg p-8 text-center space-y-4">
          <Shield className="mx-auto h-9 w-9 text-rose-400" />
          <h2 className="font-display text-3xl font-bold text-white">Broadcast Studio Restricted</h2>
          <p className="text-sm text-slate-300">
            {authError || 'Your current account role is Listener/Viewer. Broadcaster permissions (DJ, Host, Producer, Engineer, or Admin) are required.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('watch')}
            className="tactile-btn-primary rounded-md px-5 py-2.5 text-xs font-semibold text-white"
          >
            Go to Public Watch Live Theater
          </button>
        </div>
      </div>
    );
  }

  const isOnAir = session.status === 'live';

  return (
    <div className={`min-h-screen pb-32 transition-colors ${studioLight ? 'studio-light-shell' : ''}`}>
      {/* Hidden Hardware Video Elements fed to Canvas Compositor */}
      <video ref={cameraVideoRef} className="hidden" muted playsInline />
      <video ref={screenVideoRef} className="hidden" muted playsInline />
      <video
        ref={deckVideoRef}
        src={deckVideoUrl || undefined}
        crossOrigin="anonymous"
        className="hidden"
        playsInline
        onPlay={() => {
          studioAudioMixer.attachVideoDeckElement(deckVideoRef.current);
          setDeckPlaying(true);
        }}
        onPause={() => setDeckPlaying(false)}
      />

      {/* TOP STUDIO STATUS & MODE BAR */}
      <div className="border-b border-slate-800 bg-[#0A0E17] px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-[1460px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* ON AIR Indicator — Red ONLY when live */}
            <div
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 font-mono text-xs font-bold tracking-wider ${
                isOnAir
                  ? 'border-red-500 bg-red-600 text-white shadow-[0_0_20px_rgba(220,38,38,0.45)]'
                  : session.status === 'break'
                    ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                    : session.status === 'standby'
                      ? 'border-rose-500/60 bg-rose-950 text-rose-300'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isOnAir ? 'animate-pulse bg-white' : 'bg-slate-500'
                }`}
              />
              {isOnAir
                ? 'ON AIR · LIVE'
                : session.status === 'break'
                  ? 'ON BREAK / AD SLATE'
                  : session.status === 'standby'
                    ? 'EMERGENCY STANDBY'
                    : session.status === 'preview'
                      ? 'PRE-FLIGHT PREVIEW'
                      : 'OFF AIR · STANDBY'}
            </div>

            {/* Real-Time WS Connection Telemetry */}
            <div className="inline-flex items-center gap-1.5 rounded border border-slate-800 bg-[#06080D] px-2.5 py-1.5 font-mono text-[11px] text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  wsState === 'connected'
                    ? 'bg-emerald-400'
                    : wsState === 'reconnecting' || wsState === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-slate-500'
                }`}
              />
              <span>WS: {wsState.toUpperCase()}</span>
              <span className="text-slate-500">·</span>
              <span className="tabular-nums">{liveCounts.total} live audience</span>
            </div>

            <select
              value={session.stationId || 1}
              onChange={(e) => void sendStudioControl({ action: 'update_meta', stationId: Number(e.target.value) })}
              className="console-well rounded border border-slate-700 px-2.5 py-1.5 text-xs text-white"
            >
              {(data?.stations || []).map((s) => (
                <option key={s.id} value={s.id}>
                  Station: {s.name}
                </option>
              ))}
            </select>

            <span className="rounded border border-blue-500/30 bg-blue-500/10 px-2 py-1 font-mono text-[11px] text-blue-300">
              Role: {studioData.currentBroadcastRole}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('watch')}
              className="tactile-btn inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold text-blue-300"
            >
              <Tv className="h-3.5 w-3.5" />
              Audience View
            </button>
            <button
              type="button"
              onClick={() => setStudioLight((v) => !v)}
              className="tactile-btn inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold text-slate-200"
              title="Toggle Studio Dark / Light Theme"
            >
              {studioLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              {studioLight ? 'Dark Studio' : 'Light Studio'}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1460px] space-y-5 px-4 pt-5 sm:px-6">
        {/* 5 BROADCASTING MODES SELECTOR */}
        <div className="console-panel rounded-lg p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {MODE_LABELS.map((m) => {
              const active = session.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!canCap('switch_mode')}
                  onClick={() => void sendStudioControl({ action: 'switch_mode', mode: m.id })}
                  className={`rounded-md border p-2.5 text-left transition-all disabled:opacity-50 ${
                    active
                      ? 'border-blue-500 bg-blue-600/20 text-white'
                      : 'border-slate-800 bg-[#070B14] text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{m.label}</span>
                    {active && <CheckCircle2 className="h-3.5 w-3.5 text-blue-400" />}
                  </div>
                  <div className="mt-1 text-[10px] leading-snug text-slate-400">{m.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* PROMINENT 13 BROADCAST CONTROL DECK + EMERGENCY */}
        <div className="console-panel-double rounded-lg p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* 1. GO LIVE */}
            <button
              type="button"
              disabled={!canCap('go_live')}
              onClick={() => {
                setGoLiveTitle(session.title);
                setGoLiveMode(session.mode);
                void sendStudioControl({ action: 'preview' }, true);
                setGoLiveModalOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded px-4 py-2 text-xs font-bold transition-colors disabled:opacity-40 ${
                isOnAir ? 'bg-red-700 text-white' : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              GO LIVE
            </button>

            {/* 2. END BROADCAST */}
            <button
              type="button"
              disabled={!canCap('end_broadcast')}
              onClick={() => void sendStudioControl({ action: 'end_broadcast' })}
              className="inline-flex items-center gap-1.5 rounded bg-slate-800 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-900/50 disabled:opacity-40"
            >
              END BROADCAST
            </button>

            {/* 3. CAMERA ON/OFF */}
            <button
              type="button"
              disabled={!canCap('control_video')}
              onClick={() => void toggleCameraHardware()}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs font-semibold border ${
                session.cameraEnabled && cameraStream
                  ? 'border-emerald-500/60 bg-emerald-600/20 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              {session.cameraEnabled && cameraStream ? <Camera className="h-3.5 w-3.5" /> : <CameraOff className="h-3.5 w-3.5" />}
              CAMERA {session.cameraEnabled && cameraStream ? 'ON' : 'OFF'}
            </button>

            {/* 4. MICROPHONE ON/OFF */}
            <button
              type="button"
              disabled={!canCap('control_audio')}
              onClick={() => void toggleMicHardware()}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs font-semibold border ${
                session.micEnabled && micStream
                  ? 'border-emerald-500/60 bg-emerald-600/20 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              {session.micEnabled && micStream ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              MICROPHONE {session.micEnabled && micStream ? 'ON' : 'OFF'}
            </button>

            {/* 5. AUDIO ONLY */}
            <button
              type="button"
              onClick={() => void sendStudioControl({ action: 'switch_mode', mode: 'audio_only' })}
              className={`rounded px-3 py-2 text-xs font-semibold border ${
                session.mode === 'audio_only'
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              AUDIO ONLY
            </button>

            {/* 6. VIDEO MODE */}
            <button
              type="button"
              onClick={() => void sendStudioControl({ action: 'switch_mode', mode: 'live_video' })}
              className={`rounded px-3 py-2 text-xs font-semibold border ${
                session.mode === 'live_video' || session.mode === 'tv_show'
                  ? 'border-blue-500 bg-blue-600 text-white'
                  : 'border-slate-700 bg-slate-900 text-slate-300'
              }`}
            >
              VIDEO MODE
            </button>

            {/* 7. PREVIEW SCENE */}
            <button
              type="button"
              onClick={() => previewScene && void sendStudioControl({ action: 'set_preview_scene', sceneId: previewScene.id })}
              className="rounded border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300"
            >
              PREVIEW SCENE
            </button>

            {/* 8. SWITCH SCENE */}
            <button
              type="button"
              disabled={!canCap('switch_scenes')}
              onClick={() => previewScene && void executeSwitchScene(previewScene.id)}
              className="rounded bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500"
            >
              SWITCH SCENE → AIR
            </button>

            {/* 9. START RECORDING */}
            <button
              type="button"
              disabled={!canCap('record_broadcast')}
              onClick={() => void handleToggleRecording()}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-2 text-xs font-bold ${
                localRecordingActive ? 'bg-rose-600 text-white animate-pulse' : 'border border-slate-700 bg-slate-900 text-slate-200'
              }`}
            >
              <Disc className="h-3.5 w-3.5" />
              {localRecordingActive ? `STOP REC (${recordingElapsedSec}s)` : 'START RECORDING'}
            </button>

            {/* 10. PLAY COMMERCIAL */}
            <button
              type="button"
              onClick={() => {
                studioAudioMixer.triggerSoundboard('commercial_bed');
                void sendStudioControl({ action: 'play_commercial' });
              }}
              className="rounded border border-violet-500/40 bg-violet-600/20 px-3 py-2 text-xs font-semibold text-violet-200"
            >
              PLAY COMMERCIAL
            </button>

            {/* 11. START SEGMENT */}
            <button
              type="button"
              onClick={() =>
                activeRundownSegment
                  ? void sendStudioControl({
                      action: 'select_rundown_segment',
                      rundownSegmentId: activeRundownSegment.id,
                    })
                  : setStudioTab('segments')
              }
              className="rounded border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200"
            >
              START SEGMENT
            </button>

            {/* 12. TAKE A BREAK */}
            <button
              type="button"
              onClick={() => void sendStudioControl({ action: 'take_break' })}
              className="rounded border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-200"
            >
              TAKE A BREAK
            </button>

            {/* 13. RETURN LIVE */}
            <button
              type="button"
              onClick={() => void sendStudioControl({ action: 'return_live' })}
              className="rounded bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600"
            >
              RETURN LIVE
            </button>

            {/* EMERGENCY STANDBY */}
            {canCap('emergency_override') && (
              <button
                type="button"
                onClick={() => void sendStudioControl({ action: 'emergency_standby' })}
                className="ml-auto inline-flex items-center gap-1 rounded border border-red-500/60 bg-red-950 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-900"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                EMERGENCY STANDBY
              </button>
            )}
          </div>
        </div>

        {/* STUDIO SECTION TABS */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
          {(
            [
              { id: 'control', label: 'Live Control Room' },
              { id: 'countdowns', label: 'Countdown Show Builder' },
              { id: 'segments', label: 'Segment & Overlay Designer' },
              { id: 'media', label: 'Media Library & Licensing' },
              { id: 'schedule', label: 'Schedule, Rundowns & Failover' },
              { id: 'analytics', label: 'Analytics, Roles & Infra' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStudioTab(t.id)}
              className={`rounded-md px-4 py-2 text-xs font-semibold ${
                studioTab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#0C111D] text-slate-300 border border-slate-800 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* MAIN CONTROL ROOM TAB */}
        {studioTab === 'control' && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* LEFT + CENTER STUDIO CONSOLE (8 cols) */}
            <div className="space-y-5 xl:col-span-8">
              {/* DUAL MONITORS: PREVIEW (GREEN/AMBER) + LIVE PROGRAM (RED WHEN LIVE) */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Preview Monitor */}
                <div className="console-panel rounded-lg p-3">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-300">
                      <Eye className="h-3.5 w-3.5" />
                      PREVIEW · {previewScene?.name || 'Standby'}
                    </span>
                    <button
                      type="button"
                      onClick={() => previewScene && void executeSwitchScene(previewScene.id)}
                      className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Take to Air →
                    </button>
                  </div>
                  <div className="overflow-hidden rounded border border-amber-500/40 bg-black">
                    <canvas ref={previewCanvasRef} width={640} height={360} className="w-full h-auto block" />
                  </div>
                </div>

                {/* Live Program Monitor */}
                <div className="console-panel-double rounded-lg p-3">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono font-bold ${
                        isOnAir ? 'text-red-400' : 'text-blue-300'
                      }`}
                    >
                      <Monitor className="h-3.5 w-3.5" />
                      PROGRAM OUTPUT · {activeScene?.name || 'Main Stage'}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {session.videoQuality} · {session.mode.replace('_', ' ')}
                    </span>
                  </div>
                  <div
                    className={`overflow-hidden rounded border bg-black ${
                      isOnAir ? 'border-red-500 shadow-[0_0_24px_rgba(220,38,38,0.28)]' : 'border-blue-500/40'
                    }`}
                  >
                    <canvas ref={programCanvasRef} width={640} height={360} className="w-full h-auto block" />
                  </div>
                </div>
              </div>

              {/* CAMERA, MIC, SCREEN & BACKGROUND EFFECTS BAR */}
              <div className="console-panel rounded-lg p-4">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-white">
                    Camera, Hardware Inputs &amp; Virtual Set Effects
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleScreenShare()}
                      className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                        screenStream ? 'border-emerald-500 bg-emerald-600/20 text-emerald-300' : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      {screenStream ? 'Stop Screen Share' : 'Share Screen'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void sendStudioControl({ action: 'toggle_avatar', aiAvatarEnabled: !session.aiAvatarEnabled })}
                      className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                        session.aiAvatarEnabled
                          ? 'border-cyan-500 bg-cyan-600/20 text-cyan-200'
                          : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      {session.aiAvatarEnabled ? 'AI Avatar ON (Disclosed)' : 'AI Avatar OFF'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <label className="text-[11px] text-slate-300">
                    Camera Device
                    <select
                      value={selectedCameraId}
                      onChange={(e) => setSelectedCameraId(e.target.value)}
                      className="console-well mt-1 w-full rounded px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="">Default Webcam / USB</option>
                      {cameraDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] text-slate-300">
                    Microphone Input
                    <select
                      value={selectedMicId}
                      onChange={(e) => setSelectedMicId(e.target.value)}
                      className="console-well mt-1 w-full rounded px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="">Default Studio Mic</option>
                      {micDevices.map((d, idx) => (
                        <option key={d.deviceId || idx} value={d.deviceId}>
                          {d.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[11px] text-slate-300">
                    Background FX
                    <select
                      value={backgroundEffect}
                      onChange={(e) => setBackgroundEffect(e.target.value as typeof backgroundEffect)}
                      className="console-well mt-1 w-full rounded px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="none">Natural Camera</option>
                      <option value="blur">Studio Blur Filter</option>
                      <option value="dim_studio">Dimmed Broadcast Booth</option>
                      <option value="navy_virtual">Polo Navy TV Grade</option>
                    </select>
                  </label>
                  <label className="text-[11px] text-slate-300">
                    Output Stream Quality
                    <select
                      value={session.videoQuality}
                      onChange={(e) => void sendStudioControl({ action: 'update_meta', videoQuality: e.target.value })}
                      className="console-well mt-1 w-full rounded px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="1080p">1080p Full HD</option>
                      <option value="720p">720p HD</option>
                      <option value="480p">480p Low-Bandwidth</option>
                      <option value="audio">Audio Only</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* 15 OBS-STYLE SCENE SWITCHER & LAYER INSPECTOR */}
              <div className="console-panel rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-400" />
                    <span className="font-display text-xl font-bold text-white">
                      15 Preconfigured Scenes ({studioData.scenes.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={session.activeCountdownId || ''}
                      onChange={(e) =>
                        void sendStudioControl({
                          action: 'select_countdown',
                          countdownId: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="console-well rounded px-2 py-1 text-xs text-white"
                    >
                      {studioData.countdownShows.map((c) => (
                        <option key={c.id} value={c.id}>
                          Countdown: {c.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void sendStudioControl({ action: 'advance_countdown' })}
                      className="rounded bg-amber-500/20 border border-amber-500/40 px-2.5 py-1 text-xs font-semibold text-amber-300"
                    >
                      Next Rank ({activeCountdownEntry ? `#${activeCountdownEntry.position}` : 'Cue'})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {studioData.scenes.map((sc) => {
                    const isLiveSc = session.activeSceneId === sc.id;
                    const isPrevSc = previewScene?.id === sc.id;
                    return (
                      <div
                        key={sc.id}
                        className={`rounded border p-2 transition-colors ${
                          isLiveSc
                            ? 'border-red-500 bg-red-500/15'
                            : isPrevSc
                              ? 'border-amber-400 bg-amber-500/10'
                              : 'border-slate-800 bg-[#070B14]'
                        }`}
                      >
                        <div className="truncate text-xs font-bold text-white">{sc.name}</div>
                        <div className="mt-0.5 truncate text-[10px] text-slate-400">{sc.transitionType.toUpperCase()}</div>
                        <div className="mt-2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewSceneId(sc.id)}
                            className="flex-1 rounded bg-slate-800 py-1 text-[10px] font-semibold text-amber-300 hover:bg-slate-700"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => void executeSwitchScene(sc.id)}
                            className="flex-1 rounded bg-blue-600 py-1 text-[10px] font-bold text-white hover:bg-blue-500"
                          >
                            Air
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Layer Position / Crop / Opacity Inspector for Preview Scene */}
                {previewScene && editingSceneLayers.length > 0 && (
                  <div className="console-well rounded-md p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-200">
                        Scene Layer Editor · {previewScene.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => void saveSceneLayers()}
                        className="rounded bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white"
                      >
                        Save Layer Layout
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {editingSceneLayers.map((lay, idx) => (
                        <button
                          key={lay.id || idx}
                          type="button"
                          onClick={() => setSelectedLayerIdx(idx)}
                          className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                            selectedLayerIdx === idx
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-900 text-slate-300'
                          }`}
                        >
                          {lay.name}
                        </button>
                      ))}
                    </div>
                    {editingSceneLayers[selectedLayerIdx] && (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 text-[11px] text-slate-300">
                        <label>
                          X ({editingSceneLayers[selectedLayerIdx].x}%)
                          <input
                            type="range"
                            min={0}
                            max={90}
                            value={editingSceneLayers[selectedLayerIdx].x}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setEditingSceneLayers((prev) =>
                                prev.map((l, i) => (i === selectedLayerIdx ? { ...l, x: val } : l)),
                              );
                            }}
                            className="w-full accent-blue-500"
                          />
                        </label>
                        <label>
                          Y ({editingSceneLayers[selectedLayerIdx].y}%)
                          <input
                            type="range"
                            min={0}
                            max={90}
                            value={editingSceneLayers[selectedLayerIdx].y}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setEditingSceneLayers((prev) =>
                                prev.map((l, i) => (i === selectedLayerIdx ? { ...l, y: val } : l)),
                              );
                            }}
                            className="w-full accent-blue-500"
                          />
                        </label>
                        <label>
                          W ({editingSceneLayers[selectedLayerIdx].width}%)
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={editingSceneLayers[selectedLayerIdx].width}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setEditingSceneLayers((prev) =>
                                prev.map((l, i) => (i === selectedLayerIdx ? { ...l, width: val } : l)),
                              );
                            }}
                            className="w-full accent-blue-500"
                          />
                        </label>
                        <label>
                          H ({editingSceneLayers[selectedLayerIdx].height}%)
                          <input
                            type="range"
                            min={5}
                            max={100}
                            value={editingSceneLayers[selectedLayerIdx].height}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setEditingSceneLayers((prev) =>
                                prev.map((l, i) => (i === selectedLayerIdx ? { ...l, height: val } : l)),
                              );
                            }}
                            className="w-full accent-blue-500"
                          />
                        </label>
                        <label>
                          Opacity ({Math.round(editingSceneLayers[selectedLayerIdx].opacity * 100)}%)
                          <input
                            type="range"
                            min={10}
                            max={100}
                            value={Math.round(editingSceneLayers[selectedLayerIdx].opacity * 100)}
                            onChange={(e) => {
                              const val = Number(e.target.value) / 100;
                              setEditingSceneLayers((prev) =>
                                prev.map((l, i) => (i === selectedLayerIdx ? { ...l, opacity: val } : l)),
                              );
                            }}
                            className="w-full accent-blue-500"
                          />
                        </label>
                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingSceneLayers((prev) =>
                                prev.map((l, i) => (i === selectedLayerIdx ? { ...l, visible: !l.visible } : l)),
                              )
                            }
                            className="w-full rounded border border-slate-700 py-1.5 text-center font-semibold text-white"
                          >
                            {editingSceneLayers[selectedLayerIdx].visible ? 'Visible' : 'Hidden'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* AUDIO MIXER & DSP CONSOLE + SOUNDBOARD */}
              <div className="console-panel rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-emerald-400" />
                    <span className="font-display text-xl font-bold text-white">
                      Web Audio Multi-Bus Mixer &amp; Broadcast DSP
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                    <span className={audioTelemetry.clipping ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                      PEAK {audioTelemetry.peakDb} dBFS {audioTelemetry.clipping ? 'CLIP!' : ''}
                    </span>
                    <span className="text-slate-300">LUFS {audioTelemetry.lufsApprox}</span>
                    <span className="text-slate-400">LAT {audioTelemetry.latencyMs}ms</span>
                    {audioTelemetry.silenceDetectedSec >= 5 && (
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-300">
                        SILENCE {audioTelemetry.silenceDetectedSec}s
                      </span>
                    )}
                  </div>
                </div>

                {/* 5 Audio Bus Faders */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
                  {(
                    [
                      { key: 'micGain', muteKey: 'micMuted', label: 'Host Mic' },
                      { key: 'musicGain', muteKey: 'musicMuted', label: 'Music Deck' },
                      { key: 'videoDeckGain', muteKey: 'videoDeckMuted', label: 'Video Deck' },
                      { key: 'guestsGain', muteKey: 'guestsMuted', label: 'Guests' },
                      { key: 'sfxGain', muteKey: 'sfxMuted', label: 'Soundboard' },
                    ] as const
                  ).map((bus) => {
                    const gain = mixerConfig[bus.key];
                    const muted = mixerConfig[bus.muteKey];
                    return (
                      <div key={bus.key} className="console-well rounded p-2.5 text-center space-y-2">
                        <div className="text-[11px] font-bold text-white">{bus.label}</div>
                        <input
                          type="range"
                          min={0}
                          max={120}
                          value={Math.round(gain * 100)}
                          onChange={(e) =>
                            setMixerConfig((prev) => ({ ...prev, [bus.key]: Number(e.target.value) / 100 }))
                          }
                          className="w-full accent-blue-500"
                        />
                        <div className="font-mono text-[10px] text-slate-400">{Math.round(gain * 100)}%</div>
                        <button
                          type="button"
                          onClick={() =>
                            setMixerConfig((prev) => ({ ...prev, [bus.muteKey]: !muted }))
                          }
                          className={`w-full rounded py-1 text-[10px] font-bold ${
                            muted ? 'bg-red-600 text-white' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {muted ? 'MUTED' : 'LIVE BUS'}
                        </button>
                      </div>
                    );
                  })}

                  <div className="console-well rounded p-2.5 text-center space-y-2 border border-blue-500/30">
                    <div className="text-[11px] font-bold text-blue-300">Master Bus</div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(mixerConfig.masterGain * 100)}
                      onChange={(e) =>
                        setMixerConfig((prev) => ({ ...prev, masterGain: Number(e.target.value) / 100 }))
                      }
                      className="w-full accent-emerald-500"
                    />
                    <div className="font-mono text-[10px] text-emerald-300">
                      {Math.round(mixerConfig.masterGain * 100)}%
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMixerConfig((prev) => ({ ...prev, cueMonitorEnabled: !prev.cueMonitorEnabled }))
                      }
                      className="w-full rounded bg-slate-800 py-1 text-[10px] font-semibold text-white inline-flex items-center justify-center gap-1"
                    >
                      {mixerConfig.cueMonitorEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                      Cue Monitor
                    </button>
                  </div>
                </div>

                {/* DSP Controls + Crossfader + Soundboard */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="console-well rounded p-3 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { k: 'autoDuckingEnabled', label: 'Auto-Ducking' },
                          { k: 'compressorEnabled', label: 'Compressor' },
                          { k: 'limiterEnabled', label: 'Limiter' },
                          { k: 'noiseSuppression', label: 'Noise Gate' },
                          { k: 'monoMode', label: 'Mono Mix' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.k}
                          type="button"
                          onClick={() => setMixerConfig((p) => ({ ...p, [t.k]: !p[t.k] }))}
                          className={`rounded px-2 py-1 text-[10px] font-bold ${
                            mixerConfig[t.k] ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40' : 'bg-slate-900 text-slate-400'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <label className="block text-[11px] text-slate-300">
                      Deck Crossfader (Music ↔ Video Deck: {Math.round(mixerConfig.crossfade * 100)}%)
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(mixerConfig.crossfade * 100)}
                        onChange={(e) =>
                          setMixerConfig((p) => ({ ...p, crossfade: Number(e.target.value) / 100 }))
                        }
                        className="w-full accent-amber-400 mt-1"
                      />
                    </label>
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-slate-400">
                      <label>
                        Low EQ ({mixerConfig.eqLowDb}dB)
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={0.5}
                          value={mixerConfig.eqLowDb}
                          onChange={(e) => setMixerConfig((p) => ({ ...p, eqLowDb: Number(e.target.value) }))}
                          className="w-full"
                        />
                      </label>
                      <label>
                        Mid EQ ({mixerConfig.eqMidDb}dB)
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={0.5}
                          value={mixerConfig.eqMidDb}
                          onChange={(e) => setMixerConfig((p) => ({ ...p, eqMidDb: Number(e.target.value) }))}
                          className="w-full"
                        />
                      </label>
                      <label>
                        High EQ ({mixerConfig.eqHighDb}dB)
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={0.5}
                          value={mixerConfig.eqHighDb}
                          onChange={(e) => setMixerConfig((p) => ({ ...p, eqHighDb: Number(e.target.value) }))}
                          className="w-full"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Soundboard & Playback Decks */}
                  <div className="console-well rounded p-3 space-y-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                      Instant Soundboard &amp; Dual Playback Decks
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'station_id', label: 'Station ID Jingle' },
                          { id: 'countdown_sting', label: 'Countdown Sting' },
                          { id: 'applause', label: 'Studio Applause' },
                          { id: 'commercial_bed', label: 'Ad Break Bed' },
                          { id: 'airhorn', label: 'Airhorn Drop' },
                        ] as const
                      ).map((sfx) => (
                        <button
                          key={sfx.id}
                          type="button"
                          onClick={() => studioAudioMixer.triggerSoundboard(sfx.id)}
                          className="tactile-btn rounded px-2.5 py-1.5 text-[11px] font-semibold text-amber-300"
                        >
                          <Zap className="inline h-3 w-3 mr-1" />
                          {sfx.label}
                        </button>
                      ))}
                    </div>

                    {/* Music Deck Trigger + Video Deck Loader */}
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          if (isPlaying) togglePlayPause();
                          else if (activeStation) tuneStation(activeStation, true);
                        }}
                        className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white inline-flex items-center gap-1"
                      >
                        {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        Music Deck ({currentTrack?.title?.slice(0, 18) || 'Station Mix'})
                      </button>

                      <label className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1">
                        <Film className="h-3 w-3 text-violet-400" />
                        Load Video File
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const u = URL.createObjectURL(f);
                            setDeckVideoUrl(u);
                            showToast(`Loaded "${f.name}" into Video Playback Deck.`);
                          }}
                        />
                      </label>

                      {deckVideoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const v = deckVideoRef.current;
                            if (!v) return;
                            if (v.paused) void v.play();
                            else v.pause();
                          }}
                          className="rounded bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          {deckPlaying ? 'Pause Video Deck' : 'Play Video Deck'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* RECORDING + INSTANT REPLAY + ARCHIVE APPROVAL */}
              <div className="console-panel rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Disc className="h-4 w-4 text-rose-400" />
                    <span className="font-display text-xl font-bold text-white">
                      Show Recording, Instant Replay &amp; VOD Archive Gate
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={recordingType}
                      onChange={(e) => setRecordingType(e.target.value as typeof recordingType)}
                      className="console-well rounded px-2 py-1 text-xs text-white"
                    >
                      <option value="full_show">Full Show (Audio + Video)</option>
                      <option value="audio_only">Audio-Only Master</option>
                      <option value="video">Clean Video Feed</option>
                      <option value="segment">Segment Capture</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleInstantReplay}
                      className="tactile-btn rounded px-3 py-1 text-xs font-semibold text-amber-300"
                    >
                      <RotateCcw className="inline h-3 w-3 mr-1" />
                      Capture 30s Instant Replay
                    </button>
                    {replayPreviewUrl && (
                      <a
                        href={replayPreviewUrl}
                        download={`polo-energy-capture-${Date.now()}.webm`}
                        className="rounded bg-emerald-600 px-3 py-1 text-xs font-bold text-white"
                      >
                        Download Latest Capture
                      </a>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {studioData.recordings.slice(0, 6).map((rec) => (
                    <div
                      key={rec.id}
                      className="console-well flex items-center justify-between gap-2 rounded p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-white">{rec.title}</div>
                        <div className="text-[10px] text-slate-400">
                          {rec.recordingType} · {rec.durationSec}s · {rec.isPublishedVod ? 'LIVE VOD' : 'Private Archive'}
                        </div>
                      </div>
                      {canCap('publish_vod') && (
                        <button
                          type="button"
                          onClick={() => void handlePublishRecordingVod(rec, !rec.isPublishedVod)}
                          className={`rounded px-2.5 py-1 text-[10px] font-bold shrink-0 ${
                            rec.isPublishedVod
                              ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {rec.isPublishedVod ? 'Unpublish VOD' : 'Clear Rights & Publish VOD'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* REMOTE GUESTS GREEN ROOM + AUDIENCE MODERATION ROW */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Remote Guests & Invite Generator */}
                <div className="console-panel rounded-lg p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-cyan-400" />
                    <span className="font-display text-xl font-bold text-white">
                      Remote Guests &amp; Virtual Green Room
                    </span>
                  </div>
                  <form onSubmit={handleCreateGuestInvite} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newGuestName}
                      onChange={(e) => setNewGuestName(e.target.value)}
                      placeholder="Guest / Co-Host Name"
                      className="console-well flex-1 rounded px-2.5 py-1.5 text-xs text-white"
                      required
                    />
                    <select
                      value={newGuestRole}
                      onChange={(e) => setNewGuestRole(e.target.value as 'guest' | 'co_host')}
                      className="console-well rounded px-2 py-1.5 text-xs text-white"
                    >
                      <option value="guest">Guest</option>
                      <option value="co_host">Co-Host</option>
                    </select>
                    <button
                      type="submit"
                      className="tactile-btn-primary inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Invite
                    </button>
                  </form>

                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {studioData.guests.map((g) => (
                      <div key={g.id} className="console-well rounded p-2.5 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-white">{g.guestName}</span>{' '}
                            <span className="text-[10px] text-slate-400">({g.roleLabel})</span>
                          </div>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              g.status === 'on_air'
                                ? 'bg-red-600 text-white'
                                : g.status === 'waiting_room'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {g.status.toUpperCase()}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className={g.consentSigned ? 'text-emerald-400' : 'text-amber-400'}>
                            {g.consentSigned ? '✓ Consent Signed' : 'Awaiting Consent'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const url = `${window.location.origin}/?guestToken=${g.inviteToken}`;
                              void navigator.clipboard?.writeText(url);
                              showToast('Copied guest invite link!');
                            }}
                            className="ml-auto rounded bg-slate-800 px-2 py-0.5 text-blue-300 inline-flex items-center gap-1"
                          >
                            <ClipboardCopy className="h-3 w-3" />
                            Copy Link
                          </button>
                          {g.consentSigned && g.status !== 'on_air' && (
                            <button
                              type="button"
                              onClick={() => void handleGuestControl(g.id, { status: 'on_air' })}
                              className="rounded bg-emerald-600 px-2 py-0.5 font-bold text-white"
                            >
                              Admit On Air
                            </button>
                          )}
                          {g.status === 'on_air' && (
                            <button
                              type="button"
                              onClick={() => void handleGuestControl(g.id, { status: 'waiting_room' })}
                              className="rounded bg-amber-600 px-2 py-0.5 font-bold text-white"
                            >
                              Move to Green Room
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleGuestControl(g.id, { micMuted: !g.micMuted })}
                            className="rounded bg-slate-800 px-2 py-0.5 text-slate-200"
                          >
                            {g.micMuted ? 'Unmute Mic' : 'Mute Mic'}
                          </button>
                          {g.status !== 'removed' && (
                            <button
                              type="button"
                              onClick={() => void handleGuestControl(g.id, { status: 'removed' })}
                              className="rounded bg-rose-900/60 px-2 py-0.5 text-rose-200"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {studioData.guests.length === 0 && (
                      <div className="text-xs text-slate-400">No guests invited yet.</div>
                    )}
                  </div>
                </div>

                {/* Live Chat Moderation + Song Requests + Live Poll Launcher */}
                <div className="console-panel rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-blue-400" />
                      <span className="font-display text-xl font-bold text-white">
                        Live Chat Monitor, Polls &amp; Requests
                      </span>
                    </div>
                  </div>

                  {/* Quick Poll Launcher */}
                  <form onSubmit={handleLaunchPoll} className="console-well rounded p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-blue-300">Launch Live Audience Poll</div>
                    <input
                      type="text"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="Poll Question..."
                      className="w-full rounded bg-[#05080F] border border-slate-800 px-2 py-1 text-xs text-white"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        value={pollOpt1}
                        onChange={(e) => setPollOpt1(e.target.value)}
                        placeholder="Option 1"
                        className="rounded bg-[#05080F] border border-slate-800 px-2 py-1 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={pollOpt2}
                        onChange={(e) => setPollOpt2(e.target.value)}
                        placeholder="Option 2"
                        className="rounded bg-[#05080F] border border-slate-800 px-2 py-1 text-xs text-white"
                      />
                      <button type="submit" className="rounded bg-blue-600 text-[11px] font-bold text-white">
                        Launch Poll
                      </button>
                    </div>
                  </form>

                  {/* Chat Feed with Moderation */}
                  <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                    {studioData.chatMessages.slice(-15).map((m) => (
                      <div key={m.id} className="console-well flex items-center justify-between gap-2 rounded px-2.5 py-1.5 text-xs">
                        <div className="min-w-0">
                          <span className="font-bold text-blue-300">{m.authorName}: </span>
                          <span className={m.moderatedStatus === 'hidden' ? 'line-through text-slate-500' : 'text-slate-200'}>
                            {m.message}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 text-[10px]">
                          <button
                            type="button"
                            onClick={() => void handleModerateChat(m.id, 'pin')}
                            className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300"
                          >
                            Pin
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerateChat(m.id, 'delete', m.authorName)}
                            className="rounded bg-rose-900/60 px-1.5 py-0.5 text-rose-200"
                          >
                            Del
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={studioChatText}
                      onChange={(e) => setStudioChatText(e.target.value)}
                      placeholder="Send message to live chat or backstage..."
                      className="console-well flex-1 rounded px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSendStudioChat('chat')}
                      className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Public
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSendStudioChat('backstage')}
                      className="rounded bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-amber-300"
                    >
                      Backstage
                    </button>
                  </div>

                  {/* Pending Song Requests */}
                  {studioData.songRequests.length > 0 && (
                    <div className="border-t border-slate-800 pt-2">
                      <div className="text-[11px] font-bold text-slate-300 mb-1">
                        Audience Song Requests ({studioData.songRequests.filter((r) => r.status === 'pending').length} pending)
                      </div>
                      <div className="max-h-24 space-y-1 overflow-y-auto">
                        {studioData.songRequests.slice(0, 6).map((reqItem) => (
                          <div key={reqItem.id} className="flex items-center justify-between text-[11px] text-slate-300">
                            <span className="truncate">
                              "{reqItem.trackTitle}" — {reqItem.artistName} (by {reqItem.requesterName})
                            </span>
                            <span className="font-mono text-[10px] text-blue-300 ml-2">{reqItem.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* PRIVATE RIGHT RAIL: HOST TELEPROMPTER & PRIVATE OLLAMA QWEN3.5 EXECUTIVE PRODUCER (4 cols) */}
            <div className="xl:col-span-4 space-y-5">
              <PrivateAiProducerTeleprompter
                showTitle={session.title}
                stationName={activeStation?.name || 'AI Top 40 HIGH ENERGY'}
                mode={session.mode}
                hostName={session.hostName}
                activeSegment={activeRundownSegment}
                silenceSec={audioTelemetry.silenceDetectedSec}
                getAuthHeaders={getAuthHeaders}
                onToast={showToast}
              />

              {/* Quick Rundown Cues */}
              <div className="console-panel rounded-lg p-4 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-white">
                  Active Show Rundown Cues
                </div>
                {(studioData.rundowns[0]?.segments || []).map((seg) => {
                  const isAct = session.activeRundownSegmentId === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onClick={() =>
                        void sendStudioControl({
                          action: 'select_rundown_segment',
                          rundownId: seg.rundownId,
                          rundownSegmentId: seg.id,
                        })
                      }
                      className={`w-full rounded border p-2 text-left text-xs transition-colors ${
                        isAct
                          ? 'border-blue-500 bg-blue-600/20 text-white'
                          : 'border-slate-800 bg-[#070B14] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>{seg.sortOrder}. {seg.title}</span>
                        <span className="font-mono text-[10px] text-slate-400">{seg.durationSec}s</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {studioTab === 'countdowns' && (
          <CountdownBuilderPanel
            shows={studioData.countdownShows}
            activeCountdownId={session.activeCountdownId}
            activePosition={session.activeCountdownPosition}
            getAuthHeaders={getAuthHeaders}
            onRefresh={loadBootstrap}
            onLaunchLivePosition={async (showId, pos) => {
              await sendStudioControl({
                action: 'advance_countdown',
                countdownId: showId,
                countdownPosition: pos,
              });
              setStudioTab('control');
            }}
            onToast={showToast}
          />
        )}

        {studioTab === 'segments' && (
          <SegmentDesignerPanel
            templates={studioData.segmentTemplates}
            activeTemplateId={session.activeSegmentTemplateId}
            getAuthHeaders={getAuthHeaders}
            onRefresh={loadBootstrap}
            onApplyLiveTemplate={async (templateId) => {
              await sendStudioControl({
                action: 'set_segment_template',
                segmentTemplateId: templateId,
              });
            }}
            onToast={showToast}
          />
        )}

        {studioTab === 'media' && (
          <MediaLibraryPanel
            assets={studioData.mediaAssets}
            canApproveRights={canCap('approve_media_rights')}
            getAuthHeaders={getAuthHeaders}
            onRefresh={loadBootstrap}
            onCueAudio={(asset) => {
              if (!asset.rightsApproved) {
                showToast('Media asset requires rights clearance approval before airing.');
                return;
              }
              if (asset.fileUrl) {
                studioAudioMixer.playMusicDeckUrl(asset.fileUrl);
                showToast(`Queued "${asset.title}" on Music Deck!`);
              } else {
                studioAudioMixer.triggerSoundboard('station_id');
                showToast(`Triggered studio audio cue for "${asset.title}".`);
              }
            }}
            onToast={showToast}
          />
        )}

        {studioTab === 'schedule' && (
          <ScheduleFailoverPanel
            stations={data?.stations || []}
            schedules={studioData.schedules}
            rundowns={studioData.rundowns}
            activeRundownSegmentId={session.activeRundownSegmentId}
            getAuthHeaders={getAuthHeaders}
            onRefresh={loadBootstrap}
            onActivateRundownSegment={async (rundownId, seg) => {
              await sendStudioControl({
                action: 'select_rundown_segment',
                rundownId,
                rundownSegmentId: seg.id,
              });
              setStudioTab('control');
            }}
            onToast={showToast}
          />
        )}

        {studioTab === 'analytics' && (
          <AnalyticsRolesSettingsPanel
            analytics={studioData.analytics}
            incidents={studioData.incidents}
            roles={studioData.roles}
            infrastructure={studioData.infrastructure}
            canManageRoles={canCap('manage_roles')}
            canManageInfra={canCap('manage_infrastructure')}
            getAuthHeaders={getAuthHeaders}
            onRefresh={loadBootstrap}
            onToast={showToast}
          />
        )}
      </div>

      {/* MANDATORY PRE-GO-LIVE PREVIEW & CONFIRMATION GATE */}
      {goLiveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="console-panel-double w-full max-w-lg rounded-lg p-6 space-y-4 border border-emerald-500/40">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
              <Radio className="h-4 w-4" />
              Pre-Go-Live Broadcast Verification
            </div>
            <h2 className="font-display text-3xl font-bold text-white">
              Confirm Live Transmission to Audience
            </h2>
            <p className="text-xs leading-relaxed text-slate-300">
              Review your station channel, broadcast mode, show title, and hardware consent status before switching ON AIR.
            </p>

            <label className="block text-xs text-slate-300">
              Live Program Title
              <input
                type="text"
                value={goLiveTitle}
                onChange={(e) => setGoLiveTitle(e.target.value)}
                className="console-well mt-1 w-full rounded px-3 py-2 text-xs text-white"
              />
            </label>

            <label className="block text-xs text-slate-300">
              Broadcast Mode
              <select
                value={goLiveMode}
                onChange={(e) => setGoLiveMode(e.target.value as BroadcastMode)}
                className="console-well mt-1 w-full rounded px-3 py-2 text-xs text-white"
              >
                {MODE_LABELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="console-well rounded p-3 text-xs space-y-1">
              <div>
                <strong className="text-white">Active Scene:</strong>{' '}
                <span className="text-blue-300">{activeScene?.name || 'Default'}</span>
              </div>
              <div>
                <strong className="text-white">Camera Status:</strong>{' '}
                <span className={cameraStream ? 'text-emerald-400' : 'text-amber-300'}>
                  {cameraStream ? 'Active & Consented' : 'Off (Artwork / Visualizer Fallback Active)'}
                </span>
              </div>
              <div>
                <strong className="text-white">Microphone Status:</strong>{' '}
                <span className={micStream ? 'text-emerald-400' : 'text-slate-300'}>
                  {micStream ? 'Live Audio Input Connected' : 'Muted / Music & Video Decks Only'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setGoLiveModalOpen(false)}
                className="tactile-btn rounded px-4 py-2 text-xs font-semibold text-slate-300"
              >
                Cancel &amp; Stay in Preview
              </button>
              <button
                type="button"
                onClick={async () => {
                  await sendStudioControl({
                    action: 'go_live',
                    title: goLiveTitle.trim() || session.title,
                    mode: goLiveMode,
                  });
                  setGoLiveModalOpen(false);
                }}
                className="rounded bg-red-600 px-5 py-2 text-xs font-bold text-white hover:bg-red-500"
              >
                CONFIRM &amp; GO ON AIR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
