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
  // scrypt hash for email+password auth; null only for pre-migration rows
  // that have not set a password yet. Never returned by the API.
  passwordHash: text('password_hash'),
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
  bgColor: text('bg_color').notNull().default('#0F1523'),
  listenButtonLabel: text('listen_button_label').notNull().default('Listen Live'),
  listenButtonColor: text('listen_button_color').notNull().default('#3B82F6'),
  tagline: text('tagline'),
  customFieldsJson: text('custom_fields_json').notNull().default('{}'),
  fieldsLocked: boolean('fields_locked').notNull().default(false),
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
  artistOfTheMonth: boolean('artist_of_the_month').notNull().default(false),
  isNewlyEmerged: boolean('is_newly_emerged').notNull().default(false),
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

// =========================================================================
// EXTENDED ENTERPRISE TABLES: LEGAL CONTRACTS, E-SIGNATURES, SPLITS,
// REVIEWS, SCHEDULES, DMCA DISPUTES, PREMIERES, SYNC LICENSING & INQUIRIES
// =========================================================================

export const legalDocuments = pgTable('legal_documents', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull(), // artist_upload | artist_platform | producer_collab | listener_terms | privacy_data | dmca_rights | ai_disclosure | promotion_sponsorship | awards_rules
  version: text('version').notNull().default('2026.1'),
  appliesTo: text('applies_to').notNull(),
  summary: text('summary').notNull(),
  fullText: text('full_text').notNull(),
  requiresSignature: boolean('requires_signature').notNull().default(true),
  effectiveDate: text('effective_date').notNull().default('2026-01-01'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const signedAgreements = pgTable('signed_agreements', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid').notNull(),
  signerName: text('signer_name').notNull(),
  signerEmail: text('signer_email').notNull(),
  legalDocumentId: integer('legal_document_id')
    .references(() => legalDocuments.id)
    .notNull(),
  documentSlug: text('document_slug').notNull(),
  documentVersion: text('document_version').notNull(),
  trackId: integer('track_id').references(() => tracks.id),
  agreementScope: text('agreement_scope').notNull().default('account'), // account | track_upload | producer_portfolio | promotion_campaign
  signatureText: text('signature_text').notNull(),
  contentHash: text('content_hash').notNull(),
  royaltySplitSummary: text('royalty_split_summary'),
  aiDisclosureAttestation: text('ai_disclosure_attestation'),
  acceptedAt: timestamp('accepted_at').defaultNow().notNull(),
});

export const royaltySplits = pgTable('royalty_splits', {
  id: serial('id').primaryKey(),
  trackId: integer('track_id')
    .references(() => tracks.id)
    .notNull(),
  collaboratorName: text('collaborator_name').notNull(),
  collaboratorEmail: text('collaborator_email'),
  role: text('role').notNull(), // Primary Artist | Producer | Vocalist | Songwriter | Rights Holder
  splitPercent: integer('split_percent').notNull(),
  verified: boolean('verified').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const trackComments = pgTable('track_comments', {
  id: serial('id').primaryKey(),
  trackId: integer('track_id')
    .references(() => tracks.id)
    .notNull(),
  userUid: text('user_uid').notNull(),
  authorName: text('author_name').notNull(),
  rating: integer('rating'),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const broadcastSchedules = pgTable('broadcast_schedules', {
  id: serial('id').primaryKey(),
  stationId: integer('station_id')
    .references(() => stations.id)
    .notNull(),
  title: text('title').notNull(),
  hostName: text('host_name').notNull(),
  blockType: text('block_type').notNull().default('ai_rotation'), // ai_rotation | radio_takeover | live_premiere | scheduled_show
  scheduledStart: text('scheduled_start').notNull(),
  scheduledEnd: text('scheduled_end').notNull(),
  trackIds: text('track_ids').notNull().default('[]'),
  policySummary: text('policy_summary'),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const copyrightDisputes = pgTable('copyright_disputes', {
  id: serial('id').primaryKey(),
  trackId: integer('track_id').references(() => tracks.id),
  trackTitle: text('track_title').notNull(),
  claimantName: text('claimant_name').notNull(),
  claimantEmail: text('claimant_email').notNull(),
  disputeType: text('dispute_type').notNull(), // copyright_infringement | unauthorized_sample | vocal_likeness | ai_license_violation | ownership_dispute
  evidenceSummary: text('evidence_summary').notNull(),
  status: text('status').notNull().default('open'), // open | investigating | takedown_enforced | dismissed
  resolutionNotes: text('resolution_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const networkInquiries = pgTable('network_inquiries', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  topic: text('topic').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('new'), // new | reviewed | responded
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const premiereRequests = pgTable('premiere_requests', {
  id: serial('id').primaryKey(),
  trackId: integer('track_id').references(() => tracks.id),
  userUid: text('user_uid').notNull(),
  artistName: text('artist_name').notNull(),
  releaseTitle: text('release_title').notNull(),
  targetStationId: integer('target_station_id').references(() => stations.id),
  preferredDate: text('preferred_date').notNull(),
  listeningPartyEnabled: boolean('listening_party_enabled').notNull().default(true),
  notes: text('notes'),
  status: text('status').notNull().default('requested'), // requested | scheduled | aired | declined
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const syncLicensingOffers = pgTable('sync_licensing_offers', {
  id: serial('id').primaryKey(),
  trackId: integer('track_id')
    .references(() => tracks.id)
    .notNull(),
  buyerName: text('buyer_name').notNull(),
  buyerEmail: text('buyer_email').notNull(),
  usageType: text('usage_type').notNull(), // Film / Cinema | Video Game | Commercial Ad | Podcast / Broadcast
  territory: text('territory').notNull().default('Worldwide'),
  offerUsd: integer('offer_usd').notNull(),
  status: text('status').notNull().default('pending'), // pending | accepted | declined
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// =========================================================================
// FRONT-PAGE MUSIC UPLOADS (AUDIO + VISUAL BOX PICTURE OR YOUTUBE LINK),
// SELF-TAUGHT OLLAMA AI MEMORY BANK, AND EMAIL FORM DISPATCH LOGS
// =========================================================================

export const frontpageUploads = pgTable('frontpage_uploads', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  artistName: text('artist_name').notNull(),
  genre: text('genre').notNull().default('AI Electronic'),
  description: text('description'),
  audioUrl: text('audio_url'),
  visualType: text('visual_type').notNull().default('image'), // image | youtube
  coverImageUrl: text('cover_image_url'),
  youtubeUrl: text('youtube_url'),
  youtubeVideoId: text('youtube_video_id'),
  bpm: integer('bpm').notNull().default(120),
  submittedByEmail: text('submitted_by_email'),
  submittedByUid: text('submitted_by_uid'),
  playsCount: integer('plays_count').notNull().default(0),
  featuredOnFrontPage: boolean('featured_on_front_page').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assistantKnowledge = pgTable('assistant_knowledge', {
  id: serial('id').primaryKey(),
  topic: text('topic').notNull(),
  questionPattern: text('question_pattern').notNull(),
  knowledgeText: text('knowledge_text').notNull(),
  source: text('source').notNull().default('seeded'), // seeded | self_learned | user_taught
  confidenceScore: integer('confidence_score').notNull().default(85),
  usageCount: integer('usage_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const assistantConversations = pgTable('assistant_conversations', {
  id: serial('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  userUid: text('user_uid'),
  role: text('role').notNull(), // user | assistant
  content: text('content').notNull(),
  learnedKnowledgeId: integer('learned_knowledge_id').references(() => assistantKnowledge.id),
  feedback: integer('feedback').notNull().default(0), // -1 | 0 | 1
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailDispatches = pgTable('email_dispatches', {
  id: serial('id').primaryKey(),
  formType: text('form_type').notNull(),
  recipientEmail: text('recipient_email').notNull().default('POLO1ENERGY@GMAIL.COM'),
  senderEmail: text('sender_email'),
  subject: text('subject').notNull(),
  summaryText: text('summary_text').notNull(),
  payloadJson: text('payload_json').notNull(),
  deliveryStatus: text('delivery_status').notNull().default('logged_sql'), // sent_smtp | logged_sql | failed | smtp_not_configured
  messageId: text('message_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// =========================================================================
// FULL-SITE ADMIN CMS: SITE SETTINGS, STATION FIELD REGISTRY, TEMPLATES,
// AND FRONT-PAGE PROMOTIONAL AREA CONTENT
// =========================================================================

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  configJson: text('config_json').notNull(),
  updatedByEmail: text('updated_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const stationFieldRegistry = pgTable('station_field_registry', {
  id: serial('id').primaryKey(),
  fieldKey: text('field_key').notNull().unique(),
  label: text('label').notNull(),
  fieldType: text('field_type').notNull().default('text'), // text | textarea | number | color | image | select | boolean
  sectionGroup: text('section_group').notNull().default('core'), // core | visual | global | audio | custom
  optionsJson: text('options_json'),
  defaultValue: text('default_value'),
  isCore: boolean('is_core').notNull().default(false),
  showOnHomepage: boolean('show_on_homepage').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stationTemplates = pgTable('station_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  templateJson: text('template_json').notNull(),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const promotionalItems = pgTable('promotional_items', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  body: text('body').notNull(),
  contentType: text('content_type').notNull().default('image'), // image | music | video | announcement
  badgeLabel: text('badge_label').default('Featured Promo'),
  mediaImageUrl: text('media_image_url'),
  audioUrl: text('audio_url'),
  youtubeUrl: text('youtube_url'),
  youtubeVideoId: text('youtube_video_id'),
  ctaLabel: text('cta_label').default('Explore Now'),
  ctaUrl: text('cta_url'),
  bgColor: text('bg_color').notNull().default('#111827'),
  accentColor: text('accent_color').notNull().default('#FACC15'),
  placement: text('placement').notNull().default('frontpage_promo'),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdByEmail: text('created_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  artists: many(artists),
  producers: many(producers),
}));

export const stationsRelations = relations(stations, ({ many }) => ({
  tracks: many(tracks),
  schedules: many(broadcastSchedules),
}));

export const tracksRelations = relations(tracks, ({ one, many }) => ({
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
  royaltySplits: many(royaltySplits),
  comments: many(trackComments),
  signedAgreements: many(signedAgreements),
}));

// =========================================================================
// ARTIST PORTAL RECORDS (formerly a hosted document store; now Postgres,
// served by the Express API with the same ownership/admin rules)
// =========================================================================

export const artistApplications = pgTable('artist_applications', {
  id: text('id').primaryKey(),
  uid: text('uid').notNull(),
  stageName: text('stage_name').notNull(),
  legalName: text('legal_name').notNull(),
  primaryGenres: text('primary_genres').notNull(),
  region: text('region').notNull(),
  bio: text('bio').notNull(),
  aiToolsStack: text('ai_tools_stack').notNull(),
  portfolioUrl: text('portfolio_url'),
  socialHandle: text('social_handle'),
  membershipAgreementSigned: boolean('membership_agreement_signed').notNull().default(false),
  legalSignature: text('legal_signature').notNull(),
  status: text('status').notNull().default('pending_review'), // pending_review | approved | rejected
  reviewerNotes: text('reviewer_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const musicSubmissions = pgTable('music_submissions', {
  id: text('id').primaryKey(),
  uid: text('uid').notNull(),
  title: text('title').notNull(),
  artistName: text('artist_name').notNull(),
  producerName: text('producer_name'),
  genre: text('genre').notNull(),
  mood: text('mood').notNull(),
  bpm: integer('bpm').notNull().default(120),
  musicalKey: text('musical_key').notNull().default('Cm'),
  desiredChannels: text('desired_channels').notNull(),
  releaseDate: text('release_date').notNull(),
  aiToolsUsed: text('ai_tools_used'),
  description: text('description'),
  explicit: boolean('explicit').notNull().default(false),
  isInstrumental: boolean('is_instrumental').notNull().default(false),
  isPremiere: boolean('is_premiere').notNull().default(false),
  rightsOwnership: boolean('rights_ownership').notNull().default(true),
  rightsDistribution: boolean('rights_distribution').notNull().default(true),
  rightsSampleCleared: boolean('rights_sample_cleared').notNull().default(true),
  rightsAiLicensed: boolean('rights_ai_licensed').notNull().default(true),
  contractAccepted: boolean('contract_accepted').notNull().default(true),
  legalSignature: text('legal_signature').notNull(),
  royaltySplitSummary: text('royalty_split_summary').notNull(),
  contractHash: text('contract_hash').notNull(),
  status: text('status').notNull().default('submitted'), // draft | submitted | under_review | approved | broadcasting | rejected | archived
  reviewNotes: text('review_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
