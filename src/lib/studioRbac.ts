import type { BroadcastRoleKey, StudioCapability } from '../types/studio';

export interface BroadcastRoleDefinition {
  roleKey: BroadcastRoleKey;
  label: string;
  tier: 'executive' | 'production' | 'talent' | 'external' | 'audience';
  description: string;
  capabilities: StudioCapability[];
}

export const ALL_STUDIO_CAPABILITIES: { key: StudioCapability; label: string }[] = [
  { key: 'go_live', label: 'Start / Go Live' },
  { key: 'end_broadcast', label: 'End Live Broadcast' },
  { key: 'switch_mode', label: 'Switch Broadcast Mode' },
  { key: 'switch_scenes', label: 'Switch Live Scenes' },
  { key: 'edit_scenes', label: 'Edit Scene Layers' },
  { key: 'edit_segments', label: 'Design Segment Overlays' },
  { key: 'control_audio', label: 'Operate Audio Mixer & DSP' },
  { key: 'control_video', label: 'Operate Cameras & Video Mixer' },
  { key: 'manage_countdowns', label: 'Build & Advance Countdowns' },
  { key: 'manage_media', label: 'Upload & Organize Media Library' },
  { key: 'approve_media_rights', label: 'Clear Copyright / License Gate' },
  { key: 'manage_schedule', label: 'Manage Schedule & Automation' },
  { key: 'manage_guests', label: 'Invite & Admit Remote Guests' },
  { key: 'record_broadcast', label: 'Record & Capture Instant Replay' },
  { key: 'publish_vod', label: 'Approve & Publish Public VOD' },
  { key: 'moderate_chat', label: 'Moderate Live Chat & Block Users' },
  { key: 'manage_polls', label: 'Launch Audience Polls' },
  { key: 'use_ai_producer', label: 'Operate AI Executive Producer' },
  { key: 'view_teleprompter', label: 'View Private Teleprompter' },
  { key: 'view_analytics', label: 'View Real-Time Analytics' },
  { key: 'export_reports', label: 'Download Broadcast Reports' },
  { key: 'manage_roles', label: 'Manage Roles & Permissions' },
  { key: 'manage_infrastructure', label: 'Edit Streaming / Encoder Settings' },
  { key: 'emergency_override', label: 'Emergency Broadcast Override' },
];

export const DEFAULT_BROADCAST_ROLES: BroadcastRoleDefinition[] = [
  {
    roleKey: 'station_owner',
    label: 'Station Owner',
    tier: 'executive',
    description: 'Unrestricted top ownership, emergency override, rights governance, and role administration.',
    capabilities: ALL_STUDIO_CAPABILITIES.map((c) => c.key),
  },
  {
    roleKey: 'station_admin',
    label: 'Station Administrator',
    tier: 'executive',
    description: 'Full studio control, encoder infrastructure, staff permissions, and compliance governance.',
    capabilities: ALL_STUDIO_CAPABILITIES.map((c) => c.key),
  },
  {
    roleKey: 'executive_producer',
    label: 'Executive Producer',
    tier: 'production',
    description: 'Leads rundown architecture, live air direction, countdowns, guest admission, and VOD approval.',
    capabilities: [
      'go_live',
      'end_broadcast',
      'switch_mode',
      'switch_scenes',
      'edit_scenes',
      'edit_segments',
      'control_audio',
      'control_video',
      'manage_countdowns',
      'manage_media',
      'approve_media_rights',
      'manage_schedule',
      'manage_guests',
      'record_broadcast',
      'publish_vod',
      'moderate_chat',
      'manage_polls',
      'use_ai_producer',
      'view_teleprompter',
      'view_analytics',
      'export_reports',
      'emergency_override',
    ],
  },
  {
    roleKey: 'program_director',
    label: 'Program Director',
    tier: 'production',
    description: 'Manages broadcast schedules, automated failover, countdown shows, and station programming.',
    capabilities: [
      'go_live',
      'switch_mode',
      'switch_scenes',
      'manage_countdowns',
      'manage_media',
      'approve_media_rights',
      'manage_schedule',
      'publish_vod',
      'use_ai_producer',
      'view_teleprompter',
      'view_analytics',
      'export_reports',
      'emergency_override',
    ],
  },
  {
    roleKey: 'music_director',
    label: 'Music Director',
    tier: 'production',
    description: 'Curates rotation playlists, countdown charts, rights clearance, and authorized audio assets.',
    capabilities: [
      'manage_countdowns',
      'manage_media',
      'approve_media_rights',
      'manage_schedule',
      'use_ai_producer',
      'view_analytics',
    ],
  },
  {
    roleKey: 'radio_dj',
    label: 'Radio DJ',
    tier: 'talent',
    description: 'Hosts live audio/faceless radio, triggers soundboard/commercials, reads teleprompter, interacts with listeners.',
    capabilities: [
      'go_live',
      'end_broadcast',
      'switch_mode',
      'switch_scenes',
      'control_audio',
      'manage_countdowns',
      'manage_media',
      'manage_guests',
      'record_broadcast',
      'moderate_chat',
      'manage_polls',
      'use_ai_producer',
      'view_teleprompter',
    ],
  },
  {
    roleKey: 'tv_host',
    label: 'Television Host',
    tier: 'talent',
    description: 'Leads live video & television shows, runs countdown presentations, reads teleprompter, conducts interviews.',
    capabilities: [
      'go_live',
      'end_broadcast',
      'switch_mode',
      'switch_scenes',
      'control_audio',
      'control_video',
      'manage_countdowns',
      'manage_guests',
      'record_broadcast',
      'moderate_chat',
      'manage_polls',
      'use_ai_producer',
      'view_teleprompter',
    ],
  },
  {
    roleKey: 'video_producer',
    label: 'Video Producer',
    tier: 'production',
    description: 'Operates scene switcher, camera angles, segment graphics designer, overlays, and show recording.',
    capabilities: [
      'switch_mode',
      'switch_scenes',
      'edit_scenes',
      'edit_segments',
      'control_video',
      'manage_media',
      'manage_guests',
      'record_broadcast',
      'publish_vod',
      'use_ai_producer',
      'view_teleprompter',
      'view_analytics',
    ],
  },
  {
    roleKey: 'audio_engineer',
    label: 'Audio Engineer',
    tier: 'production',
    description: 'Controls multi-bus EQ, compression, limiting, ducking, LUFS loudness compliance, and failover audio.',
    capabilities: [
      'control_audio',
      'manage_media',
      'record_broadcast',
      'view_analytics',
      'emergency_override',
    ],
  },
  {
    roleKey: 'guest',
    label: 'Remote Guest',
    tier: 'external',
    description: 'Restricted exclusively to invited virtual green room, device check, consent gate, and approved interview stage.',
    capabilities: [],
  },
  {
    roleKey: 'advertiser',
    label: 'Advertiser / Sponsor',
    tier: 'external',
    description: 'Submits licensed commercial spots and tracks verified commercial impression telemetry.',
    capabilities: ['manage_media', 'view_analytics', 'export_reports'],
  },
  {
    roleKey: 'chat_moderator',
    label: 'Chat Moderator',
    tier: 'production',
    description: 'Moderates live audience chat, manages polls, handles song requests, and enforces community safety.',
    capabilities: ['moderate_chat', 'manage_polls'],
  },
  {
    roleKey: 'listener',
    label: 'Listener',
    tier: 'audience',
    description: 'Listens to live audio streams, participates in chat/polls/countdown voting, and submits song requests.',
    capabilities: [],
  },
  {
    roleKey: 'viewer',
    label: 'Viewer',
    tier: 'audience',
    description: 'Watches live video/TV shows, approved VOD replays, captions, PiP theater, and audience polls.',
    capabilities: [],
  },
];

export function mapAccountRoleToBroadcastRole(
  accountRole: string | null | undefined,
  email?: string | null,
): BroadcastRoleKey {
  const lowerEmail = (email || '').trim().toLowerCase();
  if (lowerEmail === 'polo1energy@gmail.com' || accountRole === 'super_admin') {
    return 'station_owner';
  }
  if (accountRole === 'admin') return 'station_admin';
  if (accountRole === 'moderator') return 'chat_moderator';
  if (accountRole === 'producer') return 'executive_producer';
  if (accountRole === 'artist') return 'radio_dj';
  const validKeys = new Set(DEFAULT_BROADCAST_ROLES.map((r) => r.roleKey));
  if (accountRole && validKeys.has(accountRole as BroadcastRoleKey)) {
    return accountRole as BroadcastRoleKey;
  }
  return 'listener';
}

export function roleHasCapability(
  roleOrAccountRole: string | null | undefined,
  capability: StudioCapability,
  email?: string | null,
  customMatrix?: Record<string, StudioCapability[]>,
): boolean {
  const mapped = mapAccountRoleToBroadcastRole(roleOrAccountRole, email);
  if (mapped === 'station_owner' || mapped === 'station_admin') return true;
  if (customMatrix && Array.isArray(customMatrix[mapped])) {
    return customMatrix[mapped].includes(capability);
  }
  const def = DEFAULT_BROADCAST_ROLES.find((r) => r.roleKey === mapped);
  return def ? def.capabilities.includes(capability) : false;
}

export function canAccessBroadcastStudio(
  roleOrAccountRole: string | null | undefined,
  email?: string | null,
): boolean {
  const mapped = mapAccountRoleToBroadcastRole(roleOrAccountRole, email);
  return !['guest', 'listener', 'viewer'].includes(mapped);
}
