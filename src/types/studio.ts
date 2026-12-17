export type BroadcastMode =
  | 'audio_only'
  | 'live_video'
  | 'tv_show'
  | 'faceless'
  | 'automated';

export type BroadcastStatus =
  | 'idle'
  | 'preview'
  | 'live'
  | 'break'
  | 'standby'
  | 'ended';

export type TransitionType =
  | 'cut'
  | 'fade'
  | 'dissolve'
  | 'slide'
  | 'zoom'
  | 'branded';

export type BroadcastRoleKey =
  | 'station_owner'
  | 'station_admin'
  | 'executive_producer'
  | 'program_director'
  | 'music_director'
  | 'radio_dj'
  | 'tv_host'
  | 'video_producer'
  | 'audio_engineer'
  | 'guest'
  | 'advertiser'
  | 'chat_moderator'
  | 'listener'
  | 'viewer';

export type StudioCapability =
  | 'go_live'
  | 'end_broadcast'
  | 'switch_mode'
  | 'switch_scenes'
  | 'edit_scenes'
  | 'edit_segments'
  | 'control_audio'
  | 'control_video'
  | 'manage_countdowns'
  | 'manage_media'
  | 'approve_media_rights'
  | 'manage_schedule'
  | 'manage_guests'
  | 'record_broadcast'
  | 'publish_vod'
  | 'moderate_chat'
  | 'manage_polls'
  | 'use_ai_producer'
  | 'view_teleprompter'
  | 'view_analytics'
  | 'export_reports'
  | 'manage_roles'
  | 'manage_infrastructure'
  | 'emergency_override';

export interface SceneLayer {
  id: string;
  name: string;
  layerType:
    | 'camera'
    | 'guest_camera'
    | 'screen_share'
    | 'video_deck'
    | 'artwork'
    | 'visualizer'
    | 'ai_avatar'
    | 'countdown_card'
    | 'lower_third'
    | 'ticker'
    | 'clock'
    | 'logo'
    | 'chat_overlay'
    | 'poll_overlay'
    | 'background'
    | 'text_banner';
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  width: number; // percentage 1-100
  height: number; // percentage 1-100
  opacity: number; // 0-1
  cropTop: number; // 0-45%
  cropRight: number;
  cropBottom: number;
  cropLeft: number;
  visible: boolean;
  locked?: boolean;
  textContent?: string;
  accentColor?: string;
  imageUrl?: string;
  zIndex: number;
}

export interface BroadcastScene {
  id: number;
  name: string;
  slug: string;
  category: string;
  sceneType: string;
  description: string | null;
  backgroundUrl: string | null;
  backgroundColor: string;
  transitionType: TransitionType;
  transitionDurationMs: number;
  isPreset: boolean;
  layers: SceneLayer[];
  createdByUid?: string | null;
  createdAt?: string;
}

export type SegmentElementType =
  | 'background'
  | 'animated_text'
  | 'lower_third'
  | 'host_nameplate'
  | 'artist_card'
  | 'news_ticker'
  | 'scrolling_announcement'
  | 'sponsor_logo'
  | 'countdown_timer'
  | 'live_clock'
  | 'breaking_news'
  | 'audio_visualizer'
  | 'audience_comments'
  | 'poll_results'
  | 'upcoming_banner'
  | 'transparent_overlay';

export interface SegmentElement {
  id: string;
  type: SegmentElementType;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  subtext?: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
  opacity: number;
  animation: 'none' | 'slide_up' | 'fade_in' | 'marquee' | 'pulse';
  visible: boolean;
  imageUrl?: string;
}

export interface SegmentTemplate {
  id: number;
  name: string;
  templateType:
    | 'entertainment_news'
    | 'artist_interview'
    | 'countdown_show'
    | 'talk_show'
    | 'music_review'
    | 'awards_presentation'
    | 'new_release_premiere'
    | 'special_event'
    | string;
  description: string | null;
  backgroundColor: string;
  backgroundImageUrl: string | null;
  introAnimation: string;
  outroAnimation: string;
  isPreset: boolean;
  elements: SegmentElement[];
  createdByUid?: string | null;
  createdAt?: string;
}

export interface CountdownEntry {
  id: number;
  showId: number;
  position: number;
  prevPosition: number | null;
  weeksOnChart: number;
  isNewEntry: boolean;
  trackId: number | null;
  artistId: number | null;
  artistName: string;
  trackTitle: string;
  artworkUrl: string | null;
  photoUrl: string | null;
  videoUrl: string | null;
  audioPreviewUrl: string | null;
  bio: string | null;
  commentaryScript: string | null;
  commercialBreakAfter: boolean;
  votesCount: number;
  streamsScore: number;
}

export interface CountdownShow {
  id: number;
  title: string;
  showType: string;
  stationId: number | null;
  hostName: string;
  logoUrl: string | null;
  themeMusicUrl: string | null;
  introAnimation: string;
  closingCreditsText: string | null;
  rankingMode: 'manual' | 'votes' | 'streams' | 'weighted_hybrid' | string;
  voteWeightPercent: number;
  streamWeightPercent: number;
  status: 'draft' | 'ready' | 'on_air' | 'archived' | string;
  entries?: CountdownEntry[];
  createdByUid?: string | null;
  createdAt?: string;
}

export interface StudioMediaAsset {
  id: number;
  title: string;
  category:
    | 'music'
    | 'music_video'
    | 'jingle'
    | 'commercial'
    | 'show_intro'
    | 'sfx'
    | 'image'
    | 'animated_graphic'
    | 'artist_photo'
    | 'interview'
    | 'archived_broadcast'
    | 'branding'
    | 'video_bg'
    | 'countdown_graphic'
    | string;
  tags: string;
  folderName: string;
  fileUrl: string | null;
  mimeType: string | null;
  durationSec: number;
  isFavorite: boolean;
  usageCount: number;
  rightsApproved: boolean;
  licenseHolder: string | null;
  licenseNotes: string | null;
  uploadedByUid?: string | null;
  createdAt?: string;
}

export interface GuestInvite {
  id: number;
  sessionId: number | null;
  inviteToken: string;
  guestName: string;
  guestEmail: string | null;
  roleLabel: 'guest' | 'co_host' | string;
  status: 'invited' | 'waiting_room' | 'approved' | 'on_air' | 'removed' | 'left' | string;
  consentSigned: boolean;
  consentSignedAt: string | null;
  micMuted: boolean;
  cameraEnabled: boolean;
  gainLevel: number;
  onStageOrder: number;
  notes: string | null;
  createdAt?: string;
}

export interface RundownSegment {
  id: number;
  rundownId: number;
  title: string;
  segmentType: 'intro' | 'talk' | 'music' | 'countdown' | 'interview' | 'commercial' | 'outro' | string;
  durationSec: number;
  teleprompterScript: string | null;
  pronunciationNotes: string | null;
  interviewQuestionsJson: string;
  transitionType: TransitionType;
  countdownShowId: number | null;
  sceneId: number | null;
  segmentTemplateId: number | null;
  sortOrder: number;
  autoAdvance: boolean;
  status: 'pending' | 'active' | 'completed' | string;
}

export interface ShowRundown {
  id: number;
  stationId: number | null;
  scheduleId: number | null;
  title: string;
  hostName: string;
  status: 'draft' | 'active' | 'completed' | string;
  segments?: RundownSegment[];
  createdByUid?: string | null;
  createdAt?: string;
}

export interface BroadcastSession {
  id: number;
  stationId: number | null;
  title: string;
  hostUid: string | null;
  hostName: string;
  mode: BroadcastMode;
  status: BroadcastStatus;
  activeSceneId: number | null;
  previewSceneId: number | null;
  activeSegmentTemplateId: number | null;
  activeRundownId: number | null;
  activeRundownSegmentId: number | null;
  activeCountdownId: number | null;
  activeCountdownPosition: number | null;
  cameraEnabled: boolean;
  micEnabled: boolean;
  aiAvatarEnabled: boolean;
  isRecording: boolean;
  videoQuality: '1080p' | '720p' | '480p' | 'audio' | string;
  peakAudience: number;
  currentListeners: number;
  currentViewers: number;
  startedAt: string | null;
  endedAt: string | null;
  healthJson: string;
  configJson: string;
}

export interface BroadcastRecording {
  id: number;
  sessionId: number | null;
  stationId: number | null;
  title: string;
  recordingType: 'full_show' | 'audio_only' | 'video' | 'segment' | 'clip' | string;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  durationSec: number;
  chaptersJson: string;
  captionsText: string | null;
  rightsCleared: boolean;
  isPublishedVod: boolean;
  approvedByEmail: string | null;
  createdByUid?: string | null;
  createdAt: string;
}

export interface LiveChatMessage {
  id: number;
  stationId: number | null;
  sessionId: number | null;
  authorUid: string | null;
  authorName: string;
  authorRole: string;
  message: string;
  kind: 'chat' | 'reaction' | 'backstage' | 'system' | string;
  moderatedStatus: 'visible' | 'hidden' | 'deleted' | 'pinned' | string;
  createdAt: string;
}

export interface LivePollOption {
  id: string;
  label: string;
  votes: number;
}

export interface LivePoll {
  id: number;
  stationId: number | null;
  sessionId: number | null;
  question: string;
  options: LivePollOption[];
  status: 'active' | 'closed' | string;
  createdAt: string;
}

export interface SongRequestItem {
  id: number;
  stationId: number | null;
  requesterName: string;
  trackTitle: string;
  artistName: string;
  dedicationNote: string | null;
  status: 'pending' | 'queued' | 'played' | 'declined' | string;
  createdAt: string;
}

export interface BroadcastIncident {
  id: number;
  sessionId: number | null;
  incidentType: 'camera_drop' | 'video_fail' | 'mic_fail' | 'disconnect' | 'failover_activated' | 'rights_block' | string;
  severity: 'info' | 'warning' | 'critical' | string;
  summary: string;
  autoActionTaken: string;
  resolvedAt: string | null;
  createdAt: string;
}

export interface StudioInfrastructureSettings {
  rtmpIngestUrl: string;
  srtIngestUrl: string;
  hlsOutputBaseUrl: string;
  ffmpegProfile: string;
  objectStorageProvider: 'local_uploads' | 's3' | 'cloudflare_r2' | 'gcs';
  objectStorageBucket: string;
  cloudflareStreamAccountId: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  autoFailoverDelaySec: number;
  defaultBackupProgramTitle: string;
  requireMfaForAdmins: boolean;
  defaultStudioTheme: 'dark' | 'light';
  maxChatRatePerMinute: number;
}

export interface AudioMixerConfig {
  micGain: number;
  micMuted: boolean;
  musicGain: number;
  musicMuted: boolean;
  videoDeckGain: number;
  videoDeckMuted: boolean;
  guestsGain: number;
  guestsMuted: boolean;
  sfxGain: number;
  sfxMuted: boolean;
  masterGain: number;
  crossfade: number; // 0 (Music) to 1 (Video Deck)
  eqLowDb: number;
  eqMidDb: number;
  eqHighDb: number;
  compressorEnabled: boolean;
  limiterEnabled: boolean;
  autoDuckingEnabled: boolean;
  noiseSuppression: boolean;
  echoCancellation: boolean;
  autoGainControl: boolean;
  monoMode: boolean;
  cueMonitorEnabled: boolean;
}

export interface AudioTelemetry {
  peakDb: number;
  rmsDb: number;
  lufsApprox: number;
  clipping: boolean;
  latencyMs: number;
  silenceDetectedSec: number;
}
