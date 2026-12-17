import type { SiteCmsConfig } from '../lib/siteCmsDefaults';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: 'listener' | 'artist' | 'producer' | 'moderator' | 'admin' | 'super_admin' | string;
  avatarUrl: string | null;
  bio: string | null;
  location: string | null;
  verified: boolean;
  suspended: boolean;
  createdAt?: string;
}

export interface Station {
  id: number;
  slug: string;
  name: string;
  category: 'main' | 'specialty' | string;
  genre: string;
  mood: string;
  energy: string;
  era: string;
  instrumentation: string;
  language: string;
  region: string;
  accentColor: string;
  bgColor?: string;
  listenButtonLabel?: string;
  listenButtonColor?: string;
  tagline?: string | null;
  customFieldsJson?: string;
  fieldsLocked?: boolean;
  artworkUrl: string | null;
  description: string;
  programmingMode: string;
  rotationRule: string;
  bpmBase: number;
  musicalKey: string;
  synthPreset: string;
  status: 'live' | 'scheduled' | 'maintenance' | 'disabled' | string;
  featured: boolean;
  trending: boolean;
  submissionEligible: boolean;
  listenersCount: number;
  totalPlays: number;
}

export interface Artist {
  id: number;
  userId: number | null;
  slug: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  genres: string;
  region: string;
  verified: boolean;
  featured: boolean;
  artistOfTheWeek: boolean;
  artistOfTheMonth: boolean;
  isNewlyEmerged: boolean;
  followersCount: number;
  monthlyListeners: number;
  socialLinks: string | null;
  upcomingRelease: string | null;
  interviewSummary: string | null;
}

export interface Producer {
  id: number;
  userId: number | null;
  slug: string;
  name: string;
  avatarUrl: string | null;
  bio: string;
  specialties: string;
  dawTools: string;
  region: string;
  verified: boolean;
  featured: boolean;
  beatsCount: number;
  radioPlacements: number;
  openForCollab: boolean;
  portfolioUrl: string | null;
}

export interface Track {
  id: number;
  title: string;
  artistId: number | null;
  artistName: string;
  featuredArtists: string | null;
  producerId: number | null;
  producerName: string | null;
  stationId: number | null;
  desiredChannels: string | null;
  genre: string;
  subgenre: string | null;
  mood: string;
  language: string;
  releaseDate: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  explicit: boolean;
  audioUrl: string | null;
  artworkUrl: string | null;
  description: string | null;
  lyrics: string | null;
  isInstrumental: boolean;
  isPremiere: boolean;
  isEditorPick: boolean;
  isPromoted: boolean;
  submissionStatus: string;
  reviewNotes: string | null;
  rightsOwnership: boolean;
  rightsDistribution: boolean;
  rightsSampleCleared: boolean;
  rightsAiLicensed: boolean;
  aiToolsUsed: string | null;
  playsCount: number;
  favoritesCount: number;
  submittedByUid: string | null;
}

export interface Playlist {
  id: number;
  userUid: string | null;
  name: string;
  description: string | null;
  trackIds: string;
  isCurated: boolean;
}

export interface AwardNominee {
  id: number;
  category: string;
  nomineeName: string;
  subtitle: string;
  votesCount: number;
  finalist: boolean;
}

export interface CommunityPost {
  id: number;
  postType: 'news' | 'collab' | 'event' | 'discussion' | 'video' | 'takeover' | 'challenge' | string;
  title: string;
  body: string;
  authorName: string;
  authorUid: string | null;
  genre: string | null;
  scheduledDate: string | null;
  mediaUrl: string | null;
  isSponsored: boolean;
  likesCount: number;
  createdAt?: string;
}

export interface FavoriteItem {
  id: number;
  userUid: string;
  itemType: 'track' | 'station' | 'artist' | string;
  itemId: number;
}

export interface NotificationItem {
  id: number;
  userUid: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface PromotionCampaign {
  id: number;
  userUid: string;
  artistName: string;
  packageType: string;
  targetStationId: number | null;
  notes: string | null;
  priceUsd: number;
  status: string;
  createdAt: string;
}

export interface CollabRequestItem {
  id: number;
  producerId: number;
  senderUid: string;
  senderName: string;
  projectTitle: string;
  message: string;
  budgetTier: string | null;
  status: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  createdAt: string;
}

export interface LegalDocument {
  id: number;
  slug: string;
  title: string;
  category: string;
  version: string;
  appliesTo: string;
  summary: string;
  fullText: string;
  requiresSignature: boolean;
  effectiveDate: string;
  updatedAt?: string;
}

export interface SignedAgreement {
  id: number;
  userUid: string;
  signerName: string;
  signerEmail: string;
  legalDocumentId: number;
  documentSlug: string;
  documentVersion: string;
  trackId: number | null;
  agreementScope: string;
  signatureText: string;
  contentHash: string;
  royaltySplitSummary: string | null;
  aiDisclosureAttestation: string | null;
  acceptedAt: string;
}

export interface RoyaltySplit {
  id: number;
  trackId: number;
  collaboratorName: string;
  collaboratorEmail: string | null;
  role: string;
  splitPercent: number;
  verified: boolean;
  createdAt?: string;
}

export interface TrackComment {
  id: number;
  trackId: number;
  userUid: string;
  authorName: string;
  rating: number | null;
  body: string;
  createdAt: string;
}

export interface BroadcastSchedule {
  id: number;
  stationId: number;
  title: string;
  hostName: string;
  blockType: string;
  scheduledStart: string;
  scheduledEnd: string;
  trackIds: string;
  policySummary: string | null;
  createdByUid: string | null;
  createdAt?: string;
}

export interface CopyrightDispute {
  id: number;
  trackId: number | null;
  trackTitle: string;
  claimantName: string;
  claimantEmail: string;
  disputeType: string;
  evidenceSummary: string;
  status: string;
  resolutionNotes: string | null;
  createdAt: string;
}

export interface NetworkInquiry {
  id: number;
  fullName: string;
  email: string;
  topic: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface PremiereRequest {
  id: number;
  trackId: number | null;
  userUid: string;
  artistName: string;
  releaseTitle: string;
  targetStationId: number | null;
  preferredDate: string;
  listeningPartyEnabled: boolean;
  notes: string | null;
  status: string;
  createdAt: string;
}

export interface SyncLicensingOffer {
  id: number;
  trackId: number;
  buyerName: string;
  buyerEmail: string;
  usageType: string;
  territory: string;
  offerUsd: number;
  status: string;
  createdAt: string;
}

export interface FrontpageUpload {
  id: number;
  title: string;
  artistName: string;
  genre: string;
  description: string | null;
  audioUrl: string | null;
  visualType: 'image' | 'youtube' | string;
  coverImageUrl: string | null;
  youtubeUrl: string | null;
  youtubeVideoId: string | null;
  bpm: number;
  submittedByEmail: string | null;
  submittedByUid: string | null;
  playsCount: number;
  featuredOnFrontPage: boolean;
  createdAt: string;
}

export interface AssistantKnowledgeItem {
  id: number;
  topic: string;
  questionPattern: string;
  knowledgeText: string;
  source: 'seeded' | 'self_learned' | 'user_taught' | string;
  confidenceScore: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StationFieldDefinition {
  id: number;
  fieldKey: string;
  label: string;
  fieldType: 'text' | 'textarea' | 'number' | 'color' | 'image' | 'select' | 'boolean' | string;
  sectionGroup: 'core' | 'visual' | 'global' | 'audio' | 'custom' | string;
  optionsJson: string | null;
  defaultValue: string | null;
  isCore: boolean;
  showOnHomepage: boolean;
  displayOrder: number;
}

export interface StationTemplate {
  id: number;
  name: string;
  description: string | null;
  templateJson: string;
  createdByEmail: string | null;
  createdAt: string;
}

export interface PromotionalItem {
  id: number;
  title: string;
  subtitle: string | null;
  body: string;
  contentType: 'image' | 'music' | 'video' | 'announcement' | string;
  badgeLabel: string | null;
  mediaImageUrl: string | null;
  audioUrl: string | null;
  youtubeUrl: string | null;
  youtubeVideoId: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  bgColor: string;
  accentColor: string;
  placement: string;
  displayOrder: number;
  isActive: boolean;
  createdByEmail: string | null;
  createdAt: string;
}

export interface BootstrapData {
  user: UserProfile | null;
  stations: Station[];
  artists: Artist[];
  producers: Producer[];
  tracks: Track[];
  playlists: Playlist[];
  awardsNominees: AwardNominee[];
  communityPosts: CommunityPost[];
  favorites: FavoriteItem[];
  listeningHistory: { id: number; trackId: number | null; stationId: number | null; playedAt: string }[];
  notifications: NotificationItem[];
  userVotes: { id: number; category: string; nomineeId: number }[];
  promotions: PromotionCampaign[];
  collabRequests: CollabRequestItem[];
  legalDocuments: LegalDocument[];
  signedAgreements: SignedAgreement[];
  royaltySplits: RoyaltySplit[];
  trackComments: TrackComment[];
  broadcastSchedules: BroadcastSchedule[];
  premiereRequests: PremiereRequest[];
  frontpageUploads: FrontpageUpload[];
  assistantKnowledgeCount: number;
  siteConfig: SiteCmsConfig;
  promotionalItems: PromotionalItem[];
  stationFieldRegistry: StationFieldDefinition[];
  stationTemplates: StationTemplate[];
}

export type NavSection =
  | 'home'
  | 'channels'
  | 'watch'
  | 'studio'
  | 'directory'
  | 'charts'
  | 'portals'
  | 'helphub'
  | 'about'
  | 'admin';
