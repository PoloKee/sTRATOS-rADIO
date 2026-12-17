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
  passwordHash: text('password_hash'),
  displayName: text('display_name').notNull(),
  role: text('role').notNull().default('listener'), // listener | artist | producer | moderator | admin | super_admin
  avatarUrl: text('avatar_url'),
  bio: text('bio'),
  location: text('location'),
  verified: boolean('verified').notNull().default(false),
  suspended: boolean('suspended').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const artistApplications = pgTable('artist_applications', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull(),
  stageName: text('stage_name').notNull(),
  legalName: text('legal_name').notNull(),
  primaryGenres: text('primary_genres').notNull(),
  region: text('region').notNull().default('Global'),
  bio: text('bio').notNull(),
  aiToolsStack: text('ai_tools_stack').notNull(),
  portfolioUrl: text('portfolio_url'),
  socialHandle: text('social_handle'),
  membershipAgreementSigned: boolean('membership_agreement_signed').notNull().default(true),
  legalSignature: text('legal_signature').notNull(),
  status: text('status').notNull().default('pending_review'), // pending_review | approved | rejected
  reviewerNotes: text('reviewer_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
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
  blockType: text('block_type').notNull().default('ai_rotation'), // ai_rotation | radio_takeover | live_premiere | scheduled_show | live_video | tv_show | countdown | interview | commercial_break | pre_recorded | special_event | overnight_auto
  mode: text('mode').notNull().default('automated'), // audio_only | live_video | tv_show | faceless | automated
  scheduledStart: text('scheduled_start').notNull(),
  scheduledEnd: text('scheduled_end').notNull(),
  recurrenceRule: text('recurrence_rule').notNull().default('once'), // once | daily | weekdays | weekly
  timezone: text('timezone').notNull().default('UTC'),
  backupProgramTitle: text('backup_program_title'),
  failoverEnabled: boolean('failover_enabled').notNull().default(true),
  status: text('status').notNull().default('scheduled'), // scheduled | live | completed | failed_over | cancelled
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
// SELF-TAUGHT OLLAMA AI MEMORY BANK, AND GMAIL FORM DISPATCH LOGS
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
  gmailStatus: text('gmail_status').notNull().default('logged_sql'), // sent_gmail | logged_sql | failed
  gmailMessageId: text('gmail_message_id'),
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

// =========================================================================
// ADVANCED LIVE VIDEO BROADCASTING, TELEVISION & PRODUCTION STUDIO TABLES
// =========================================================================

export const broadcastRolePermissions = pgTable('broadcast_role_permissions', {
  id: serial('id').primaryKey(),
  roleKey: text('role_key').notNull().unique(),
  label: text('label').notNull(),
  tier: text('tier').notNull().default('production'),
  description: text('description').notNull(),
  capabilitiesJson: text('capabilities_json').notNull().default('[]'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const broadcastScenes = pgTable('broadcast_scenes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  category: text('category').notNull().default('studio'), // studio | performance | transition | show
  sceneType: text('scene_type').notNull().default('tv_studio'),
  description: text('description'),
  backgroundUrl: text('background_url'),
  backgroundColor: text('background_color').notNull().default('#090D16'),
  transitionType: text('transition_type').notNull().default('fade'),
  transitionDurationMs: integer('transition_duration_ms').notNull().default(450),
  isPreset: boolean('is_preset').notNull().default(false),
  layersJson: text('layers_json').notNull().default('[]'),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const segmentTemplates = pgTable('segment_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  templateType: text('template_type').notNull().default('talk_show'),
  description: text('description'),
  backgroundColor: text('background_color').notNull().default('#0B1120'),
  backgroundImageUrl: text('background_image_url'),
  introAnimation: text('intro_animation').notNull().default('slide_up'),
  outroAnimation: text('outro_animation').notNull().default('fade_out'),
  isPreset: boolean('is_preset').notNull().default(false),
  elementsJson: text('elements_json').notNull().default('[]'),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const countdownShows = pgTable('countdown_shows', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  showType: text('show_type').notNull().default('Top 10 Countdown'),
  stationId: integer('station_id').references(() => stations.id),
  hostName: text('host_name').notNull().default('Polo Energy Host'),
  logoUrl: text('logo_url'),
  themeMusicUrl: text('theme_music_url'),
  introAnimation: text('intro_animation').notNull().default('kinetic_gold'),
  closingCreditsText: text('closing_credits_text'),
  rankingMode: text('ranking_mode').notNull().default('weighted_hybrid'), // manual | votes | streams | weighted_hybrid
  voteWeightPercent: integer('vote_weight_percent').notNull().default(50),
  streamWeightPercent: integer('stream_weight_percent').notNull().default(50),
  status: text('status').notNull().default('ready'), // draft | ready | on_air | archived
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const countdownEntries = pgTable('countdown_entries', {
  id: serial('id').primaryKey(),
  showId: integer('show_id')
    .references(() => countdownShows.id)
    .notNull(),
  position: integer('position').notNull(),
  prevPosition: integer('prev_position'),
  weeksOnChart: integer('weeks_on_chart').notNull().default(1),
  isNewEntry: boolean('is_new_entry').notNull().default(false),
  trackId: integer('track_id').references(() => tracks.id),
  artistId: integer('artist_id').references(() => artists.id),
  artistName: text('artist_name').notNull(),
  trackTitle: text('track_title').notNull(),
  artworkUrl: text('artwork_url'),
  photoUrl: text('photo_url'),
  videoUrl: text('video_url'),
  audioPreviewUrl: text('audio_preview_url'),
  bio: text('bio'),
  commentaryScript: text('commentary_script'),
  commercialBreakAfter: boolean('commercial_break_after').notNull().default(false),
  votesCount: integer('votes_count').notNull().default(0),
  streamsScore: integer('streams_score').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studioMediaAssets = pgTable('studio_media_assets', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull().default('music'),
  tags: text('tags').notNull().default(''),
  folderName: text('folder_name').notNull().default('General'),
  fileUrl: text('file_url'),
  mimeType: text('mime_type'),
  durationSec: integer('duration_sec').notNull().default(30),
  isFavorite: boolean('is_favorite').notNull().default(false),
  usageCount: integer('usage_count').notNull().default(0),
  rightsApproved: boolean('rights_approved').notNull().default(false),
  licenseHolder: text('license_holder'),
  licenseNotes: text('license_notes'),
  uploadedByUid: text('uploaded_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const showRundowns = pgTable('show_rundowns', {
  id: serial('id').primaryKey(),
  stationId: integer('station_id').references(() => stations.id),
  scheduleId: integer('schedule_id').references(() => broadcastSchedules.id),
  title: text('title').notNull(),
  hostName: text('host_name').notNull(),
  status: text('status').notNull().default('draft'), // draft | active | completed
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rundownSegments = pgTable('rundown_segments', {
  id: serial('id').primaryKey(),
  rundownId: integer('rundown_id')
    .references(() => showRundowns.id)
    .notNull(),
  title: text('title').notNull(),
  segmentType: text('segment_type').notNull().default('talk'),
  durationSec: integer('duration_sec').notNull().default(180),
  teleprompterScript: text('teleprompter_script'),
  pronunciationNotes: text('pronunciation_notes'),
  interviewQuestionsJson: text('interview_questions_json').notNull().default('[]'),
  transitionType: text('transition_type').notNull().default('fade'),
  countdownShowId: integer('countdown_show_id').references(() => countdownShows.id),
  sceneId: integer('scene_id').references(() => broadcastScenes.id),
  segmentTemplateId: integer('segment_template_id').references(() => segmentTemplates.id),
  sortOrder: integer('sort_order').notNull().default(0),
  autoAdvance: boolean('auto_advance').notNull().default(false),
  status: text('status').notNull().default('pending'), // pending | active | completed
});

export const broadcastSessions = pgTable('broadcast_sessions', {
  id: serial('id').primaryKey(),
  stationId: integer('station_id').references(() => stations.id),
  title: text('title').notNull(),
  hostUid: text('host_uid'),
  hostName: text('host_name').notNull(),
  mode: text('mode').notNull().default('audio_only'), // audio_only | live_video | tv_show | faceless | automated
  status: text('status').notNull().default('idle'), // idle | preview | live | break | standby | ended
  activeSceneId: integer('active_scene_id').references(() => broadcastScenes.id),
  previewSceneId: integer('preview_scene_id').references(() => broadcastScenes.id),
  activeSegmentTemplateId: integer('active_segment_template_id').references(() => segmentTemplates.id),
  activeRundownId: integer('active_rundown_id').references(() => showRundowns.id),
  activeRundownSegmentId: integer('active_rundown_segment_id'),
  activeCountdownId: integer('active_countdown_id').references(() => countdownShows.id),
  activeCountdownPosition: integer('active_countdown_position'),
  cameraEnabled: boolean('camera_enabled').notNull().default(false),
  micEnabled: boolean('mic_enabled').notNull().default(false),
  aiAvatarEnabled: boolean('ai_avatar_enabled').notNull().default(false),
  isRecording: boolean('is_recording').notNull().default(false),
  videoQuality: text('video_quality').notNull().default('1080p'),
  peakAudience: integer('peak_audience').notNull().default(0),
  currentListeners: integer('current_listeners').notNull().default(0),
  currentViewers: integer('current_viewers').notNull().default(0),
  startedAt: timestamp('started_at'),
  endedAt: timestamp('ended_at'),
  healthJson: text('health_json').notNull().default('{}'),
  configJson: text('config_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const guestInvites = pgTable('guest_invites', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id').references(() => broadcastSessions.id),
  inviteToken: text('invite_token').notNull().unique(),
  guestName: text('guest_name').notNull(),
  guestEmail: text('guest_email'),
  roleLabel: text('role_label').notNull().default('guest'), // guest | co_host
  status: text('status').notNull().default('invited'), // invited | waiting_room | approved | on_air | removed | left
  consentSigned: boolean('consent_signed').notNull().default(false),
  consentSignedAt: text('consent_signed_at'),
  micMuted: boolean('mic_muted').notNull().default(false),
  cameraEnabled: boolean('camera_enabled').notNull().default(true),
  gainLevel: integer('gain_level').notNull().default(85),
  onStageOrder: integer('on_stage_order').notNull().default(0),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const broadcastRecordings = pgTable('broadcast_recordings', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id').references(() => broadcastSessions.id),
  stationId: integer('station_id').references(() => stations.id),
  title: text('title').notNull(),
  recordingType: text('recording_type').notNull().default('full_show'), // full_show | audio_only | video | segment | clip
  mediaUrl: text('media_url'),
  thumbnailUrl: text('thumbnail_url'),
  durationSec: integer('duration_sec').notNull().default(0),
  chaptersJson: text('chapters_json').notNull().default('[]'),
  captionsText: text('captions_text'),
  rightsCleared: boolean('rights_cleared').notNull().default(false),
  isPublishedVod: boolean('is_published_vod').notNull().default(false),
  approvedByEmail: text('approved_by_email'),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const liveChatMessages = pgTable('live_chat_messages', {
  id: serial('id').primaryKey(),
  stationId: integer('station_id').references(() => stations.id),
  sessionId: integer('session_id').references(() => broadcastSessions.id),
  authorUid: text('author_uid'),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull().default('viewer'),
  message: text('message').notNull(),
  kind: text('kind').notNull().default('chat'), // chat | reaction | backstage | system
  moderatedStatus: text('moderated_status').notNull().default('visible'), // visible | hidden | deleted | pinned
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const livePolls = pgTable('live_polls', {
  id: serial('id').primaryKey(),
  stationId: integer('station_id').references(() => stations.id),
  sessionId: integer('session_id').references(() => broadcastSessions.id),
  question: text('question').notNull(),
  optionsJson: text('options_json').notNull().default('[]'),
  status: text('status').notNull().default('active'), // active | closed
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const livePollVotes = pgTable('live_poll_votes', {
  id: serial('id').primaryKey(),
  pollId: integer('poll_id')
    .references(() => livePolls.id)
    .notNull(),
  voterKey: text('voter_key').notNull(),
  optionId: text('option_id').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const songRequests = pgTable('song_requests', {
  id: serial('id').primaryKey(),
  stationId: integer('station_id').references(() => stations.id),
  requesterName: text('requester_name').notNull(),
  trackTitle: text('track_title').notNull(),
  artistName: text('artist_name').notNull(),
  dedicationNote: text('dedication_note'),
  status: text('status').notNull().default('pending'), // pending | queued | played | declined
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const viewerSessions = pgTable('viewer_sessions', {
  id: serial('id').primaryKey(),
  clientKey: text('client_key').notNull(),
  stationId: integer('station_id').references(() => stations.id),
  sessionId: integer('session_id').references(() => broadcastSessions.id),
  mode: text('mode').notNull().default('listen'), // listen | watch
  deviceCategory: text('device_category').notNull().default('desktop'), // desktop | mobile | tablet
  regionLabel: text('region_label').notNull().default('Global'),
  durationSec: integer('duration_sec').notNull().default(0),
  bufferingEvents: integer('buffering_events').notNull().default(0),
  commercialImpressions: integer('commercial_impressions').notNull().default(0),
  active: boolean('active').notNull().default(true),
  lastHeartbeatAt: timestamp('last_heartbeat_at').defaultNow().notNull(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
});

export const broadcastIncidents = pgTable('broadcast_incidents', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id').references(() => broadcastSessions.id),
  incidentType: text('incident_type').notNull(),
  severity: text('severity').notNull().default('warning'),
  summary: text('summary').notNull(),
  autoActionTaken: text('auto_action_taken').notNull(),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const blockedChatUsers = pgTable('blocked_chat_users', {
  id: serial('id').primaryKey(),
  stationId: integer('station_id').references(() => stations.id),
  targetNameOrUid: text('target_name_or_uid').notNull(),
  reason: text('reason'),
  blockedByEmail: text('blocked_by_email').notNull(),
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
