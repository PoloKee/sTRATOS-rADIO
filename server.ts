import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  artists,
  auditLogs,
  awardVotes,
  awardsNominees,
  collabRequests,
  communityPosts,
  listeningHistory,
  notifications,
  playlists,
  producers,
  promotions,
  stations,
  tracks,
  users,
  userFavorites,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import {
  type AuthRequest,
  optionalAuth,
  requireAdmin,
  requireAuth,
} from './src/middleware/auth.ts';
import {
  analyzeTrackSubmission,
  generateStationSchedule,
  recommendDiscovery,
} from './src/lib/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '15mb' }));

let seedPromise: Promise<void> | null = null;
async function ensureSeededOnRequest() {
  if (!seedPromise) {
    seedPromise = ensureDatabaseSeeded().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/')) return true;
  if (url.startsWith('data:audio/') || url.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) +
    '-' +
    Math.random().toString(36).slice(2, 6)
  );
}

async function logAdminAction(
  actor: { uid: string; email: string },
  action: string,
  entityType: string,
  entityId: string | number | null,
  details: string,
) {
  try {
    await db.insert(auditLogs).values({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action,
      entityType,
      entityId: entityId !== null ? String(entityId) : null,
      details,
    });
  } catch (err) {
    console.error('Failed to record audit log:', err);
  }
}

// Health check (no DB probe)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'STRATOS RADIO', timestamp: new Date().toISOString() });
});

// Complete public + contextual bootstrap endpoint
app.get('/api/bootstrap', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnRequest();

    const [
      stationRows,
      artistRows,
      producerRows,
      trackRows,
      playlistRows,
      nomineeRows,
      postRows,
    ] = await Promise.all([
      db.select().from(stations).orderBy(desc(stations.featured), desc(stations.listenersCount)),
      db.select().from(artists).orderBy(desc(artists.artistOfTheWeek), desc(artists.monthlyListeners)),
      db.select().from(producers).orderBy(desc(producers.featured), desc(producers.radioPlacements)),
      db.select().from(tracks).orderBy(desc(tracks.playsCount), desc(tracks.createdAt)),
      db.select().from(playlists).orderBy(desc(playlists.isCurated), desc(playlists.createdAt)),
      db.select().from(awardsNominees).orderBy(awardsNominees.category, desc(awardsNominees.votesCount)),
      db.select().from(communityPosts).orderBy(desc(communityPosts.createdAt)),
    ]);

    let favorites: typeof userFavorites.$inferSelect[] = [];
    let history: typeof listeningHistory.$inferSelect[] = [];
    let userNotifs: typeof notifications.$inferSelect[] = [];
    let userVotes: typeof awardVotes.$inferSelect[] = [];
    let myPromotions: typeof promotions.$inferSelect[] = [];
    let myCollabs: typeof collabRequests.$inferSelect[] = [];

    if (req.dbUser) {
      const uid = req.dbUser.uid;
      [favorites, history, userNotifs, userVotes, myPromotions, myCollabs] =
        await Promise.all([
          db.select().from(userFavorites).where(eq(userFavorites.userUid, uid)),
          db
            .select()
            .from(listeningHistory)
            .where(eq(listeningHistory.userUid, uid))
            .orderBy(desc(listeningHistory.playedAt))
            .limit(30),
          db
            .select()
            .from(notifications)
            .where(eq(notifications.userUid, uid))
            .orderBy(desc(notifications.createdAt))
            .limit(30),
          db.select().from(awardVotes).where(eq(awardVotes.userUid, uid)),
          db
            .select()
            .from(promotions)
            .where(eq(promotions.userUid, uid))
            .orderBy(desc(promotions.createdAt)),
          db
            .select()
            .from(collabRequests)
            .where(eq(collabRequests.senderUid, uid))
            .orderBy(desc(collabRequests.createdAt)),
        ]);
    }

    const visiblePlaylists = playlistRows.filter(
      (p) => p.isCurated || (req.dbUser && p.userUid === req.dbUser.uid),
    );

    const visibleTracks = trackRows.filter(
      (t) =>
        t.submissionStatus === 'broadcasting' ||
        t.submissionStatus === 'scheduled' ||
        (req.dbUser &&
          (t.submittedByUid === req.dbUser.uid ||
            req.dbUser.role === 'admin' ||
            req.dbUser.role === 'moderator')),
    );

    res.json({
      user: req.dbUser || null,
      stations: stationRows,
      artists: artistRows,
      producers: producerRows,
      tracks: visibleTracks,
      playlists: visiblePlaylists,
      awardsNominees: nomineeRows,
      communityPosts: postRows,
      favorites,
      listeningHistory: history,
      notifications: userNotifs,
      userVotes,
      promotions: myPromotions,
      collabRequests: myCollabs,
    });
  } catch (error) {
    console.error('Bootstrap error:', error);
    res.status(500).json({ error: 'Unable to load broadcast network data. Please try again.' });
  }
});

// Current User Profile & Role Switch (Listener / Artist / Producer)
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  res.json({ user: req.dbUser });
});

const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(80).optional(),
  bio: z.string().max(600).optional(),
  location: z.string().max(100).optional(),
  role: z.enum(['listener', 'artist', 'producer']).optional(),
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid profile update payload.' });
    }
    const uid = req.dbUser!.uid;
    const nextRole =
      req.dbUser!.role === 'admin' || req.dbUser!.role === 'moderator'
        ? req.dbUser!.role
        : parsed.data.role ?? req.dbUser!.role;

    const updated = await db
      .update(users)
      .set({
        displayName: parsed.data.displayName ?? req.dbUser!.displayName,
        bio: parsed.data.bio ?? req.dbUser!.bio,
        location: parsed.data.location ?? req.dbUser!.location,
        role: nextRole,
      })
      .where(eq(users.uid, uid))
      .returning();

    res.json({ user: updated[0] });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Record play & listening history
app.post('/api/plays', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      trackId: z.number().int().positive().optional(),
      stationId: z.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid play payload.' });

    if (parsed.data.trackId) {
      await db
        .update(tracks)
        .set({ playsCount: sql`${tracks.playsCount} + 1` })
        .where(eq(tracks.id, parsed.data.trackId));
    }
    if (parsed.data.stationId) {
      await db
        .update(stations)
        .set({ totalPlays: sql`${stations.totalPlays} + 1` })
        .where(eq(stations.id, parsed.data.stationId));
    }
    if (req.dbUser && (parsed.data.trackId || parsed.data.stationId)) {
      await db.insert(listeningHistory).values({
        userUid: req.dbUser.uid,
        trackId: parsed.data.trackId ?? null,
        stationId: parsed.data.stationId ?? null,
      });
    }
    res.json({ recorded: true });
  } catch (error) {
    console.error('Record play error:', error);
    res.status(500).json({ error: 'Could not record play telemetry.' });
  }
});

// Toggle Favorite (track | station | artist)
app.post('/api/favorites/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      itemType: z.enum(['track', 'station', 'artist']),
      itemId: z.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid favorite request.' });

    const uid = req.dbUser!.uid;
    const { itemType, itemId } = parsed.data;

    const existing = await db
      .select()
      .from(userFavorites)
      .where(
        and(
          eq(userFavorites.userUid, uid),
          eq(userFavorites.itemType, itemType),
          eq(userFavorites.itemId, itemId),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      await db.delete(userFavorites).where(eq(userFavorites.id, existing[0].id));
      if (itemType === 'track') {
        await db
          .update(tracks)
          .set({ favoritesCount: sql`GREATEST(${tracks.favoritesCount} - 1, 0)` })
          .where(eq(tracks.id, itemId));
      } else if (itemType === 'artist') {
        await db
          .update(artists)
          .set({ followersCount: sql`GREATEST(${artists.followersCount} - 1, 0)` })
          .where(eq(artists.id, itemId));
      }
      return res.json({ favorited: false });
    }

    await db.insert(userFavorites).values({ userUid: uid, itemType, itemId });
    if (itemType === 'track') {
      await db
        .update(tracks)
        .set({ favoritesCount: sql`${tracks.favoritesCount} + 1` })
        .where(eq(tracks.id, itemId));
    } else if (itemType === 'artist') {
      await db
        .update(artists)
        .set({ followersCount: sql`${artists.followersCount} + 1` })
        .where(eq(artists.id, itemId));
    }
    res.json({ favorited: true });
  } catch (error) {
    console.error('Toggle favorite error:', error);
    res.status(500).json({ error: 'Could not update favorites.' });
  }
});

// Create / Update Listener Custom Playlists
app.post('/api/playlists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100),
      description: z.string().max(400).optional(),
      trackIds: z.array(z.number().int().positive()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid playlist details.' });

    const inserted = await db
      .insert(playlists)
      .values({
        userUid: req.dbUser!.uid,
        name: parsed.data.name,
        description: parsed.data.description || '',
        trackIds: JSON.stringify(parsed.data.trackIds),
        isCurated: false,
      })
      .returning();

    res.status(201).json({ playlist: inserted[0] });
  } catch (error) {
    console.error('Create playlist error:', error);
    res.status(500).json({ error: 'Could not create playlist.' });
  }
});

app.patch('/api/playlists/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid playlist ID.' });

    const existing = await db.select().from(playlists).where(eq(playlists.id, id)).limit(1);
    if (!existing.length) return res.status(404).json({ error: 'Playlist not found.' });
    if (existing[0].userUid !== req.dbUser!.uid && req.dbUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to modify this playlist.' });
    }

    const schema = z.object({
      name: z.string().min(2).max(100).optional(),
      trackIds: z.array(z.number().int().positive()).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid playlist update.' });

    const updated = await db
      .update(playlists)
      .set({
        name: parsed.data.name ?? existing[0].name,
        trackIds: parsed.data.trackIds
          ? JSON.stringify(parsed.data.trackIds)
          : existing[0].trackIds,
      })
      .where(eq(playlists.id, id))
      .returning();

    res.json({ playlist: updated[0] });
  } catch (error) {
    console.error('Update playlist error:', error);
    res.status(500).json({ error: 'Could not update playlist.' });
  }
});

// Artist Profile Registration / Creation
app.post('/api/artists', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100),
      bio: z.string().min(10).max(1200),
      genres: z.string().min(2).max(200),
      region: z.string().min(2).max(100),
      upcomingRelease: z.string().max(180).optional(),
      socialHandle: z.string().max(120).optional(),
      avatarUrl: z.string().max(3_000_000).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please complete all required artist profile fields.' });
    if (!isSafeUrl(parsed.data.avatarUrl)) {
      return res.status(400).json({ error: 'Invalid avatar URL format.' });
    }

    const inserted = await db
      .insert(artists)
      .values({
        userId: req.dbUser!.id,
        slug: slugify(parsed.data.name),
        name: parsed.data.name,
        bio: parsed.data.bio,
        genres: parsed.data.genres,
        region: parsed.data.region,
        upcomingRelease: parsed.data.upcomingRelease || null,
        socialLinks: parsed.data.socialHandle
          ? JSON.stringify({ handle: parsed.data.socialHandle })
          : null,
        avatarUrl: parsed.data.avatarUrl || null,
      })
      .returning();

    if (req.dbUser!.role === 'listener') {
      await db.update(users).set({ role: 'artist' }).where(eq(users.id, req.dbUser!.id));
    }

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: 'Artist Profile Published',
      body: `Your STRATOS RADIO artist profile "${parsed.data.name}" is now live in the Global Artist Directory.`,
    });

    res.status(201).json({ artist: inserted[0] });
  } catch (error) {
    console.error('Create artist error:', error);
    res.status(500).json({ error: 'Failed to publish artist profile.' });
  }
});

// Producer Profile Registration / Creation
app.post('/api/producers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100),
      bio: z.string().min(10).max(1200),
      specialties: z.string().min(2).max(240),
      dawTools: z.string().min(2).max(240),
      region: z.string().min(2).max(100),
      openForCollab: z.boolean().default(true),
      portfolioUrl: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please complete all required producer portfolio fields.' });
    if (!isSafeUrl(parsed.data.portfolioUrl)) {
      return res.status(400).json({ error: 'Invalid portfolio URL.' });
    }

    const inserted = await db
      .insert(producers)
      .values({
        userId: req.dbUser!.id,
        slug: slugify(parsed.data.name),
        name: parsed.data.name,
        bio: parsed.data.bio,
        specialties: parsed.data.specialties,
        dawTools: parsed.data.dawTools,
        region: parsed.data.region,
        openForCollab: parsed.data.openForCollab,
        portfolioUrl: parsed.data.portfolioUrl || null,
      })
      .returning();

    if (req.dbUser!.role === 'listener') {
      await db.update(users).set({ role: 'producer' }).where(eq(users.id, req.dbUser!.id));
    }

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: 'Producer Portfolio Published',
      body: `Your producer portfolio "${parsed.data.name}" is now discoverable for artist collaborations.`,
    });

    res.status(201).json({ producer: inserted[0] });
  } catch (error) {
    console.error('Create producer error:', error);
    res.status(500).json({ error: 'Failed to publish producer portfolio.' });
  }
});

// Track / Beat Submission Workflow (with Rights Declarations)
const trackSubmissionSchema = z.object({
  title: z.string().min(2).max(120),
  artistName: z.string().min(2).max(100),
  featuredArtists: z.string().max(160).optional(),
  producerName: z.string().max(100).optional(),
  stationId: z.number().int().positive().optional().nullable(),
  desiredChannels: z.string().min(2).max(260),
  genre: z.string().min(2).max(80),
  subgenre: z.string().max(80).optional(),
  mood: z.string().min(2).max(60),
  language: z.string().min(2).max(60).default('English'),
  releaseDate: z.string().min(4).max(30),
  durationSec: z.number().int().min(30).max(900).default(200),
  bpm: z.number().int().min(50).max(220).default(120),
  musicalKey: z.string().max(12).default('Cm'),
  explicit: z.boolean().default(false),
  isInstrumental: z.boolean().default(false),
  isPremiere: z.boolean().default(false),
  audioUrl: z.string().max(12_000_000).optional().nullable(),
  artworkUrl: z.string().max(4_000_000).optional().nullable(),
  description: z.string().max(1500).optional(),
  lyrics: z.string().max(4000).optional(),
  aiToolsUsed: z.string().max(300).optional(),
  rightsOwnership: z.literal(true),
  rightsDistribution: z.literal(true),
  rightsSampleCleared: z.literal(true),
  rightsAiLicensed: z.literal(true),
  submissionStatus: z.enum(['draft', 'submitted']).default('submitted'),
});

app.post('/api/tracks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = trackSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Complete all required metadata and rights authorization declarations before submitting.',
      });
    }
    if (!isSafeUrl(parsed.data.audioUrl) || !isSafeUrl(parsed.data.artworkUrl)) {
      return res.status(400).json({ error: 'Invalid audio or artwork URL.' });
    }

    const inserted = await db
      .insert(tracks)
      .values({
        ...parsed.data,
        stationId: parsed.data.stationId ?? null,
        audioUrl: parsed.data.audioUrl || null,
        artworkUrl: parsed.data.artworkUrl || null,
        submittedByUid: req.dbUser!.uid,
      })
      .returning();

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: `Track ${parsed.data.submissionStatus === 'draft' ? 'Saved as Draft' : 'Submitted for Broadcast Review'}`,
      body: `"${parsed.data.title}" (${parsed.data.genre}) has been logged with full rights clearance and queued for programming review.`,
    });

    res.status(201).json({ track: inserted[0] });
  } catch (error) {
    console.error('Submit track error:', error);
    res.status(500).json({ error: 'Could not save music submission.' });
  }
});

// Collaboration Requests (Artist -> Producer)
app.post('/api/collab-requests', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      producerId: z.number().int().positive(),
      projectTitle: z.string().min(3).max(120),
      message: z.string().min(10).max(1000),
      budgetTier: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please complete the collaboration inquiry.' });

    const inserted = await db
      .insert(collabRequests)
      .values({
        producerId: parsed.data.producerId,
        senderUid: req.dbUser!.uid,
        senderName: req.dbUser!.displayName,
        projectTitle: parsed.data.projectTitle,
        message: parsed.data.message,
        budgetTier: parsed.data.budgetTier || '50/50 Master Split',
      })
      .returning();

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: 'Collaboration Request Sent',
      body: `Your inquiry for "${parsed.data.projectTitle}" was dispatched to the producer studio inbox.`,
    });

    res.status(201).json({ collabRequest: inserted[0] });
  } catch (error) {
    console.error('Collab request error:', error);
    res.status(500).json({ error: 'Could not send collaboration request.' });
  }
});

// AI Music Awards Voting (1 vote per category per user)
app.post('/api/awards/vote', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({ nomineeId: z.number().int().positive() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid nominee.' });

    const nominee = await db
      .select()
      .from(awardsNominees)
      .where(eq(awardsNominees.id, parsed.data.nomineeId))
      .limit(1);
    if (!nominee.length) return res.status(404).json({ error: 'Nominee not found.' });

    const category = nominee[0].category;
    const uid = req.dbUser!.uid;

    const existingVote = await db
      .select()
      .from(awardVotes)
      .where(and(eq(awardVotes.userUid, uid), eq(awardVotes.category, category)))
      .limit(1);

    if (existingVote.length > 0) {
      if (existingVote[0].nomineeId === nominee[0].id) {
        return res.json({ alreadyVoted: true, category, nomineeId: nominee[0].id });
      }
      // Switch vote cleanly
      await db
        .update(awardsNominees)
        .set({ votesCount: sql`GREATEST(${awardsNominees.votesCount} - 1, 0)` })
        .where(eq(awardsNominees.id, existingVote[0].nomineeId));
      await db
        .update(awardVotes)
        .set({ nomineeId: nominee[0].id })
        .where(eq(awardVotes.id, existingVote[0].id));
    } else {
      await db.insert(awardVotes).values({
        userUid: uid,
        category,
        nomineeId: nominee[0].id,
      });
    }

    const updated = await db
      .update(awardsNominees)
      .set({ votesCount: sql`${awardsNominees.votesCount} + 1` })
      .where(eq(awardsNominees.id, nominee[0].id))
      .returning();

    res.json({ nominee: updated[0] });
  } catch (error) {
    console.error('Award vote error:', error);
    res.status(500).json({ error: 'Failed to cast award vote.' });
  }
});

// Community Posts (Collab board, Discussions, Newsroom)
app.post('/api/community', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      postType: z.enum(['collab', 'discussion', 'challenge', 'event', 'news', 'video', 'takeover']),
      title: z.string().min(4).max(160),
      body: z.string().min(10).max(2000),
      genre: z.string().max(80).optional(),
      scheduledDate: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid post submission.' });

    // Only admins/moderators can publish official network newsroom or takeovers
    if (
      ['news', 'takeover', 'event'].includes(parsed.data.postType) &&
      req.dbUser!.role !== 'admin' &&
      req.dbUser!.role !== 'moderator'
    ) {
      return res.status(403).json({ error: 'Editorial privileges required for official announcements.' });
    }

    const inserted = await db
      .insert(communityPosts)
      .values({
        postType: parsed.data.postType,
        title: parsed.data.title,
        body: parsed.data.body,
        authorName: req.dbUser!.displayName,
        authorUid: req.dbUser!.uid,
        genre: parsed.data.genre || 'General',
        scheduledDate: parsed.data.scheduledDate || 'Just Posted',
      })
      .returning();

    res.status(201).json({ post: inserted[0] });
  } catch (error) {
    console.error('Community post error:', error);
    res.status(500).json({ error: 'Could not publish community post.' });
  }
});

app.post('/api/community/:id/like', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid post ID.' });
    const updated = await db
      .update(communityPosts)
      .set({ likesCount: sql`${communityPosts.likesCount} + 1` })
      .where(eq(communityPosts.id, id))
      .returning();
    res.json({ post: updated[0] });
  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({ error: 'Failed to endorse post.' });
  }
});

// Artist Promotion Marketplace (Transparently separated from organic rotation)
const PROMO_PACKAGES: Record<string, number> = {
  'Featured Artist Placement (7 Days)': 149,
  'Sponsored Station Spotlight': 249,
  'Global Release Premiere Campaign': 399,
  'Homepage Marquee Feature': 499,
  'Sponsored Editorial Interview': 199,
  'Music Video Network Spotlight': 299,
};

app.post('/api/promotions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      artistName: z.string().min(2).max(100),
      packageType: z.string().min(3).max(120),
      targetStationId: z.number().int().positive().optional().nullable(),
      notes: z.string().max(800).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success || !(parsed.data.packageType in PROMO_PACKAGES)) {
      return res.status(400).json({ error: 'Please select a valid promotion package.' });
    }

    const priceUsd = PROMO_PACKAGES[parsed.data.packageType];
    const inserted = await db
      .insert(promotions)
      .values({
        userUid: req.dbUser!.uid,
        artistName: parsed.data.artistName,
        packageType: parsed.data.packageType,
        targetStationId: parsed.data.targetStationId ?? null,
        notes: parsed.data.notes || '',
        priceUsd,
        status: 'pending_review',
      })
      .returning();

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: 'Promotional Campaign Queued',
      body: `Your "${parsed.data.packageType}" request ($${priceUsd}) is pending editorial compliance review. Sponsored placements are clearly disclosed on-air.`,
    });

    res.status(201).json({ promotion: inserted[0] });
  } catch (error) {
    console.error('Promotion request error:', error);
    res.status(500).json({ error: 'Could not submit promotion campaign.' });
  }
});

// Mark notifications read
app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.userUid, req.dbUser!.uid));
    res.json({ ok: true });
  } catch (error) {
    console.error('Notifications read error:', error);
    res.status(500).json({ error: 'Could not update notifications.' });
  }
});

// ============================================================
// SERVER-SIDE GEMINI AI PROGRAMMING & DISCOVERY ENDPOINTS
// ============================================================
app.post('/api/ai/analyze-track', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      title: z.string().min(1).max(120),
      artistName: z.string().min(1).max(100),
      genre: z.string().min(1).max(80),
      subgenre: z.string().max(80).optional(),
      mood: z.string().min(1).max(60),
      bpm: z.number().int().min(40).max(240).default(120),
      description: z.string().max(1500).optional(),
      lyrics: z.string().max(4000).optional(),
      aiToolsUsed: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Provide track title, genre, and mood for AI analysis.' });

    const [stationRows, trackRows] = await Promise.all([
      db.select({ id: stations.id, name: stations.name, genre: stations.genre, mood: stations.mood }).from(stations),
      db.select({ title: tracks.title }).from(tracks).limit(100),
    ]);

    const analysis = await analyzeTrackSubmission({
      ...parsed.data,
      availableStations: stationRows,
      existingTitles: trackRows.map((t) => t.title),
    });

    res.json({ analysis });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'AI track analysis failed.';
    console.error('AI analyze-track error:', error);
    res.status(502).json({ error: msg });
  }
});

app.post('/api/ai/discover', async (req, res) => {
  try {
    const schema = z.object({ prompt: z.string().min(3).max(400) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a mood, genre, or listening request.' });

    await ensureSeededOnRequest();
    const [stationRows, trackRows] = await Promise.all([
      db.select({
        id: stations.id,
        name: stations.name,
        genre: stations.genre,
        mood: stations.mood,
        description: stations.description,
      }).from(stations),
      db
        .select({
          id: tracks.id,
          title: tracks.title,
          artistName: tracks.artistName,
          genre: tracks.genre,
          mood: tracks.mood,
        })
        .from(tracks)
        .where(eq(tracks.submissionStatus, 'broadcasting'))
        .limit(40),
    ]);

    const recommendation = await recommendDiscovery({
      moodPrompt: parsed.data.prompt,
      stations: stationRows,
      tracks: trackRows,
    });

    res.json({ recommendation });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'AI discovery engine unavailable.';
    console.error('AI discover error:', error);
    res.status(502).json({ error: msg });
  }
});

// ============================================================
// ADMINISTRATOR CONTROL CENTER ENDPOINTS (RBAC Protected)
// ============================================================
app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [
      allUsers,
      allTracks,
      allStations,
      allArtists,
      allProducers,
      allPromotions,
      recentAudit,
    ] = await Promise.all([
      db.select().from(users).orderBy(desc(users.createdAt)),
      db.select().from(tracks).orderBy(desc(tracks.createdAt)),
      db.select().from(stations).orderBy(stations.name),
      db.select().from(artists),
      db.select().from(producers),
      db.select().from(promotions).orderBy(desc(promotions.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50),
    ]);

    const liveListeners = allStations
      .filter((s) => s.status === 'live')
      .reduce((acc, s) => acc + s.listenersCount, 0);
    const totalPlays = allStations.reduce((acc, s) => acc + s.totalPlays, 0);
    const pendingApprovals = allTracks.filter(
      (t) => t.submissionStatus === 'submitted' || t.submissionStatus === 'under_review',
    ).length;

    res.json({
      metrics: {
        totalUsers: allUsers.length,
        totalArtists: allArtists.length,
        totalProducers: allProducers.length,
        totalSubmissions: allTracks.length,
        activeChannels: allStations.filter((s) => s.status === 'live').length,
        tracksInRotation: allTracks.filter((t) => t.submissionStatus === 'broadcasting').length,
        liveListeners,
        totalPlays,
        pendingApprovals,
      },
      users: allUsers,
      tracks: allTracks,
      stations: allStations,
      promotions: allPromotions,
      auditLogs: recentAudit,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Could not load administrator control center.' });
  }
});

// Admin Review / Approve / Reject / Assign Track
app.patch('/api/admin/tracks/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid track ID.' });

    const schema = z.object({
      submissionStatus: z.enum([
        'draft',
        'submitted',
        'under_review',
        'approved',
        'rejected',
        'scheduled',
        'broadcasting',
        'archived',
      ]),
      stationId: z.number().int().positive().nullable().optional(),
      reviewNotes: z.string().max(600).optional(),
      isEditorPick: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid review update.' });

    const existing = await db.select().from(tracks).where(eq(tracks.id, id)).limit(1);
    if (!existing.length) return res.status(404).json({ error: 'Track not found.' });

    const updated = await db
      .update(tracks)
      .set({
        submissionStatus: parsed.data.submissionStatus,
        stationId:
          parsed.data.stationId !== undefined
            ? parsed.data.stationId
            : existing[0].stationId,
        reviewNotes: parsed.data.reviewNotes ?? existing[0].reviewNotes,
        isEditorPick: parsed.data.isEditorPick ?? existing[0].isEditorPick,
      })
      .where(eq(tracks.id, id))
      .returning();

    if (existing[0].submittedByUid) {
      await db.insert(notifications).values({
        userUid: existing[0].submittedByUid,
        title: `Submission Update: ${parsed.data.submissionStatus.replace('_', ' ').toUpperCase()}`,
        body: `"${existing[0].title}" status changed to ${parsed.data.submissionStatus.replace('_', ' ')}.${parsed.data.reviewNotes ? ` Note: ${parsed.data.reviewNotes}` : ''}`,
      });
    }

    await logAdminAction(
      req.dbUser!,
      `TRACK_${parsed.data.submissionStatus.toUpperCase()}`,
      'track',
      id,
      `Updated "${existing[0].title}" to ${parsed.data.submissionStatus}`,
    );

    res.json({ track: updated[0] });
  } catch (error) {
    console.error('Admin track update error:', error);
    res.status(500).json({ error: 'Failed to update track status.' });
  }
});

// Admin Create New Station Dynamically (No Code Changes)
app.post('/api/admin/stations', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(3).max(80),
      category: z.enum(['main', 'specialty']).default('main'),
      genre: z.string().min(2).max(60),
      mood: z.string().min(2).max(60),
      energy: z.enum(['Chill', 'Mid-Tempo', 'High Energy', 'Peak']).default('High Energy'),
      region: z.string().min(2).max(60).default('Global'),
      accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#3B82F6'),
      description: z.string().min(10).max(500),
      programmingMode: z.string().max(80).default('Continuous Rotation'),
      rotationRule: z.string().max(240).default('60% Established / 40% Emerging Artists'),
      bpmBase: z.number().int().min(60).max(190).default(120),
      musicalKey: z.string().max(10).default('Cm'),
      synthPreset: z.enum(['electronic', 'hiphop', 'lofi', 'pop', 'rock', 'afro', 'ambient']).default('electronic'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Please complete all station specifications.' });

    const inserted = await db
      .insert(stations)
      .values({
        ...parsed.data,
        slug: slugify(parsed.data.name),
        status: 'live',
      })
      .returning();

    await logAdminAction(
      req.dbUser!,
      'STATION_CREATED',
      'station',
      inserted[0].id,
      `Launched radio station "${parsed.data.name}" (${parsed.data.genre})`,
    );

    res.status(201).json({ station: inserted[0] });
  } catch (error) {
    console.error('Admin create station error:', error);
    res.status(500).json({ error: 'Could not launch new radio station.' });
  }
});

app.patch('/api/admin/stations/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid station ID.' });

    const schema = z.object({
      status: z.enum(['live', 'scheduled', 'maintenance', 'disabled']).optional(),
      programmingMode: z.string().max(80).optional(),
      rotationRule: z.string().max(260).optional(),
      featured: z.boolean().optional(),
      submissionEligible: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid station update.' });

    const updated = await db
      .update(stations)
      .set(parsed.data)
      .where(eq(stations.id, id))
      .returning();

    if (!updated.length) return res.status(404).json({ error: 'Station not found.' });

    await logAdminAction(
      req.dbUser!,
      'STATION_UPDATED',
      'station',
      id,
      `Updated "${updated[0].name}" (${parsed.data.status || parsed.data.programmingMode || 'settings'})`,
    );

    res.json({ station: updated[0] });
  } catch (error) {
    console.error('Admin update station error:', error);
    res.status(500).json({ error: 'Could not update station configuration.' });
  }
});

// Admin User Role & Suspension Management
app.patch('/api/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid user ID.' });

    const schema = z.object({
      role: z.enum(['listener', 'artist', 'producer', 'moderator', 'admin']).optional(),
      suspended: z.boolean().optional(),
      verified: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid user update.' });

    const updated = await db
      .update(users)
      .set(parsed.data)
      .where(eq(users.id, id))
      .returning();

    if (!updated.length) return res.status(404).json({ error: 'User not found.' });

    await logAdminAction(
      req.dbUser!,
      'USER_UPDATED',
      'user',
      id,
      `Updated ${updated[0].email} -> role=${updated[0].role}, suspended=${updated[0].suspended}`,
    );

    res.json({ user: updated[0] });
  } catch (error) {
    console.error('Admin update user error:', error);
    res.status(500).json({ error: 'Failed to update user permissions.' });
  }
});

// Admin AI Programming Engine Schedule Generator
app.post('/api/admin/ai-schedule', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      stationId: z.number().int().positive(),
      programmingMode: z.string().min(2).max(80),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Select a station and programming mode.' });

    const stationRows = await db
      .select()
      .from(stations)
      .where(eq(stations.id, parsed.data.stationId))
      .limit(1);
    if (!stationRows.length) return res.status(404).json({ error: 'Station not found.' });

    const broadcastTracks = await db
      .select()
      .from(tracks)
      .where(eq(tracks.submissionStatus, 'broadcasting'));

    const schedule = await generateStationSchedule({
      stationName: stationRows[0].name,
      genre: stationRows[0].genre,
      programmingMode: parsed.data.programmingMode,
      rotationRule: stationRows[0].rotationRule,
      tracks: broadcastTracks.map((t) => ({
        id: t.id,
        title: t.title,
        artistName: t.artistName,
        bpm: t.bpm,
        mood: t.mood,
        playsCount: t.playsCount,
        isPremiere: t.isPremiere,
      })),
    });

    await logAdminAction(
      req.dbUser!,
      'AI_SCHEDULE_GENERATED',
      'station',
      stationRows[0].id,
      `Generated "${schedule.blockTitle}" for ${stationRows[0].name}`,
    );

    res.json({ schedule });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'AI programming schedule failed.';
    console.error('Admin AI schedule error:', error);
    res.status(502).json({ error: msg });
  }
});

// Admin Promotion Campaign Approval
app.patch('/api/admin/promotions/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid campaign ID.' });

    const schema = z.object({
      status: z.enum(['pending_review', 'active', 'completed', 'rejected']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status.' });

    const updated = await db
      .update(promotions)
      .set({ status: parsed.data.status })
      .where(eq(promotions.id, id))
      .returning();

    if (!updated.length) return res.status(404).json({ error: 'Promotion campaign not found.' });

    await logAdminAction(
      req.dbUser!,
      'PROMOTION_UPDATED',
      'promotion',
      id,
      `Campaign "${updated[0].packageType}" for ${updated[0].artistName} -> ${parsed.data.status}`,
    );

    res.json({ promotion: updated[0] });
  } catch (error) {
    console.error('Admin promotion update error:', error);
    res.status(500).json({ error: 'Failed to update campaign.' });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STRATOS RADIO server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
