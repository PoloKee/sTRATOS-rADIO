import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('listener'), // listener | artist | producer | moderator | admin
  avatarUrl: text('avatar_url'),
  bio: text('bio'),
  location: text('location'),
  verified: boolean('verified').notNull().default(false),
  suspended: boolean('suspended').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stations = pgTable('stations', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull().default('main'), // main | specialty
  genre: text('genre').notNull(),
  mood: text('mood').notNull(),
  energy: text('energy').notNull().default('High Energy'),
  era: text('era').notNull().default('2026 Current'),
  instrumentation: text('instrumentation').notNull().default('Hybrid AI Synthesis'),
  language: text('language').notNull().default('Global / English'),
  region: text('region').notNull().default('Global'),
  accentColor: text('accent_color').notNull().default('#3B82F6'),
  artworkUrl: text('artwork_url'),
  description: text('description').notNull(),
  programmingMode: text('programming_mode').notNull().default('Continuous Rotation'),
  rotationRule: text('rotation_rule')
    .notNull()
    .default('60% Established / 40% Emerging Artists · Max 1 repeat per 4 hours'),
  bpmBase: integer('bpm_base').notNull().default(120),
  musicalKey: text('musical_key').notNull().default('Cm'),
  synthPreset: text('synth_preset').notNull().default('electronic'),
  status: text('status').notNull().default('live'), // live | scheduled | maintenance | disabled
  featured: boolean('featured').notNull().default(false),
  trending: boolean('trending').notNull().default(false),
  submissionEligible: boolean('submission_eligible').notNull().default(true),
  listenersCount: integer('listeners_count').notNull().default(0),
  totalPlays: integer('total_plays').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const artists = pgTable('artists', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  avatarUrl: text('avatar_url'),
  bio: text('bio').notNull(),
  genres: text('genres').notNull(),
  region: text('region').notNull().default('Global'),
  verified: boolean('verified').notNull().default(false),
  featured: boolean('featured').notNull().default(false),
  artistOfTheWeek: boolean('artist_of_the_week').notNull().default(false),
  followersCount: integer('followers_count').notNull().default(0),
  monthlyListeners: integer('monthly_listeners').notNull().default(0),
  socialLinks: text('social_links'),
  upcomingRelease: text('upcoming_release'),
  interviewSummary: text('interview_summary'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const producers = pgTable('producers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  avatarUrl: text('avatar_url'),
  bio: text('bio').notNull(),
  specialties: text('specialties').notNull(),
  dawTools: text('daw_tools').notNull(),
  region: text('region').notNull().default('Global'),
  verified: boolean('verified').notNull().default(false),
  featured: boolean('featured').notNull().default(false),
  beatsCount: integer('beats_count').notNull().default(0),
  radioPlacements: integer('radio_placements').notNull().default(0),
  openForCollab: boolean('open_for_collab').notNull().default(true),
  portfolioUrl: text('portfolio_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tracks = pgTable('tracks', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  artistId: integer('artist_id').references(() => artists.id),
  artistName: text('artist_name').notNull(),
  featuredArtists: text('featured_artists'),
  producerId: integer('producer_id').references(() => producers.id),
  producerName: text('producer_name'),
  stationId: integer('station_id').references(() => stations.id),
  desiredChannels: text('desired_channels'),
  genre: text('genre').notNull(),
  subgenre: text('subgenre'),
  mood: text('mood').notNull(),
  language: text('language').notNull().default('English'),
  releaseDate: text('release_date').notNull(),
  durationSec: integer('duration_sec').notNull().default(210),
  bpm: integer('bpm').notNull().default(120),
  musicalKey: text('musical_key').notNull().default('Am'),
  explicit: boolean('explicit').notNull().default(false),
  audioUrl: text('audio_url'),
  artworkUrl: text('artwork_url'),
  description: text('description'),
  lyrics: text('lyrics'),
  isInstrumental: boolean('is_instrumental').notNull().default(false),
  isPremiere: boolean('is_premiere').notNull().default(false),
  isEditorPick: boolean('is_editor_pick').notNull().default(false),
  isPromoted: boolean('is_promoted').notNull().default(false),
  submissionStatus: text('submission_status').notNull().default('broadcasting'),
  reviewNotes: text('review_notes'),
  rightsOwnership: boolean('rights_ownership').notNull().default(true),
  rightsDistribution: boolean('rights_distribution').notNull().default(true),
  rightsSampleCleared: boolean('rights_sample_cleared').notNull().default(true),
  rightsAiLicensed: boolean('rights_ai_licensed').notNull().default(true),
  aiToolsUsed: text('ai_tools_used'),
  playsCount: integer('plays_count').notNull().default(0),
  favoritesCount: integer('favorites_count').notNull().default(0),
  submittedByUid: text('submitted_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userFavorites = pgTable('user_favorites', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  itemType: text('item_type').notNull(), // track | station | artist
  itemId: integer('item_id').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const playlists = pgTable('playlists', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid'),
  name: text('name').notNull(),
  description: text('description'),
  trackIds: text('track_ids').notNull().default('[]'),
  isCurated: boolean('is_curated').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const listeningHistory = pgTable('listening_history', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  trackId: integer('track_id').references(() => tracks.id),
  stationId: integer('station_id').references(() => stations.id),
  playedAt: timestamp('played_at').defaultNow().notNull(),
});

export const awardsNominees = pgTable('awards_nominees', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(),
  nomineeName: text('nominee_name').notNull(),
  subtitle: text('subtitle').notNull(),
  votesCount: integer('votes_count').notNull().default(0),
  finalist: boolean('finalist').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const awardVotes = pgTable('award_votes', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  category: text('category').notNull(),
  nomineeId: integer('nominee_id')
    .references(() => awardsNominees.id)
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communityPosts = pgTable('community_posts', {
  id: serial('id').primaryKey(),
  postType: text('post_type').notNull(), // news | collab | event | discussion | video | takeover | challenge
  title: text('title').notNull(),
  body: text('body').notNull(),
  authorName: text('author_name').notNull(),
  authorUid: text('author_uid'),
  genre: text('genre'),
  scheduledDate: text('scheduled_date'),
  mediaUrl: text('media_url'),
  isSponsored: boolean('is_sponsored').notNull().default(false),
  likesCount: integer('likes_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const collabRequests = pgTable('collab_requests', {
  id: serial('id').primaryKey(),
  producerId: integer('producer_id')
    .references(() => producers.id)
    .notNull(),
  senderUid: text('sender_uid').notNull(),
  senderName: text('sender_name').notNull(),
  projectTitle: text('project_title').notNull(),
  message: text('message').notNull(),
  budgetTier: text('budget_tier'),
  status: text('status').notNull().default('pending'), // pending | accepted | declined
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const promotions = pgTable('promotions', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  artistName: text('artist_name').notNull(),
  packageType: text('package_type').notNull(),
  targetStationId: integer('target_station_id').references(() => stations.id),
  notes: text('notes'),
  priceUsd: integer('price_usd').notNull(),
  status: text('status').notNull().default('pending_review'), // pending_review | active | completed | rejected
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid').notNull(),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: text('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  artists: many(artists),
  producers: many(producers),
}));

export const stationsRelations = relations(stations, ({ many }) => ({
  tracks: many(tracks),
}));

export const tracksRelations = relations(tracks, ({ one }) => ({
  artist: one(artists, {
    fields: [tracks.artistId],
    references: [artists.id],
  }),
  producer: one(producers, {
    fields: [tracks.producerId],
    references: [producers.id],
  }),
  station: one(stations, {
    fields: [tracks.stationId],
    references: [stations.id],
  }),
}));
