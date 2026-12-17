import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  artists,
  broadcastRecordings,
  broadcastRolePermissions,
  broadcastScenes,
  broadcastSessions,
  countdownEntries,
  countdownShows,
  liveChatMessages,
  livePolls,
  rundownSegments,
  segmentTemplates,
  showRundowns,
  siteSettings,
  stations,
  studioMediaAssets,
  tracks,
} from './schema.ts';
import { DEFAULT_BROADCAST_ROLES } from '../lib/studioRbac.ts';
import type { SceneLayer, SegmentElement, StudioInfrastructureSettings } from '../types/studio.ts';

export const DEFAULT_STUDIO_INFRASTRUCTURE_SETTINGS: StudioInfrastructureSettings = {
  rtmpIngestUrl: 'rtmp://ingest.poloenergy.radio/live',
  srtIngestUrl: 'srt://ingest.poloenergy.radio:9000?mode=caller',
  hlsOutputBaseUrl: 'https://cdn.poloenergy.radio/hls',
  ffmpegProfile: '1080p60 H.264 High @ 6000kbps + AAC 192kbps Stereo (-14 LUFS)',
  objectStorageProvider: 'local_uploads',
  objectStorageBucket: 'polo-energy-broadcast-vault',
  cloudflareStreamAccountId: '',
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
  ollamaModel: process.env.OLLAMA_MODEL || 'qwen3.5',
  autoFailoverDelaySec: 8,
  defaultBackupProgramTitle: 'Polo Energy 24/7 Automated Global Rotation',
  requireMfaForAdmins: true,
  defaultStudioTheme: 'dark',
  maxChatRatePerMinute: 12,
};

function makePresetSceneLayers(
  preset:
    | 'main_radio_studio'
    | 'television_studio'
    | 'host_full_screen'
    | 'host_and_guest'
    | 'countdown_presentation'
    | 'music_video'
    | 'album_artwork'
    | 'artist_spotlight'
    | 'audio_visualizer'
    | 'commercial_break'
    | 'starting_soon'
    | 'be_right_back'
    | 'entertainment_news'
    | 'closing_credits'
    | 'emergency_standby',
): SceneLayer[] {
  const logoLayer: SceneLayer = {
    id: `${preset}-logo`,
    name: 'Station Bug Logo',
    layerType: 'logo',
    x: 84,
    y: 4,
    width: 13,
    height: 8,
    opacity: 0.92,
    cropTop: 0,
    cropRight: 0,
    cropBottom: 0,
    cropLeft: 0,
    visible: true,
    textContent: 'POLO ENERGY TV',
    accentColor: '#FACC15',
    zIndex: 9,
  };
  const tickerLayer: SceneLayer = {
    id: `${preset}-ticker`,
    name: 'Broadcast News Ticker',
    layerType: 'ticker',
    x: 0,
    y: 92,
    width: 100,
    height: 8,
    opacity: 0.96,
    cropTop: 0,
    cropRight: 0,
    cropBottom: 0,
    cropLeft: 0,
    visible: true,
    textContent:
      'POLO ENERGY GLOBAL BROADCAST NETWORK · LIVE FROM STUDIO A · SUBMIT TRACKS AT POLO1ENERGY@GMAIL.COM',
    accentColor: '#3B82F6',
    zIndex: 8,
  };
  const lowerThird: SceneLayer = {
    id: `${preset}-lower`,
    name: 'Lower Third Graphic',
    layerType: 'lower_third',
    x: 4,
    y: 74,
    width: 56,
    height: 14,
    opacity: 0.95,
    cropTop: 0,
    cropRight: 0,
    cropBottom: 0,
    cropLeft: 0,
    visible: true,
    textContent: 'Polo Energy Live Broadcast',
    accentColor: '#FACC15',
    zIndex: 7,
  };

  switch (preset) {
    case 'main_radio_studio':
      return [
        { id: 'bg', name: 'Studio Desk Canvas', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'art', name: 'Now Playing Artwork', layerType: 'artwork', x: 5, y: 14, width: 32, height: 54, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 3 },
        { id: 'viz', name: 'Live Master Visualizer', layerType: 'visualizer', x: 40, y: 24, width: 55, height: 42, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, accentColor: '#3B82F6', zIndex: 4 },
        lowerThird,
        tickerLayer,
        logoLayer,
      ];
    case 'television_studio':
      return [
        { id: 'cam', name: 'Host Main Camera', layerType: 'camera', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 2 },
        { id: 'art', name: 'Corner Track Card', layerType: 'artwork', x: 76, y: 14, width: 20, height: 24, opacity: 0.94, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 4 },
        { id: 'clock', name: 'Live Studio Clock', layerType: 'clock', x: 4, y: 4, width: 14, height: 7, opacity: 0.9, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 6 },
        lowerThird,
        tickerLayer,
        logoLayer,
      ];
    case 'host_full_screen':
      return [
        { id: 'cam', name: 'Host Full Camera', layerType: 'camera', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 2 },
        { ...lowerThird, textContent: 'Host Live On Air' },
        logoLayer,
      ];
    case 'host_and_guest':
      return [
        { id: 'bg', name: 'Split-Screen Virtual Set', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'cam', name: 'Host Camera (Left)', layerType: 'camera', x: 3, y: 12, width: 46, height: 68, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 3 },
        { id: 'guest', name: 'Remote Guest Stage (Right)', layerType: 'guest_camera', x: 51, y: 12, width: 46, height: 68, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 3 },
        { ...lowerThird, textContent: 'Live Interview · Polo Energy Studio' },
        tickerLayer,
        logoLayer,
      ];
    case 'countdown_presentation':
      return [
        { id: 'bg', name: 'Countdown Stage Backdrop', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'cd', name: 'Live Countdown Rank Card', layerType: 'countdown_card', x: 4, y: 10, width: 64, height: 74, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, accentColor: '#FACC15', zIndex: 4 },
        { id: 'cam', name: 'Host PiP Camera', layerType: 'camera', x: 70, y: 14, width: 26, height: 34, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 5 },
        { id: 'viz', name: 'Reactive Waveform', layerType: 'visualizer', x: 70, y: 52, width: 26, height: 28, opacity: 0.95, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, accentColor: '#FACC15', zIndex: 5 },
        tickerLayer,
        logoLayer,
      ];
    case 'music_video':
      return [
        { id: 'vid', name: 'Licensed Music Video Deck', layerType: 'video_deck', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 2 },
        { ...lowerThird, textContent: 'Official Music Video Premiere' },
        logoLayer,
      ];
    case 'album_artwork':
      return [
        { id: 'bg', name: 'Editorial Velvet Backdrop', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'art', name: 'High-Res Album Artwork', layerType: 'artwork', x: 28, y: 12, width: 44, height: 64, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 3 },
        { id: 'viz', name: 'Subtle Spectrum Bar', layerType: 'visualizer', x: 18, y: 78, width: 64, height: 10, opacity: 0.9, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 4 },
        tickerLayer,
        logoLayer,
      ];
    case 'artist_spotlight':
      return [
        { id: 'bg', name: 'Spotlight Virtual Backdrop', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'art', name: 'Artist Portrait / Feature', layerType: 'artwork', x: 6, y: 12, width: 38, height: 66, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 3 },
        { id: 'txt', name: 'Artist Biography & Stats', layerType: 'text_banner', x: 47, y: 14, width: 47, height: 42, opacity: 0.95, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, textContent: 'ARTIST SPOTLIGHT · EXCLUSIVE NETWORK FEATURE', accentColor: '#A855F7', zIndex: 4 },
        { id: 'viz', name: 'Audio Spectrum', layerType: 'visualizer', x: 47, y: 60, width: 47, height: 18, opacity: 0.95, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 4 },
        tickerLayer,
        logoLayer,
      ];
    case 'audio_visualizer':
      return [
        { id: 'bg', name: 'Dark Audio Canvas', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'viz', name: 'Full-Width Studio Visualizer', layerType: 'visualizer', x: 4, y: 18, width: 92, height: 54, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, accentColor: '#3B82F6', zIndex: 3 },
        { id: 'ava', name: 'AI Presenter Avatar (Disclosed)', layerType: 'ai_avatar', x: 78, y: 54, width: 18, height: 24, opacity: 0.92, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: false, textContent: 'AI Virtual Presenter', zIndex: 5 },
        lowerThird,
        tickerLayer,
        logoLayer,
      ];
    case 'commercial_break':
      return [
        { id: 'bg', name: 'Sponsor Slate Backdrop', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'vid', name: 'Commercial Video Deck', layerType: 'video_deck', x: 8, y: 12, width: 84, height: 68, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 3 },
        { id: 'txt', name: 'Commercial Slate Banner', layerType: 'text_banner', x: 10, y: 82, width: 80, height: 9, opacity: 0.95, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, textContent: 'COMMERCIAL BREAK · POLO ENERGY SPONSOR SPOTLIGHT', accentColor: '#FACC15', zIndex: 6 },
        logoLayer,
      ];
    case 'starting_soon':
      return [
        { id: 'bg', name: 'Countdown Opener Canvas', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'txt', name: 'Starting Soon Slate', layerType: 'text_banner', x: 12, y: 26, width: 76, height: 34, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, textContent: 'BROADCAST STARTING SOON · TUNING GLOBAL CHANNELS', accentColor: '#3B82F6', zIndex: 4 },
        { id: 'viz', name: 'Ambient Pre-Show Meter', layerType: 'visualizer', x: 20, y: 66, width: 60, height: 16, opacity: 0.85, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 4 },
        logoLayer,
      ];
    case 'be_right_back':
      return [
        { id: 'bg', name: 'Intermission Slate', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'txt', name: 'BRB Notice', layerType: 'text_banner', x: 14, y: 30, width: 72, height: 30, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, textContent: 'BE RIGHT BACK · AUDIO STREAM CONTINUES LIVE', accentColor: '#F59E0B', zIndex: 4 },
        { id: 'viz', name: 'Station Music Visualizer', layerType: 'visualizer', x: 22, y: 64, width: 56, height: 16, opacity: 0.9, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 4 },
        tickerLayer,
        logoLayer,
      ];
    case 'entertainment_news':
      return [
        { id: 'cam', name: 'Anchor Desk Camera', layerType: 'camera', x: 4, y: 10, width: 56, height: 70, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 3 },
        { id: 'art', name: 'Over-the-Shoulder Story Graphic', layerType: 'artwork', x: 63, y: 12, width: 33, height: 46, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 4 },
        { id: 'poll', name: 'Audience Poll Widget', layerType: 'poll_overlay', x: 63, y: 61, width: 33, height: 22, opacity: 0.95, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 5 },
        { ...lowerThird, textContent: 'POLO ENERGY ENTERTAINMENT DESK · BREAKING MUSIC NEWS' },
        tickerLayer,
        logoLayer,
      ];
    case 'closing_credits':
      return [
        { id: 'bg', name: 'Closing Credits Backdrop', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'txt', name: 'Credits Roll', layerType: 'text_banner', x: 14, y: 18, width: 72, height: 60, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, textContent: 'THANKS FOR WATCHING · PRODUCED BY POLO ENERGY PUBLISHING GROUP', accentColor: '#FACC15', zIndex: 4 },
        logoLayer,
      ];
    case 'emergency_standby':
      return [
        { id: 'bg', name: 'Standby Failover Slate', layerType: 'background', x: 0, y: 0, width: 100, height: 100, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, zIndex: 1 },
        { id: 'txt', name: 'Emergency Notice', layerType: 'text_banner', x: 10, y: 24, width: 80, height: 34, opacity: 1, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, textContent: 'AUTOMATED STANDBY PROGRAM ACTIVE · POLO ENERGY NETWORK', accentColor: '#DC2626', zIndex: 5 },
        { id: 'viz', name: 'Standby Audio Confirmation', layerType: 'visualizer', x: 18, y: 64, width: 64, height: 18, opacity: 0.9, cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0, visible: true, accentColor: '#DC2626', zIndex: 4 },
        logoLayer,
      ];
  }
}

export async function ensureStudioTablesSeeded(): Promise<void> {
  // 1. Seed 14 Broadcast Role Permissions
  const roleCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(broadcastRolePermissions);
  if ((roleCount[0]?.count ?? 0) === 0) {
    await db
      .insert(broadcastRolePermissions)
      .values(
        DEFAULT_BROADCAST_ROLES.map((r) => ({
          roleKey: r.roleKey,
          label: r.label,
          tier: r.tier,
          description: r.description,
          capabilitiesJson: JSON.stringify(r.capabilities),
        })),
      )
      .onConflictDoNothing();
  }

  // 2. Seed Studio Infrastructure Settings inside site_settings
  const studioSettingExisting = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(siteSettings)
    .where(sql`setting_key = 'studio_infrastructure'`);
  if ((studioSettingExisting[0]?.count ?? 0) === 0) {
    await db
      .insert(siteSettings)
      .values({
        settingKey: 'studio_infrastructure',
        configJson: JSON.stringify(DEFAULT_STUDIO_INFRASTRUCTURE_SETTINGS),
        updatedByEmail: 'polo1energy@gmail.com',
      })
      .onConflictDoNothing();
  }

  // 3. Seed 15 Preconfigured OBS-Style Scenes
  const sceneCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(broadcastScenes);
  let seededScenes: { id: number; slug: string }[] = [];
  if ((sceneCount[0]?.count ?? 0) === 0) {
    seededScenes = await db
      .insert(broadcastScenes)
      .values([
        {
          name: 'Main Radio Studio',
          slug: 'main-radio-studio',
          category: 'studio',
          sceneType: 'radio',
          description: 'Flagship audio radio desk with album artwork, real-time FFT spectrum, lower third, and news ticker.',
          backgroundColor: '#070B14',
          transitionType: 'fade',
          transitionDurationMs: 400,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('main_radio_studio')),
        },
        {
          name: 'Television Studio',
          slug: 'television-studio',
          category: 'studio',
          sceneType: 'tv',
          description: 'Full-frame live TV broadcast camera with studio clock, corner artwork card, lower third, and live ticker.',
          backgroundColor: '#060911',
          transitionType: 'dissolve',
          transitionDurationMs: 500,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('television_studio')),
        },
        {
          name: 'Host Full Screen',
          slug: 'host-full-screen',
          category: 'studio',
          sceneType: 'tv',
          description: 'Uninterrupted single-camera presenter close-up with minimal lower third and network bug.',
          backgroundColor: '#05070C',
          transitionType: 'cut',
          transitionDurationMs: 150,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('host_full_screen')),
        },
        {
          name: 'Host & Guest',
          slug: 'host-and-guest',
          category: 'show',
          sceneType: 'interview',
          description: 'Side-by-side split-screen interview stage pairing local host camera with remote WebRTC guest stream.',
          backgroundColor: '#0A101E',
          transitionType: 'slide',
          transitionDurationMs: 500,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('host_and_guest')),
        },
        {
          name: 'Countdown Presentation',
          slug: 'countdown-presentation',
          category: 'show',
          sceneType: 'countdown',
          description: 'Television countdown layout driving live rank position, artist photo, chart movement, and host PiP.',
          backgroundColor: '#120E04',
          transitionType: 'branded',
          transitionDurationMs: 600,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('countdown_presentation')),
        },
        {
          name: 'Music Video',
          slug: 'music-video',
          category: 'performance',
          sceneType: 'video',
          description: 'Full-screen licensed music video playback deck with lower-third track identification.',
          backgroundColor: '#04060A',
          transitionType: 'fade',
          transitionDurationMs: 450,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('music_video')),
        },
        {
          name: 'Album Artwork',
          slug: 'album-artwork',
          category: 'performance',
          sceneType: 'faceless',
          description: 'Editorial showcase displaying centered high-resolution release cover and subtle low-profile spectrum.',
          backgroundColor: '#090C14',
          transitionType: 'dissolve',
          transitionDurationMs: 500,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('album_artwork')),
        },
        {
          name: 'Artist Spotlight',
          slug: 'artist-spotlight',
          category: 'show',
          sceneType: 'spotlight',
          description: 'Dedicated artist biography panel alongside portrait artwork and reactive broadcast waveform.',
          backgroundColor: '#0D091A',
          transitionType: 'zoom',
          transitionDurationMs: 550,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('artist_spotlight')),
        },
        {
          name: 'Audio Visualizer',
          slug: 'audio-visualizer',
          category: 'performance',
          sceneType: 'faceless',
          description: 'Faceless live visualizer canvas with optional disclosed AI virtual presenter avatar overlay.',
          backgroundColor: '#060A15',
          transitionType: 'fade',
          transitionDurationMs: 400,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('audio_visualizer')),
        },
        {
          name: 'Commercial Break',
          slug: 'commercial-break',
          category: 'transition',
          sceneType: 'commercial',
          description: 'Sponsor spot playback frame with commercial disclosure slate and automated ad cue.',
          backgroundColor: '#110D05',
          transitionType: 'branded',
          transitionDurationMs: 400,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('commercial_break')),
        },
        {
          name: 'Starting Soon',
          slug: 'starting-soon',
          category: 'transition',
          sceneType: 'standby',
          description: 'Pre-show countdown opener slate with ambient studio audio meter.',
          backgroundColor: '#081020',
          transitionType: 'fade',
          transitionDurationMs: 600,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('starting_soon')),
        },
        {
          name: 'Be Right Back',
          slug: 'be-right-back',
          category: 'transition',
          sceneType: 'standby',
          description: 'Mid-show intermission screen keeping continuous station audio live while camera resets.',
          backgroundColor: '#130F08',
          transitionType: 'fade',
          transitionDurationMs: 450,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('be_right_back')),
        },
        {
          name: 'Entertainment News',
          slug: 'entertainment-news',
          category: 'show',
          sceneType: 'news',
          description: 'TV newsroom layout with over-the-shoulder story card, live audience poll widget, and scrolling ticker.',
          backgroundColor: '#091224',
          transitionType: 'slide',
          transitionDurationMs: 450,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('entertainment_news')),
        },
        {
          name: 'Show Closing Credits',
          slug: 'show-closing-credits',
          category: 'transition',
          sceneType: 'credits',
          description: 'End-of-broadcast credits roll with Polo Energy Publishing Group network attribution.',
          backgroundColor: '#05070D',
          transitionType: 'fade',
          transitionDurationMs: 800,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('closing_credits')),
        },
        {
          name: 'Emergency Standby',
          slug: 'emergency-standby',
          category: 'transition',
          sceneType: 'emergency',
          description: 'Automated failover standby slate protecting audience continuity during signal drop or override.',
          backgroundColor: '#1A0709',
          transitionType: 'cut',
          transitionDurationMs: 100,
          isPreset: true,
          layersJson: JSON.stringify(makePresetSceneLayers('emergency_standby')),
        },
      ])
      .returning({ id: broadcastScenes.id, slug: broadcastScenes.slug });
  } else {
    seededScenes = await db.select({ id: broadcastScenes.id, slug: broadcastScenes.slug }).from(broadcastScenes);
  }

  const sceneBySlug = new Map(seededScenes.map((s) => [s.slug, s.id]));

  // 4. Seed 8 Starter Segment & Overlay Templates
  const segCount = await db.select({ count: sql<number>`count(*)::int` }).from(segmentTemplates);
  let seededSegments: { id: number; templateType: string }[] = [];
  if ((segCount[0]?.count ?? 0) === 0) {
    const makeEl = (
      id: string,
      type: SegmentElement['type'],
      label: string,
      x: number,
      y: number,
      width: number,
      height: number,
      text: string,
      accentColor = '#3B82F6',
      bgColor = '#0F172A',
    ): SegmentElement => ({
      id,
      type,
      label,
      x,
      y,
      width,
      height,
      text,
      bgColor,
      textColor: '#F8FAFC',
      accentColor,
      opacity: 0.94,
      animation: 'slide_up',
      visible: true,
    });

    seededSegments = await db
      .insert(segmentTemplates)
      .values([
        {
          name: 'Entertainment News Desk',
          templateType: 'entertainment_news',
          description: 'Breaking music headlines, live clock, anchor nameplate, and bottom news ticker.',
          backgroundColor: '#0A1224',
          introAnimation: 'slide_up',
          outroAnimation: 'fade_out',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('bn', 'breaking_news', 'Breaking Banner', 3, 6, 42, 10, 'BREAKING MUSIC NEWS', '#DC2626', '#7F1D1D'),
            makeEl('clk', 'live_clock', 'Studio Clock', 80, 6, 16, 8, 'LIVE UTC', '#3B82F6'),
            makeEl('hp', 'host_nameplate', 'Host Nameplate', 4, 72, 34, 12, 'HOST · POLO ENERGY DESK', '#FACC15'),
            makeEl('tk', 'news_ticker', 'News Ticker', 0, 90, 100, 10, 'AI TOP 40 VOTING OPEN NOW · POLO ENERGY GLOBAL SYNDICATION', '#2563EB'),
          ]),
        },
        {
          name: 'Artist Interview Stage',
          templateType: 'artist_interview',
          description: 'Dual nameplate layout with artist bio card, poll results, and live audience comments.',
          backgroundColor: '#0B1020',
          introAnimation: 'fade_in',
          outroAnimation: 'fade_out',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('lt', 'lower_third', 'Interview Topic', 4, 73, 52, 13, 'IN CONVERSATION · BEHIND THE RECORD', '#8B5CF6'),
            makeEl('ac', 'artist_card', 'Artist Profile Card', 70, 14, 26, 28, 'FEATURED RECORDING ARTIST', '#A855F7'),
            makeEl('cm', 'audience_comments', 'Pinned Fan Question', 70, 46, 26, 22, 'AUDIENCE Q&A LIVE', '#3B82F6'),
          ]),
        },
        {
          name: 'Countdown Show Graphics',
          templateType: 'countdown_show',
          description: 'High-energy gold countdown banner with rank timer, sponsor bug, and chart ticker.',
          backgroundColor: '#191204',
          introAnimation: 'kinetic_gold',
          outroAnimation: 'slide_down',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('tm', 'countdown_timer', 'Chart Position Tag', 4, 8, 28, 12, 'AI TOP 40 COUNTDOWN', '#FACC15', '#422006'),
            makeEl('sp', 'sponsor_logo', 'Sponsor Logo Bug', 74, 8, 22, 10, 'POLO ENERGY PUBLISHING', '#FACC15'),
            makeEl('vz', 'audio_visualizer', 'Chart Reactive Bars', 4, 76, 92, 12, 'LIVE AUDIO SPECTRUM', '#FACC15'),
          ]),
        },
        {
          name: 'Late Night Talk Show',
          templateType: 'talk_show',
          description: 'Sleek editorial lower thirds, upcoming segment banner, and live poll overlay.',
          backgroundColor: '#090D16',
          introAnimation: 'fade_in',
          outroAnimation: 'fade_out',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('hp', 'host_nameplate', 'Show Host Plate', 5, 74, 40, 12, 'THE POLO ENERGY SESSIONS', '#3B82F6'),
            makeEl('up', 'upcoming_banner', 'Coming Up Next', 62, 12, 34, 14, 'NEXT: LIVE LISTENER CALL-IN & POLLS', '#0EA5E9'),
            makeEl('pl', 'poll_results', 'Live Audience Poll', 62, 30, 34, 24, 'LIVE POLL IN PROGRESS', '#3B82F6'),
          ]),
        },
        {
          name: 'Music Review & Critique',
          templateType: 'music_review',
          description: 'Listening critique panel displaying track info card, BPM/key metadata, and comments.',
          backgroundColor: '#0E1422',
          introAnimation: 'slide_up',
          outroAnimation: 'fade_out',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('ac', 'artist_card', 'Track Evaluation Card', 5, 14, 34, 34, 'STUDIO CRITIQUE · MASTERING & MIX', '#10B981'),
            makeEl('vz', 'audio_visualizer', 'Frequency Spectrum', 5, 52, 34, 20, 'TRUE PEAK / LUFS ANALYSIS', '#10B981'),
            makeEl('lt', 'lower_third', 'Reviewer Lower Third', 5, 78, 56, 12, 'A&R REVIEW SESSION', '#10B981'),
          ]),
        },
        {
          name: 'Awards Presentation',
          templateType: 'awards_presentation',
          description: 'Prestigious metallic slate for Listener Choice Awards & Artist of the Month ceremonies.',
          backgroundColor: '#140F0A',
          introAnimation: 'fade_in',
          outroAnimation: 'fade_out',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('at', 'animated_text', 'Ceremony Title', 16, 10, 68, 14, 'POLO ENERGY GLOBAL MUSIC AWARDS', '#FACC15', '#271A06'),
            makeEl('lt', 'lower_third', 'Winner / Nominee Slate', 14, 72, 72, 14, 'OFFICIAL NETWORK HONOREE', '#FACC15'),
          ]),
        },
        {
          name: 'New Release Premiere',
          templateType: 'new_release_premiere',
          description: 'World-premiere countdown timer, artwork spotlight, and fan reactions feed.',
          backgroundColor: '#0A0E1B',
          introAnimation: 'zoom_in',
          outroAnimation: 'fade_out',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('bn', 'breaking_news', 'World Premiere Tag', 4, 8, 36, 10, 'WORLD PREMIERE EXCLUSIVE', '#8B5CF6', '#2E1065'),
            makeEl('sa', 'scrolling_announcement', 'Premiere Marquee', 0, 88, 100, 10, 'FIRST LISTEN WORLDWIDE ON POLO ENERGY AI RADIO & TV', '#8B5CF6'),
          ]),
        },
        {
          name: 'Special Event Broadcast',
          templateType: 'special_event',
          description: 'Festival & multi-guest takeover overlay pack with live clock, sponsor bug, and transparent frame.',
          backgroundColor: '#070B14',
          introAnimation: 'slide_up',
          outroAnimation: 'fade_out',
          isPreset: true,
          elementsJson: JSON.stringify([
            makeEl('ov', 'transparent_overlay', 'Event Frame Overlay', 2, 2, 96, 96, 'SPECIAL NETWORK BROADCAST', '#0EA5E9'),
            makeEl('clk', 'live_clock', 'Event Clock', 80, 6, 16, 8, 'ON AIR', '#0EA5E9'),
            makeEl('sp', 'sponsor_logo', 'Event Partner', 5, 6, 26, 9, 'POLO ENERGY LIVE', '#0EA5E9'),
          ]),
        },
      ])
      .returning({ id: segmentTemplates.id, templateType: segmentTemplates.templateType });
  } else {
    seededSegments = await db
      .select({ id: segmentTemplates.id, templateType: segmentTemplates.templateType })
      .from(segmentTemplates);
  }

  // 5. Seed Sample Countdown Shows backed by real artists & tracks
  const existingStations = await db.select().from(stations).limit(20);
  const existingTracks = await db.select().from(tracks).limit(20);
  const existingArtists = await db.select().from(artists).limit(20);
  const top40StationId = existingStations.find((s) => s.slug === 'ai-top-40')?.id ?? existingStations[0]?.id ?? null;

  const cdCount = await db.select({ count: sql<number>`count(*)::int` }).from(countdownShows);
  let primaryCountdownId: number | null = null;
  if ((cdCount[0]?.count ?? 0) === 0 && existingTracks.length > 0) {
    const insertedShows = await db
      .insert(countdownShows)
      .values([
        {
          title: 'Polo Energy Global Top 10 Countdown',
          showType: 'Top 10 Countdown',
          stationId: top40StationId,
          hostName: 'Polo Energy Live Host',
          introAnimation: 'kinetic_gold',
          closingCreditsText: 'Produced by Polo Energy Publishing Group · Vote live weekly on Watch Live & Charts.',
          rankingMode: 'weighted_hybrid',
          voteWeightPercent: 50,
          streamWeightPercent: 50,
          status: 'ready',
        },
        {
          title: 'AI Music High Energy Top 40 Preview',
          showType: 'AI Music Countdown',
          stationId: top40StationId,
          hostName: 'Kairo Vance',
          introAnimation: 'neon_pulse',
          closingCreditsText: 'Polo Energy Global AI Music Network.',
          rankingMode: 'weighted_hybrid',
          voteWeightPercent: 40,
          streamWeightPercent: 60,
          status: 'ready',
        },
      ])
      .returning({ id: countdownShows.id });

    primaryCountdownId = insertedShows[0]?.id ?? null;
    if (primaryCountdownId) {
      const artistById = new Map(existingArtists.map((a) => [a.id, a]));
      const entries = existingTracks.slice(0, 10).map((t, idx) => {
        const artistObj = t.artistId ? artistById.get(t.artistId) : undefined;
        return {
          showId: primaryCountdownId!,
          position: 10 - idx,
          prevPosition: idx === 0 ? null : Math.min(10, 10 - idx + (idx % 2 === 0 ? 1 : -1)),
          weeksOnChart: (idx % 6) + 1,
          isNewEntry: idx === 0,
          trackId: t.id,
          artistId: t.artistId ?? null,
          artistName: t.artistName,
          trackTitle: t.title,
          artworkUrl: t.artworkUrl || artistObj?.avatarUrl || null,
          photoUrl: artistObj?.avatarUrl || t.artworkUrl || null,
          videoUrl: null,
          audioPreviewUrl: t.audioUrl || null,
          bio: artistObj?.bio || `${t.artistName} — ${t.genre} creator broadcasting globally on Polo Energy.`,
          commentaryScript: `Checking in at #${10 - idx} on the Polo Energy Global Countdown: "${t.title}" by ${t.artistName}. Produced at ${t.bpm} BPM in ${t.musicalKey}.`,
          commercialBreakAfter: (10 - idx) === 5,
          votesCount: Math.max(12, 180 - (9 - idx) * 14),
          streamsScore: t.playsCount,
        };
      });
      await db.insert(countdownEntries).values(entries);
    }
  } else {
    const firstCd = await db.select({ id: countdownShows.id }).from(countdownShows).limit(1);
    primaryCountdownId = firstCd[0]?.id ?? null;
  }

  // 6. Seed Centralized Media Library & Soundboard Assets (cleared & pending licensing)
  const mediaCount = await db.select({ count: sql<number>`count(*)::int` }).from(studioMediaAssets);
  if ((mediaCount[0]?.count ?? 0) === 0) {
    await db.insert(studioMediaAssets).values([
      {
        title: 'Polo Energy Network ID Jingle — Prime Drop',
        category: 'jingle',
        tags: 'jingle,station-id,intro',
        folderName: 'Station IDs & Jingles',
        fileUrl: null,
        mimeType: 'audio/wav',
        durationSec: 6,
        isFavorite: true,
        rightsApproved: true,
        licenseHolder: 'Polo Energy Publishing Group',
        licenseNotes: 'Cleared 100% network proprietary stinger.',
      },
      {
        title: 'Countdown Drum Roll & Brass Sting',
        category: 'sfx',
        tags: 'countdown,sting,sfx',
        folderName: 'Soundboard SFX',
        fileUrl: null,
        mimeType: 'audio/wav',
        durationSec: 4,
        isFavorite: true,
        rightsApproved: true,
        licenseHolder: 'Polo Energy Publishing Group',
        licenseNotes: 'Cleared broadcast studio sound effect.',
      },
      {
        title: 'Audience Applause & Arena Swell',
        category: 'sfx',
        tags: 'applause,crowd,awards',
        folderName: 'Soundboard SFX',
        fileUrl: null,
        mimeType: 'audio/wav',
        durationSec: 5,
        isFavorite: false,
        rightsApproved: true,
        licenseHolder: 'Polo Energy Publishing Group',
        licenseNotes: 'Cleared live studio bed.',
      },
      {
        title: 'AI Top 40 Sponsor Spot — Global Submit Promo',
        category: 'commercial',
        tags: 'commercial,promo,sponsor',
        folderName: 'Approved Commercials',
        fileUrl: null,
        mimeType: 'audio/mpeg',
        durationSec: 20,
        isFavorite: true,
        rightsApproved: true,
        licenseHolder: 'Polo Energy Publishing Group',
        licenseNotes: 'Cleared station sponsor spot.',
      },
      {
        title: 'Broadcast Studio 4K Control Room Backdrop',
        category: 'video_bg',
        tags: 'background,studio,4k',
        folderName: 'Studio Visuals',
        fileUrl: '/src/assets/images/hero_broadcast_studio_1795842091073.jpg',
        mimeType: 'image/jpeg',
        durationSec: 60,
        isFavorite: true,
        rightsApproved: true,
        licenseHolder: 'Polo Energy Publishing Group',
        licenseNotes: 'Cleared internal broadcast set visual.',
      },
      {
        title: 'Electronic Prism Animated Motion Canvas',
        category: 'animated_graphic',
        tags: 'electronic,prism,overlay',
        folderName: 'Show Graphics',
        fileUrl: '/src/assets/images/station_electronic_prism_1795842092693.jpg',
        mimeType: 'image/jpeg',
        durationSec: 30,
        isFavorite: false,
        rightsApproved: true,
        licenseHolder: 'Polo Energy Publishing Group',
        licenseNotes: 'Cleared visual pack.',
      },
      {
        title: 'External Submission Demo (Pending License Clearance)',
        category: 'music_video',
        tags: 'pending,review,demo',
        folderName: 'Pending Clearance',
        fileUrl: null,
        mimeType: 'video/mp4',
        durationSec: 185,
        isFavorite: false,
        rightsApproved: false,
        licenseHolder: 'Pending Artist Verification',
        licenseNotes: 'Blocked from automated air until copyright gate is cleared.',
      },
    ]);
  }

  // 7. Seed Default Rundown & Segments
  const rundownCount = await db.select({ count: sql<number>`count(*)::int` }).from(showRundowns);
  let defaultRundownId: number | null = null;
  if ((rundownCount[0]?.count ?? 0) === 0) {
    const insertedRd = await db
      .insert(showRundowns)
      .values({
        stationId: top40StationId,
        title: 'AI Top 40 Global High Energy Broadcast Rundown',
        hostName: 'Polo Energy Live Host',
        status: 'active',
      })
      .returning({ id: showRundowns.id });
    defaultRundownId = insertedRd[0]?.id ?? null;

    if (defaultRundownId) {
      await db.insert(rundownSegments).values([
        {
          rundownId: defaultRundownId,
          title: 'Cold Open & Station ID',
          segmentType: 'intro',
          durationSec: 90,
          teleprompterScript:
            'Welcome worldwide to Polo Energy AI Radio & Television Network! You are locked into AI Top 40 HIGH ENERGY live from Broadcast Studio A. Hit Watch Live or Listen Live from anywhere on Earth.',
          pronunciationNotes: 'Polo Energy [POH-loh EN-er-jee] · Kairo Vance [KY-roh VAHNS]',
          interviewQuestionsJson: JSON.stringify(['Set the energy for tonight’s global Top 10 countdown']),
          transitionType: 'branded',
          sceneId: sceneBySlug.get('main-radio-studio') ?? null,
          segmentTemplateId: seededSegments.find((s) => s.templateType === 'countdown_show')?.id ?? null,
          sortOrder: 1,
          autoAdvance: false,
          status: 'active',
        },
        {
          rundownId: defaultRundownId,
          title: 'Global Countdown Positions #10 to #6',
          segmentType: 'countdown',
          durationSec: 600,
          teleprompterScript:
            'Let us jump straight into positions 10 through 6 on the Global Chart, powered by real listener votes and verified broadcast streams.',
          pronunciationNotes: 'Sora Takahashi [SOH-rah tah-kah-HAH-shee]',
          interviewQuestionsJson: JSON.stringify(['Highlight rising new entries and producer splits']),
          transitionType: 'fade',
          countdownShowId: primaryCountdownId,
          sceneId: sceneBySlug.get('countdown-presentation') ?? null,
          sortOrder: 2,
          autoAdvance: false,
          status: 'pending',
        },
        {
          rundownId: defaultRundownId,
          title: 'Mid-Show Sponsor & Network Break',
          segmentType: 'commercial',
          durationSec: 60,
          teleprompterScript:
            'Quick commercial spot: Artists and producers, submit your masters directly to POLO1ENERGY@GMAIL.COM via our Artist Portal for transparent rotation and TV premieres.',
          pronunciationNotes: '',
          interviewQuestionsJson: JSON.stringify([]),
          transitionType: 'branded',
          sceneId: sceneBySlug.get('commercial-break') ?? null,
          sortOrder: 3,
          autoAdvance: true,
          status: 'pending',
        },
        {
          rundownId: defaultRundownId,
          title: 'Artist Spotlight & Remote Interview',
          segmentType: 'interview',
          durationSec: 420,
          teleprompterScript:
            'Joining us live in the Polo Energy Green Room is tonight’s featured artist. Tell the global audience how you built your latest release.',
          pronunciationNotes: 'Nyx Solaris [NIKS soh-LAIR-iss]',
          interviewQuestionsJson: JSON.stringify([
            'What inspired the sonic texture of this record?',
            'How did you balance human songwriting and AI instrumentation?',
            'What upcoming release can fans expect next on Polo Energy?',
          ]),
          transitionType: 'slide',
          sceneId: sceneBySlug.get('host-and-guest') ?? null,
          sortOrder: 4,
          autoAdvance: false,
          status: 'pending',
        },
      ]);
    }
  }

  // 8. Ensure active Broadcast Session row exists
  const sessionCount = await db.select({ count: sql<number>`count(*)::int` }).from(broadcastSessions);
  let activeSessionId: number | null = null;
  if ((sessionCount[0]?.count ?? 0) === 0) {
    const insertedSess = await db
      .insert(broadcastSessions)
      .values({
        stationId: top40StationId,
        title: 'AI Top 40 High Energy Global Broadcast',
        hostName: 'Polo Energy Live Host',
        mode: 'automated',
        status: 'live',
        activeSceneId: sceneBySlug.get('main-radio-studio') ?? null,
        previewSceneId: sceneBySlug.get('countdown-presentation') ?? null,
        activeSegmentTemplateId: seededSegments[0]?.id ?? null,
        activeRundownId: defaultRundownId,
        activeCountdownId: primaryCountdownId,
        activeCountdownPosition: 10,
        cameraEnabled: false,
        micEnabled: false,
        aiAvatarEnabled: false,
        isRecording: false,
        videoQuality: '1080p',
        startedAt: new Date(),
        healthJson: JSON.stringify({ bitrateKbps: 6000, audioBitrateKbps: 192, fps: 30, connectionState: 'online' }),
      })
      .returning({ id: broadcastSessions.id });
    activeSessionId = insertedSess[0]?.id ?? null;
  } else {
    const firstSess = await db.select({ id: broadcastSessions.id }).from(broadcastSessions).limit(1);
    activeSessionId = firstSess[0]?.id ?? null;
  }

  // 9. Seed initial Live Poll & Approved VOD Replay example (no fake audience chat spam)
  const pollCount = await db.select({ count: sql<number>`count(*)::int` }).from(livePolls);
  if ((pollCount[0]?.count ?? 0) === 0) {
    await db.insert(livePolls).values({
      stationId: top40StationId,
      sessionId: activeSessionId,
      question: 'Which broadcast format do you want next on AI Top 40?',
      optionsJson: JSON.stringify([
        { id: 'opt1', label: 'Live TV Countdown Show', votes: 0 },
        { id: 'opt2', label: 'Producer Beat Battle Interview', votes: 0 },
        { id: 'opt3', label: 'Non-Stop High Energy Music Video Mix', votes: 0 },
      ]),
      status: 'active',
    });
  }

  const chatCount = await db.select({ count: sql<number>`count(*)::int` }).from(liveChatMessages);
  if ((chatCount[0]?.count ?? 0) === 0) {
    await db.insert(liveChatMessages).values({
      stationId: top40StationId,
      sessionId: activeSessionId,
      authorName: 'Polo Energy Broadcast Desk',
      authorRole: 'station_owner',
      message: 'Welcome to the live Watch & Listen broadcast theater! Chat, vote in polls, and submit song requests respectfully.',
      kind: 'system',
      moderatedStatus: 'pinned',
    });
  }

  const recCount = await db.select({ count: sql<number>`count(*)::int` }).from(broadcastRecordings);
  if ((recCount[0]?.count ?? 0) === 0) {
    await db.insert(broadcastRecordings).values({
      sessionId: activeSessionId,
      stationId: top40StationId,
      title: 'Polo Energy AI Top 40 — Flagship Broadcast Archive',
      recordingType: 'full_show',
      mediaUrl: null,
      thumbnailUrl: '/src/assets/images/hero_broadcast_studio_1795842091073.jpg',
      durationSec: 1840,
      chaptersJson: JSON.stringify([
        { label: 'Show Opener & High Energy Welcome', timeSec: 0 },
        { label: 'Global Chart #10–#6', timeSec: 120 },
        { label: 'Artist Spotlight Interview', timeSec: 780 },
        { label: 'Top 3 & Closing Credits', timeSec: 1320 },
      ]),
      captionsText: 'Welcome to the Polo Energy Global Broadcast Archive.',
      rightsCleared: true,
      isPublishedVod: true,
      approvedByEmail: 'polo1energy@gmail.com',
    });
  }
}
