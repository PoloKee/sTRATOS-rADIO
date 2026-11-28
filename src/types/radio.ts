export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: 'listener' | 'artist' | 'producer' | 'moderator' | 'admin' | string;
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
}

export type NavSection =
  | 'home'
  | 'channels'
  | 'directory'
  | 'charts'
  | 'portals'
  | 'about';
