import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  artistApplications,
  artists,
  assistantConversations,
  assistantKnowledge,
  auditLogs,
  awardVotes,
  awardsNominees,
  broadcastSchedules,
  collabRequests,
  communityPosts,
  copyrightDisputes,
  emailDispatches,
  frontpageUploads,
  legalDocuments,
  listeningHistory,
  networkInquiries,
  notifications,
  playlists,
  premiereRequests,
  producers,
  promotionalItems,
  promotions,
  royaltySplits,
  signedAgreements,
  siteSettings,
  stationFieldRegistry,
  stationTemplates,
  stations,
  syncLicensingOffers,
  trackComments,
  tracks,
  users,
  userFavorites,
} from './src/db/schema.ts';
import { ensureDatabaseSeeded } from './src/db/seed.ts';
import { DEFAULT_SITE_CMS_CONFIG, mergeSiteCmsConfig, type SiteCmsConfig } from './src/lib/siteCmsDefaults.ts';
import {
  type AuthRequest,
  INITIAL_ADMIN_EMAIL,
  TOP_SUPER_ADMIN_EMAIL,
  ensureTopAdminArtistProfile,
  hashPassword,
  isAdminRole,
  isInitialAdminEmail,
  isSuperAdminRole,
  isTopSuperAdminEmail,
  issueSessionToken,
  optionalAuth,
  requireAdmin,
  requireAuth,
  toPublicAuthUser,
  verifyEnvAdminPasscode,
  verifyPassword,
} from './src/middleware/auth.ts';
import {
  analyzeTrackSubmission,
  DEFAULT_OLLAMA_MODEL,
  generateStationSchedule,
  recommendDiscovery,
  runSelfTaughtAssistant,
} from './src/lib/ollama.ts';
import { broadcastWsHub } from './src/server/broadcastWs.ts';
import { registerStudioRoutes } from './src/server/studioRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadsDir = path.resolve(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const app = express();
app.use(express.json({ limit: '30mb' }));
app.use('/uploads', express.static(uploadsDir));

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
  if (url.startsWith('/src/assets/') || url.startsWith('/uploads/')) return true;
  if (url.startsWith('data:audio/') || url.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractYouTubeVideoId(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/,
    /^([A-Za-z0-9_-]{11})$/,
  ];
  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

function saveBase64MediaToUploads(
  dataUrl: string,
  kind: 'audio' | 'image',
): string | null {
  const match = dataUrl.match(/^data:(audio|image)\/([a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  const [, mediaType, rawExt, b64] = match;
  if (mediaType !== kind) return null;
  const extMap: Record<string, string> = {
    mpeg: 'mp3',
    mp3: 'mp3',
    wav: 'wav',
    'x-wav': 'wav',
    ogg: 'ogg',
    mp4: 'm4a',
    'x-m4a': 'm4a',
    aac: 'aac',
    flac: 'flac',
    jpeg: 'jpg',
    jpg: 'jpg',
    png: 'png',
    webp: 'webp',
    gif: 'gif',
  };
  const safeExt = extMap[rawExt.toLowerCase()] || (kind === 'audio' ? 'mp3' : 'jpg');
  const fileName = `${kind}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${safeExt}`;
  const filePath = path.resolve(uploadsDir, fileName);
  if (!filePath.startsWith(uploadsDir + path.sep)) {
    throw new Error('Invalid upload target path.');
  }
  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length > 22 * 1024 * 1024) {
    throw new Error('Uploaded file exceeds 22MB size limit.');
  }
  fs.writeFileSync(filePath, buffer);
  return `/uploads/${fileName}`;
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
  res.json({ status: 'ok', service: 'Polo Energy AI Radio Platform', timestamp: new Date().toISOString() });
});

// ============================================================
// CLOUDFLARE-COMPATIBLE AUTHENTICATION & ADMIN BOOTSTRAP API
// ============================================================
app.get('/api/auth/status', async (_req, res) => {
  try {
    await ensureSeededOnRequest();
    const adminPasswordRows = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          sql`${users.role} IN ('super_admin', 'admin')`,
          sql`${users.passwordHash} IS NOT NULL`,
        ),
      )
      .limit(1);

    res.json({
      adminClaimed: adminPasswordRows.length > 0,
      hasEnvAdminPasscode: Boolean(process.env.ADMIN_PASSCODE?.trim()),
      googleOAuthConfigured: Boolean(process.env.VITE_GOOGLE_OAUTH_CLIENT_ID?.trim()),
      topAdminEmail: TOP_SUPER_ADMIN_EMAIL,
    });
  } catch (error) {
    console.error('Auth status check error:', error);
    res.status(500).json({ error: 'Unable to check authentication status.' });
  }
});

app.post('/api/auth/claim-admin', async (req, res) => {
  try {
    await ensureSeededOnRequest();
    if (process.env.ADMIN_PASSCODE?.trim()) {
      return res.status(409).json({
        error: 'Administrator passcode is managed by server environment configuration. Use Sign In.',
      });
    }

    const schema = z.object({
      email: z.string().email().max(160),
      password: z.string().min(8).max(128),
      displayName: z.string().min(2).max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a valid admin email and a password of at least 8 characters.' });
    }

    const lowerEmail = parsed.data.email.trim().toLowerCase();
    if (!isTopSuperAdminEmail(lowerEmail) && !isInitialAdminEmail(lowerEmail)) {
      return res.status(403).json({
        error: `First-run admin claim is restricted to ${TOP_SUPER_ADMIN_EMAIL} or ${INITIAL_ADMIN_EMAIL}.`,
      });
    }

    const passwordHash = hashPassword(parsed.data.password);
    const assignedRole = isTopSuperAdminEmail(lowerEmail) ? 'super_admin' : 'admin';
    const safeName =
      parsed.data.displayName?.trim() ||
      (isTopSuperAdminEmail(lowerEmail) ? 'Polo Energy' : 'Station Administrator');

    const claimedUser = await db.transaction(async (tx) => {
      const existingAdmins = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            sql`${users.role} IN ('super_admin', 'admin')`,
            sql`${users.passwordHash} IS NOT NULL`,
          ),
        )
        .limit(1);

      if (existingAdmins.length > 0) {
        return null;
      }

      const existingRow = await tx
        .select()
        .from(users)
        .where(eq(sql`lower(${users.email})`, lowerEmail))
        .limit(1);

      if (existingRow.length > 0) {
        const updated = await tx
          .update(users)
          .set({
            passwordHash,
            displayName: safeName,
            role: assignedRole,
            verified: true,
            suspended: false,
          })
          .where(eq(users.id, existingRow[0].id))
          .returning();
        return updated[0];
      }

      const uid = `pe_${crypto.randomBytes(12).toString('hex')}`;
      const inserted = await tx
        .insert(users)
        .values({
          uid,
          email: lowerEmail,
          passwordHash,
          displayName: safeName,
          role: assignedRole,
          verified: true,
          suspended: false,
        })
        .returning();
      return inserted[0];
    });

    if (!claimedUser) {
      return res.status(409).json({
        error: 'Administrator access has already been claimed. Please sign in with your password.',
      });
    }

    const publicUser = toPublicAuthUser(claimedUser);
    if (isTopSuperAdminEmail(publicUser.email)) {
      await ensureTopAdminArtistProfile(publicUser);
    }

    const token = issueSessionToken({
      uid: publicUser.uid,
      email: publicUser.email,
      role: publicUser.role,
    });
    res.status(201).json({ token, user: publicUser });
  } catch (error) {
    console.error('Claim admin error:', error);
    res.status(500).json({ error: 'Failed to initialize administrator credentials.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    await ensureSeededOnRequest();
    const schema = z.object({
      email: z.string().email().max(160),
      password: z.string().min(8).max(128),
      displayName: z.string().min(2).max(80),
      accountRole: z.enum(['listener', 'artist', 'producer']).default('listener'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email, display name (2+ chars), and password (8+ chars) are required.' });
    }

    const lowerEmail = parsed.data.email.trim().toLowerCase();
    if (isTopSuperAdminEmail(lowerEmail) || isInitialAdminEmail(lowerEmail)) {
      return res.status(403).json({
        error: 'Privileged administrator emails must claim access or sign in via the Admin flow.',
      });
    }

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(sql`lower(${users.email})`, lowerEmail))
      .limit(1);

    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const uid = `pe_${crypto.randomBytes(12).toString('hex')}`;
    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: lowerEmail,
        passwordHash: hashPassword(parsed.data.password),
        displayName: parsed.data.displayName.trim(),
        role: parsed.data.accountRole,
        verified: false,
        suspended: false,
      })
      .returning();

    const publicUser = toPublicAuthUser(inserted[0]);
    const token = issueSessionToken({
      uid: publicUser.uid,
      email: publicUser.email,
      role: publicUser.role,
    });
    res.status(201).json({ token, user: publicUser });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    await ensureSeededOnRequest();
    const schema = z.object({
      email: z.string().email().max(160),
      password: z.string().min(1).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const lowerEmail = parsed.data.email.trim().toLowerCase();
    const isAdminEmail = isTopSuperAdminEmail(lowerEmail) || isInitialAdminEmail(lowerEmail);
    const matchesEnvAdminPasscode = isAdminEmail && verifyEnvAdminPasscode(parsed.data.password);

    const rows = await db
      .select()
      .from(users)
      .where(eq(sql`lower(${users.email})`, lowerEmail))
      .limit(1);

    let accountRow = rows[0];

    if (matchesEnvAdminPasscode) {
      const targetRole = isTopSuperAdminEmail(lowerEmail) ? 'super_admin' : 'admin';
      if (!accountRow) {
        const uid = `pe_${crypto.randomBytes(12).toString('hex')}`;
        const created = await db
          .insert(users)
          .values({
            uid,
            email: lowerEmail,
            displayName: isTopSuperAdminEmail(lowerEmail) ? 'Polo Energy' : 'Station Administrator',
            role: targetRole,
            verified: true,
            suspended: false,
          })
          .returning();
        accountRow = created[0];
      } else if (accountRow.role !== targetRole || !accountRow.verified || accountRow.suspended) {
        const updated = await db
          .update(users)
          .set({ role: targetRole, verified: true, suspended: false })
          .where(eq(users.id, accountRow.id))
          .returning();
        accountRow = updated[0];
      }
    } else {
      if (!accountRow || !verifyPassword(parsed.data.password, accountRow.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      if (accountRow.suspended && !isTopSuperAdminEmail(accountRow.email)) {
        return res.status(403).json({ error: 'This account is currently suspended.' });
      }
      if (isTopSuperAdminEmail(accountRow.email) && (accountRow.role !== 'super_admin' || !accountRow.verified)) {
        const updated = await db
          .update(users)
          .set({ role: 'super_admin', verified: true, suspended: false })
          .where(eq(users.id, accountRow.id))
          .returning();
        accountRow = updated[0];
      }
    }

    const publicUser = toPublicAuthUser(accountRow);
    if (isTopSuperAdminEmail(publicUser.email)) {
      await ensureTopAdminArtistProfile(publicUser);
    }

    const token = issueSessionToken({
      uid: publicUser.uid,
      email: publicUser.email,
      role: publicUser.role,
    });
    res.json({ token, user: publicUser });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

// ============================================================
// ARTIST APPLICATION SQL ENDPOINTS (Replaces legacy Firestore)
// ============================================================
app.post('/api/artist-applications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      stageName: z.string().min(2).max(100),
      legalName: z.string().min(2).max(120),
      primaryGenres: z.string().min(2).max(200),
      region: z.string().min(2).max(100).default('Global'),
      bio: z.string().min(10).max(1500),
      aiToolsStack: z.string().min(2).max(300),
      portfolioUrl: z.string().max(300).optional(),
      socialHandle: z.string().max(120).optional(),
      membershipAgreementSigned: z.literal(true),
      legalSignature: z.string().min(2).max(120),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Complete all required artist application fields and sign the agreement.' });
    }
    if (parsed.data.portfolioUrl && !isSafeUrl(parsed.data.portfolioUrl)) {
      return res.status(400).json({ error: 'Portfolio URL must use http:// or https://.' });
    }

    const inserted = await db
      .insert(artistApplications)
      .values({
        uid: req.dbUser!.uid,
        stageName: parsed.data.stageName.trim(),
        legalName: parsed.data.legalName.trim(),
        primaryGenres: parsed.data.primaryGenres.trim(),
        region: parsed.data.region.trim(),
        bio: parsed.data.bio.trim(),
        aiToolsStack: parsed.data.aiToolsStack.trim(),
        portfolioUrl: parsed.data.portfolioUrl?.trim() || null,
        socialHandle: parsed.data.socialHandle?.trim() || null,
        membershipAgreementSigned: true,
        legalSignature: parsed.data.legalSignature.trim(),
        status: 'pending_review',
      })
      .returning();

    res.status(201).json({ application: inserted[0] });
  } catch (error) {
    console.error('Artist application error:', error);
    res.status(500).json({ error: 'Failed to submit artist application.' });
  }
});

app.get('/api/artist-applications/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(artistApplications)
      .where(eq(artistApplications.uid, req.dbUser!.uid))
      .orderBy(desc(artistApplications.createdAt));
    res.json({ applications: rows });
  } catch (error) {
    console.error('Load my artist applications error:', error);
    res.status(500).json({ error: 'Failed to load artist applications.' });
  }
});

app.get('/api/admin/artist-applications', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(artistApplications)
      .orderBy(desc(artistApplications.createdAt));
    res.json({ applications: rows });
  } catch (error) {
    console.error('Load admin artist applications error:', error);
    res.status(500).json({ error: 'Failed to load artist applications.' });
  }
});

app.patch('/api/admin/artist-applications/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid application ID.' });
    }
    const schema = z.object({
      status: z.enum(['approved', 'rejected']),
      reviewerNotes: z.string().max(600).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid review payload.' });
    }

    const updated = await db
      .update(artistApplications)
      .set({
        status: parsed.data.status,
        reviewerNotes: parsed.data.reviewerNotes?.trim() || null,
        updatedAt: new Date(),
      })
      .where(eq(artistApplications.id, id))
      .returning();

    if (!updated.length) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    await logAdminAction(
      req.dbUser!,
      'ARTIST_APPLICATION_REVIEWED',
      'artist_application',
      id,
      `Application for "${updated[0].stageName}" marked ${parsed.data.status}`,
    );

    res.json({ application: updated[0] });
  } catch (error) {
    console.error('Review artist application error:', error);
    res.status(500).json({ error: 'Failed to update artist application.' });
  }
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
      legalDocRows,
      scheduleRows,
      splitRows,
      commentRows,
      frontpageUploadRows,
      knowledgeCountRes,
      siteSettingRows,
      promoItemRows,
      fieldRegistryRows,
      templateRows,
    ] = await Promise.all([
      db.select().from(stations).orderBy(desc(stations.featured), desc(stations.listenersCount)),
      db.select().from(artists).orderBy(desc(artists.artistOfTheWeek), desc(artists.monthlyListeners)),
      db.select().from(producers).orderBy(desc(producers.featured), desc(producers.radioPlacements)),
      db.select().from(tracks).orderBy(desc(tracks.playsCount), desc(tracks.createdAt)),
      db.select().from(playlists).orderBy(desc(playlists.isCurated), desc(playlists.createdAt)),
      db.select().from(awardsNominees).orderBy(awardsNominees.category, desc(awardsNominees.votesCount)),
      db.select().from(communityPosts).orderBy(desc(communityPosts.createdAt)),
      db.select().from(legalDocuments).orderBy(legalDocuments.id),
      db.select().from(broadcastSchedules).orderBy(desc(broadcastSchedules.createdAt)).limit(40),
      db.select().from(royaltySplits).orderBy(desc(royaltySplits.splitPercent)).limit(200),
      db.select().from(trackComments).orderBy(desc(trackComments.createdAt)).limit(80),
      db.select().from(frontpageUploads).orderBy(desc(frontpageUploads.createdAt)).limit(40),
      db.select({ count: sql<number>`count(*)::int` }).from(assistantKnowledge),
      db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'global_cms')).limit(1),
      db.select().from(promotionalItems).where(eq(promotionalItems.isActive, true)).orderBy(promotionalItems.displayOrder, desc(promotionalItems.createdAt)),
      db.select().from(stationFieldRegistry).orderBy(stationFieldRegistry.displayOrder, stationFieldRegistry.id),
      db.select().from(stationTemplates).orderBy(stationTemplates.id),
    ]);

    let favorites: typeof userFavorites.$inferSelect[] = [];
    let history: typeof listeningHistory.$inferSelect[] = [];
    let userNotifs: typeof notifications.$inferSelect[] = [];
    let userVotes: typeof awardVotes.$inferSelect[] = [];
    let myPromotions: typeof promotions.$inferSelect[] = [];
    let myCollabs: typeof collabRequests.$inferSelect[] = [];
    let mySignedAgreements: typeof signedAgreements.$inferSelect[] = [];
    let myPremiereRequests: typeof premiereRequests.$inferSelect[] = [];

    if (req.dbUser) {
      const uid = req.dbUser.uid;
      [
        favorites,
        history,
        userNotifs,
        userVotes,
        myPromotions,
        myCollabs,
        mySignedAgreements,
        myPremiereRequests,
      ] = await Promise.all([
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
        db
          .select()
          .from(signedAgreements)
          .where(eq(signedAgreements.userUid, uid))
          .orderBy(desc(signedAgreements.acceptedAt)),
        db
          .select()
          .from(premiereRequests)
          .where(eq(premiereRequests.userUid, uid))
          .orderBy(desc(premiereRequests.createdAt)),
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
            isAdminRole(req.dbUser.role))),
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
      legalDocuments: legalDocRows,
      signedAgreements: mySignedAgreements,
      royaltySplits: splitRows,
      trackComments: commentRows,
      broadcastSchedules: scheduleRows,
      premiereRequests: myPremiereRequests,
      frontpageUploads: frontpageUploadRows,
      assistantKnowledgeCount: knowledgeCountRes[0]?.count ?? 0,
      siteConfig: mergeSiteCmsConfig(siteSettingRows[0]?.configJson),
      promotionalItems: promoItemRows,
      stationFieldRegistry: fieldRegistryRows,
      stationTemplates: templateRows,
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
    const nextRole = isAdminRole(req.dbUser!.role)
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

    res.json({ user: toPublicAuthUser(updated[0]) });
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
    if (existing[0].userUid !== req.dbUser!.uid && !isAdminRole(req.dbUser!.role)) {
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
        verified: isAdminRole(req.dbUser!.role),
      })
      .returning();

    if (req.dbUser!.role === 'listener') {
      await db.update(users).set({ role: 'artist' }).where(eq(users.id, req.dbUser!.id));
    }

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: 'Artist Profile Published',
      body: `Your Polo Energy AI Radio Platform artist profile "${parsed.data.name}" is now live in the Global Artist Directory.`,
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

// Track / Beat Submission Workflow (with Full Legal Upload Contract E-Signature & Royalty Splits)
const royaltySplitInputSchema = z.object({
  collaboratorName: z.string().min(2).max(100),
  collaboratorEmail: z.string().email().max(120).optional().or(z.literal('')),
  role: z.string().min(2).max(60),
  splitPercent: z.number().int().min(1).max(100),
});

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
  contractAccepted: z.literal(true),
  legalSignature: z.string().min(2).max(120),
  royaltySplits: z.array(royaltySplitInputSchema).max(10).optional(),
  submissionStatus: z.enum(['draft', 'submitted']).default('submitted'),
});

app.post('/api/tracks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = trackSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error:
          'Complete all required metadata, rights declarations, and electronic contract signature before submitting.',
      });
    }
    if (!isSafeUrl(parsed.data.audioUrl) || !isSafeUrl(parsed.data.artworkUrl)) {
      return res.status(400).json({ error: 'Invalid audio or artwork URL.' });
    }

    const splitsInput = parsed.data.royaltySplits;
    if (splitsInput && splitsInput.length > 0) {
      const totalPct = splitsInput.reduce((acc, s) => acc + s.splitPercent, 0);
      if (totalPct !== 100) {
        return res.status(400).json({
          error: `Royalty splits must total exactly 100% (currently ${totalPct}%).`,
        });
      }
    }

    const {
      contractAccepted: _contractAccepted,
      legalSignature,
      royaltySplits: splitsPayload,
      ...trackFields
    } = parsed.data;

    const inserted = await db
      .insert(tracks)
      .values({
        ...trackFields,
        stationId: trackFields.stationId ?? null,
        audioUrl: trackFields.audioUrl || null,
        artworkUrl: trackFields.artworkUrl || null,
        submittedByUid: req.dbUser!.uid,
      })
      .returning();

    const createdTrack = inserted[0];

    // Record Collaborator Royalty Split Sheet
    const normalizedSplits =
      splitsPayload && splitsPayload.length > 0
        ? splitsPayload
        : [
            {
              collaboratorName: createdTrack.artistName,
              collaboratorEmail: req.dbUser!.email,
              role: 'Primary Artist',
              splitPercent: 100,
            },
          ];

    await db.insert(royaltySplits).values(
      normalizedSplits.map((s) => ({
        trackId: createdTrack.id,
        collaboratorName: s.collaboratorName,
        collaboratorEmail: s.collaboratorEmail || null,
        role: s.role,
        splitPercent: s.splitPercent,
        verified: true,
      })),
    );

    const splitSummary = normalizedSplits
      .map((s) => `${s.collaboratorName} (${s.role}): ${s.splitPercent}%`)
      .join(' | ');

    // Execute & Persist Binding Artist Music Upload Contract Record with SHA-256 Hash
    await ensureSeededOnRequest();
    const uploadContractRows = await db
      .select()
      .from(legalDocuments)
      .where(eq(legalDocuments.slug, 'artist-music-upload-contract'))
      .limit(1);

    let executedAgreement = null;
    if (uploadContractRows.length > 0) {
      const doc = uploadContractRows[0];
      const timestampIso = new Date().toISOString();
      const contentHash = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            slug: doc.slug,
            version: doc.version,
            uid: req.dbUser!.uid,
            email: req.dbUser!.email,
            signature: legalSignature.trim(),
            trackId: createdTrack.id,
            title: createdTrack.title,
            splitSummary,
            aiToolsUsed: createdTrack.aiToolsUsed || '',
            timestampIso,
          }),
        )
        .digest('hex');

      const signedRows = await db
        .insert(signedAgreements)
        .values({
          userUid: req.dbUser!.uid,
          signerName: req.dbUser!.displayName,
          signerEmail: req.dbUser!.email,
          legalDocumentId: doc.id,
          documentSlug: doc.slug,
          documentVersion: doc.version,
          trackId: createdTrack.id,
          agreementScope: 'track_upload',
          signatureText: legalSignature.trim(),
          contentHash,
          royaltySplitSummary: splitSummary,
          aiDisclosureAttestation: createdTrack.aiToolsUsed || 'Original Studio Master',
        })
        .returning();
      executedAgreement = signedRows[0];
    }

    // If World Premiere requested, log formal Premiere Request in database
    if (createdTrack.isPremiere) {
      await db.insert(premiereRequests).values({
        trackId: createdTrack.id,
        userUid: req.dbUser!.uid,
        artistName: createdTrack.artistName,
        releaseTitle: createdTrack.title,
        targetStationId: createdTrack.stationId ?? null,
        preferredDate: createdTrack.releaseDate,
        listeningPartyEnabled: true,
        notes: createdTrack.description || 'Submitted via Artist Portal for World Premiere',
        status: 'requested',
      });
    }

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: `Track ${trackFields.submissionStatus === 'draft' ? 'Saved as Draft' : 'Submitted with Executed License Contract'}`,
      body: `"${createdTrack.title}" was logged with signed Broadcast License v${uploadContractRows[0]?.version || '2026.2'} (${executedAgreement ? `Hash ${executedAgreement.contentHash.slice(0, 12)}` : 'Verified'}).`,
    });

    res.status(201).json({ track: createdTrack, signedAgreement: executedAgreement });
  } catch (error) {
    console.error('Submit track error:', error);
    res.status(500).json({ error: 'Could not save music submission.' });
  }
});

// ============================================================
// LEGAL CONTRACTS, E-SIGNATURES, COMMENTS, DISPUTES, INQUIRIES & SYNC LICENSING
// ============================================================
app.post('/api/legal/sign', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnRequest();
    const schema = z.object({
      documentSlug: z.string().min(2).max(120),
      signatureText: z.string().min(2).max(120),
      agreementScope: z
        .enum(['account', 'track_upload', 'producer_portfolio', 'promotion_campaign'])
        .default('account'),
      trackId: z.number().int().positive().optional().nullable(),
      aiDisclosureAttestation: z.string().max(300).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter your full legal name to electronically sign this agreement.' });
    }

    const docs = await db
      .select()
      .from(legalDocuments)
      .where(eq(legalDocuments.slug, parsed.data.documentSlug))
      .limit(1);
    if (!docs.length) {
      return res.status(404).json({ error: 'Legal document not found.' });
    }
    const doc = docs[0];
    const timestampIso = new Date().toISOString();
    const contentHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          slug: doc.slug,
          version: doc.version,
          uid: req.dbUser!.uid,
          email: req.dbUser!.email,
          signature: parsed.data.signatureText.trim(),
          scope: parsed.data.agreementScope,
          trackId: parsed.data.trackId ?? null,
          timestampIso,
        }),
      )
      .digest('hex');

    const inserted = await db
      .insert(signedAgreements)
      .values({
        userUid: req.dbUser!.uid,
        signerName: req.dbUser!.displayName,
        signerEmail: req.dbUser!.email,
        legalDocumentId: doc.id,
        documentSlug: doc.slug,
        documentVersion: doc.version,
        trackId: parsed.data.trackId ?? null,
        agreementScope: parsed.data.agreementScope,
        signatureText: parsed.data.signatureText.trim(),
        contentHash,
        aiDisclosureAttestation: parsed.data.aiDisclosureAttestation || null,
      })
      .returning();

    await db.insert(notifications).values({
      userUid: req.dbUser!.uid,
      title: `Contract Executed: ${doc.title}`,
      body: `Signed electronically as "${parsed.data.signatureText.trim()}" (v${doc.version} · SHA-256 ${contentHash.slice(0, 12)}).`,
    });

    res.status(201).json({ signedAgreement: inserted[0] });
  } catch (error) {
    console.error('Legal sign error:', error);
    res.status(500).json({ error: 'Could not record electronic contract signature.' });
  }
});

// Listener Track Comments & Reviews
app.post('/api/tracks/:id/comments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const trackId = Number(req.params.id);
    if (!Number.isInteger(trackId)) return res.status(400).json({ error: 'Invalid track ID.' });

    const schema = z.object({
      body: z.string().min(3).max(600),
      rating: z.number().int().min(1).max(5).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a review comment (3–600 characters).' });

    const inserted = await db
      .insert(trackComments)
      .values({
        trackId,
        userUid: req.dbUser!.uid,
        authorName: req.dbUser!.displayName,
        rating: parsed.data.rating ?? 5,
        body: parsed.data.body.trim(),
      })
      .returning();

    res.status(201).json({ comment: inserted[0] });
  } catch (error) {
    console.error('Track comment error:', error);
    res.status(500).json({ error: 'Could not post listener review.' });
  }
});

// Formal DMCA / Copyright / Vocal Likeness Dispute Filing
app.post('/api/disputes', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      trackId: z.number().int().positive().optional().nullable(),
      trackTitle: z.string().min(2).max(160),
      claimantName: z.string().min(2).max(120),
      claimantEmail: z.string().email().max(160),
      disputeType: z.enum([
        'copyright_infringement',
        'unauthorized_sample',
        'vocal_likeness',
        'ai_license_violation',
        'ownership_dispute',
      ]),
      evidenceSummary: z.string().min(15).max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Complete all required copyright/DMCA dispute fields (minimum 15 characters evidence summary).' });
    }

    const inserted = await db
      .insert(copyrightDisputes)
      .values({
        trackId: parsed.data.trackId ?? null,
        trackTitle: parsed.data.trackTitle.trim(),
        claimantName: parsed.data.claimantName.trim(),
        claimantEmail: parsed.data.claimantEmail.trim(),
        disputeType: parsed.data.disputeType,
        evidenceSummary: parsed.data.evidenceSummary.trim(),
        status: 'open',
      })
      .returning();

    res.status(201).json({ dispute: inserted[0] });
  } catch (error) {
    console.error('Dispute filing error:', error);
    res.status(500).json({ error: 'Could not log formal rights dispute.' });
  }
});

// Network Contact, Partnership & Syndication Inquiries
app.post('/api/inquiries', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fullName: z.string().min(2).max(120),
      email: z.string().email().max(160),
      topic: z.string().min(2).max(120),
      message: z.string().min(10).max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please complete your name, valid email, topic, and message.' });
    }

    const inserted = await db
      .insert(networkInquiries)
      .values({
        fullName: parsed.data.fullName.trim(),
        email: parsed.data.email.trim(),
        topic: parsed.data.topic.trim(),
        message: parsed.data.message.trim(),
        status: 'new',
      })
      .returning();

    res.status(201).json({ inquiry: inserted[0] });
  } catch (error) {
    console.error('Inquiry submission error:', error);
    res.status(500).json({ error: 'Could not save network inquiry.' });
  }
});

// Commercial Sync Licensing Offer (Film, Game, Ad, Podcast)
app.post('/api/sync-offers', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      trackId: z.number().int().positive(),
      buyerName: z.string().min(2).max(120),
      buyerEmail: z.string().email().max(160),
      usageType: z.enum(['Film / Cinema', 'Video Game', 'Commercial Ad', 'Podcast / Broadcast']),
      territory: z.string().min(2).max(80).default('Worldwide'),
      offerUsd: z.number().int().min(100).max(1_000_000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter valid sync licensing buyer details and offer amount (minimum $100).' });
    }

    const inserted = await db
      .insert(syncLicensingOffers)
      .values({
        trackId: parsed.data.trackId,
        buyerName: parsed.data.buyerName.trim(),
        buyerEmail: parsed.data.buyerEmail.trim(),
        usageType: parsed.data.usageType,
        territory: parsed.data.territory.trim(),
        offerUsd: parsed.data.offerUsd,
        status: 'pending',
      })
      .returning();

    res.status(201).json({ syncOffer: inserted[0] });
  } catch (error) {
    console.error('Sync offer error:', error);
    res.status(500).json({ error: 'Could not submit commercial sync licensing offer.' });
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
      !isAdminRole(req.dbUser!.role)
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
// SERVER-SIDE OLLAMA (QWEN3.5) AI PROGRAMMING & DISCOVERY ENDPOINTS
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
// FRONT-PAGE MUSIC UPLOADS (AUDIO + VISUAL PICTURE OR YOUTUBE LINK)
// ============================================================
app.get('/api/frontpage-uploads', async (_req, res) => {
  try {
    await ensureSeededOnRequest();
    const rows = await db
      .select()
      .from(frontpageUploads)
      .orderBy(desc(frontpageUploads.createdAt))
      .limit(40);
    res.json({ uploads: rows });
  } catch (error) {
    console.error('Fetch frontpage uploads error:', error);
    res.status(500).json({ error: 'Unable to load front-page showcase uploads.' });
  }
});

app.post('/api/frontpage-uploads', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnRequest();
    const schema = z.object({
      title: z.string().min(2).max(140),
      artistName: z.string().min(2).max(120),
      genre: z.string().min(2).max(80).default('AI Electronic'),
      description: z.string().max(1000).optional(),
      bpm: z.number().int().min(50).max(220).default(120),
      audioUrl: z.string().max(26_000_000).optional().nullable(),
      visualType: z.enum(['image', 'youtube']).default('image'),
      coverImageUrl: z.string().max(12_000_000).optional().nullable(),
      youtubeUrl: z.string().max(400).optional().nullable(),
      submittedByEmail: z.string().email().max(160).optional().or(z.literal('')),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter track title, artist name, and valid media inputs.' });
    }

    let resolvedAudioUrl: string | null = parsed.data.audioUrl?.trim() || null;
    if (resolvedAudioUrl && resolvedAudioUrl.startsWith('data:audio/')) {
      resolvedAudioUrl = saveBase64MediaToUploads(resolvedAudioUrl, 'audio');
    } else if (!isSafeUrl(resolvedAudioUrl)) {
      return res.status(400).json({ error: 'Invalid audio URL format.' });
    }

    let resolvedCoverUrl: string | null = parsed.data.coverImageUrl?.trim() || null;
    if (resolvedCoverUrl && resolvedCoverUrl.startsWith('data:image/')) {
      resolvedCoverUrl = saveBase64MediaToUploads(resolvedCoverUrl, 'image');
    } else if (!isSafeUrl(resolvedCoverUrl)) {
      return res.status(400).json({ error: 'Invalid image URL format.' });
    }

    let youtubeVideoId: string | null = null;
    let resolvedYoutubeUrl: string | null = parsed.data.youtubeUrl?.trim() || null;
    if (parsed.data.visualType === 'youtube') {
      youtubeVideoId = extractYouTubeVideoId(resolvedYoutubeUrl);
      if (!youtubeVideoId) {
        return res.status(400).json({
          error: 'Enter a valid YouTube link (e.g., https://www.youtube.com/watch?v=... or https://youtu.be/...).',
        });
      }
      if (!resolvedCoverUrl) {
        resolvedCoverUrl = `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`;
      }
    } else {
      resolvedYoutubeUrl = null;
    }

    const inserted = await db
      .insert(frontpageUploads)
      .values({
        title: parsed.data.title.trim(),
        artistName: parsed.data.artistName.trim(),
        genre: parsed.data.genre.trim(),
        description: parsed.data.description?.trim() || null,
        audioUrl: resolvedAudioUrl,
        visualType: parsed.data.visualType,
        coverImageUrl: resolvedCoverUrl,
        youtubeUrl: resolvedYoutubeUrl,
        youtubeVideoId,
        bpm: parsed.data.bpm,
        submittedByEmail: parsed.data.submittedByEmail || req.dbUser?.email || null,
        submittedByUid: req.dbUser?.uid || null,
        featuredOnFrontPage: true,
      })
      .returning();

    // Also add to broadcasting tracks catalog so it plays smoothly in the global player & rotation
    const defaultStation = await db.select().from(stations).limit(1);
    await db.insert(tracks).values({
      title: parsed.data.title.trim(),
      artistName: parsed.data.artistName.trim(),
      stationId: defaultStation[0]?.id ?? null,
      desiredChannels: 'Front Page Live Showcase',
      genre: parsed.data.genre.trim(),
      mood: 'Featured Showcase',
      language: 'English',
      releaseDate: new Date().toISOString().slice(0, 10),
      durationSec: 210,
      bpm: parsed.data.bpm,
      musicalKey: 'Cm',
      audioUrl: resolvedAudioUrl,
      artworkUrl: resolvedCoverUrl,
      description: parsed.data.description?.trim() || 'Uploaded via Front Page Music Console',
      submissionStatus: 'broadcasting',
      isPremiere: true,
      submittedByUid: req.dbUser?.uid || null,
    });

    res.status(201).json({ upload: inserted[0] });
  } catch (error: unknown) {
    console.error('Frontpage upload error:', error);
    const msg = error instanceof Error ? error.message : 'Unable to save front-page music upload.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/frontpage-uploads/:id/play', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid upload ID.' });
    const updated = await db
      .update(frontpageUploads)
      .set({ playsCount: sql`${frontpageUploads.playsCount} + 1` })
      .where(eq(frontpageUploads.id, id))
      .returning();
    res.json({ upload: updated[0] || null });
  } catch (error) {
    console.error('Frontpage play count error:', error);
    res.status(500).json({ error: 'Could not increment play count.' });
  }
});

// ============================================================
// GMAIL FORM DISPATCH LOGS (ALL FORMS ROUTED TO POLO1ENERGY@GMAIL.COM)
// ============================================================
app.post('/api/email-dispatches', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      formType: z.string().min(2).max(120),
      recipientEmail: z.string().email().default('POLO1ENERGY@GMAIL.COM'),
      senderEmail: z.string().max(160).optional().nullable(),
      subject: z.string().min(2).max(240),
      summaryText: z.string().min(2).max(4000),
      payloadJson: z.string().max(20000),
      gmailStatus: z.enum(['sent_gmail', 'logged_sql', 'failed']).default('logged_sql'),
      gmailMessageId: z.string().max(160).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid email dispatch payload.' });

    const inserted = await db
      .insert(emailDispatches)
      .values({
        formType: parsed.data.formType,
        recipientEmail: 'POLO1ENERGY@GMAIL.COM',
        senderEmail: parsed.data.senderEmail || req.dbUser?.email || null,
        subject: parsed.data.subject,
        summaryText: parsed.data.summaryText,
        payloadJson: parsed.data.payloadJson,
        gmailStatus: parsed.data.gmailStatus,
        gmailMessageId: parsed.data.gmailMessageId || null,
      })
      .returning();

    res.status(201).json({ dispatch: inserted[0] });
  } catch (error) {
    console.error('Log email dispatch error:', error);
    res.status(500).json({ error: 'Could not log email dispatch.' });
  }
});

app.patch('/api/email-dispatches/:id', optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid dispatch ID.' });
    const schema = z.object({
      gmailStatus: z.enum(['sent_gmail', 'logged_sql', 'failed']),
      gmailMessageId: z.string().max(160).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status update.' });

    const updated = await db
      .update(emailDispatches)
      .set({
        gmailStatus: parsed.data.gmailStatus,
        gmailMessageId: parsed.data.gmailMessageId ?? null,
      })
      .where(eq(emailDispatches.id, id))
      .returning();
    res.json({ dispatch: updated[0] || null });
  } catch (error) {
    console.error('Update email dispatch error:', error);
    res.status(500).json({ error: 'Could not update email dispatch status.' });
  }
});

// ============================================================
// SELF-TAUGHT OLLAMA AI ASSISTANT (SQL KNOWLEDGE BASE + LEARNING LOOP)
// ============================================================
app.get('/api/ai/assistant/knowledge', async (_req, res) => {
  try {
    await ensureSeededOnRequest();
    const rows = await db
      .select()
      .from(assistantKnowledge)
      .orderBy(desc(assistantKnowledge.updatedAt), desc(assistantKnowledge.confidenceScore))
      .limit(100);
    res.json({
      knowledge: rows,
      model: process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL,
    });
  } catch (error) {
    console.error('Fetch assistant knowledge error:', error);
    res.status(500).json({ error: 'Unable to load assistant knowledge memory.' });
  }
});

app.post('/api/ai/assistant/teach', optionalAuth, async (req, res) => {
  try {
    await ensureSeededOnRequest();
    const schema = z.object({
      topic: z.string().min(2).max(120),
      questionPattern: z.string().min(2).max(240).optional(),
      knowledgeText: z.string().min(8).max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a topic and instruction/fact (minimum 8 characters) to teach the assistant.' });
    }

    const inserted = await db
      .insert(assistantKnowledge)
      .values({
        topic: parsed.data.topic.trim(),
        questionPattern: (parsed.data.questionPattern || parsed.data.topic).trim().toLowerCase(),
        knowledgeText: parsed.data.knowledgeText.trim(),
        source: 'user_taught',
        confidenceScore: 95,
      })
      .returning();

    res.status(201).json({ knowledge: inserted[0] });
  } catch (error) {
    console.error('Teach assistant error:', error);
    res.status(500).json({ error: 'Could not save new instruction into SQL memory.' });
  }
});

app.post('/api/ai/assistant/feedback', optionalAuth, async (req, res) => {
  try {
    const schema = z.object({
      conversationId: z.number().int().positive(),
      feedback: z.union([z.literal(-1), z.literal(1)]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid feedback payload.' });

    const updated = await db
      .update(assistantConversations)
      .set({ feedback: parsed.data.feedback })
      .where(eq(assistantConversations.id, parsed.data.conversationId))
      .returning();

    if (updated[0]?.learnedKnowledgeId) {
      await db
        .update(assistantKnowledge)
        .set({
          confidenceScore: sql`LEAST(100, GREATEST(20, ${assistantKnowledge.confidenceScore} + ${parsed.data.feedback * 5}))`,
          updatedAt: new Date(),
        })
        .where(eq(assistantKnowledge.id, updated[0].learnedKnowledgeId));
    }

    res.json({ updated: true });
  } catch (error) {
    console.error('Assistant feedback error:', error);
    res.status(500).json({ error: 'Could not save feedback.' });
  }
});

app.post('/api/ai/assistant/chat', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnRequest();
    const schema = z.object({
      sessionId: z.string().min(4).max(120),
      message: z.string().min(1).max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a message for the AI Assistant.' });
    }

    const { sessionId, message } = parsed.data;
    const words = message
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    const [
      allKnowledge,
      recentHistory,
      stationsCountRes,
      tracksCountRes,
      artistsCountRes,
      uploadsCountRes,
    ] = await Promise.all([
      db
        .select()
        .from(assistantKnowledge)
        .orderBy(desc(assistantKnowledge.confidenceScore), desc(assistantKnowledge.usageCount))
        .limit(80),
      db
        .select()
        .from(assistantConversations)
        .where(eq(assistantConversations.sessionId, sessionId))
        .orderBy(desc(assistantConversations.createdAt))
        .limit(10),
      db.select({ count: sql<number>`count(*)::int` }).from(stations),
      db.select({ count: sql<number>`count(*)::int` }).from(tracks),
      db.select({ count: sql<number>`count(*)::int` }).from(artists),
      db.select({ count: sql<number>`count(*)::int` }).from(frontpageUploads),
    ]);

    // Rank SQL knowledge entries by keyword overlap + confidence score
    const rankedKnowledge = [...allKnowledge]
      .map((item) => {
        const haystack = `${item.topic} ${item.questionPattern} ${item.knowledgeText}`.toLowerCase();
        const matches = words.reduce((acc, w) => (haystack.includes(w) ? acc + 1 : acc), 0);
        return { item, score: matches * 20 + item.confidenceScore * 0.2 };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((r) => r.item);

    // Log user turn
    await db.insert(assistantConversations).values({
      sessionId,
      userUid: req.dbUser?.uid || null,
      role: 'user',
      content: message.trim(),
    });

    const aiResponse = await runSelfTaughtAssistant({
      userMessage: message.trim(),
      recalledKnowledge: rankedKnowledge.map((k) => ({
        id: k.id,
        topic: k.topic,
        knowledgeText: k.knowledgeText,
        source: k.source,
        confidenceScore: k.confidenceScore,
      })),
      recentHistory: recentHistory.reverse().map((h) => ({ role: h.role, content: h.content })),
      platformSummary: {
        stationsCount: stationsCountRes[0]?.count ?? 46,
        tracksCount: tracksCountRes[0]?.count ?? 0,
        artistsCount: artistsCountRes[0]?.count ?? 0,
        frontpageUploadsCount: uploadsCountRes[0]?.count ?? 0,
        totalLearnedMemories: allKnowledge.length,
      },
    });

    // Increment usage count on top recalled memories
    for (const mem of rankedKnowledge.slice(0, 4)) {
      await db
        .update(assistantKnowledge)
        .set({ usageCount: sql`${assistantKnowledge.usageCount} + 1` })
        .where(eq(assistantKnowledge.id, mem.id));
    }

    // Self-learning step: persist new learned insight to PostgreSQL SQL
    let newlyLearned: typeof assistantKnowledge.$inferSelect | null = null;
    if (
      aiResponse.shouldLearn &&
      aiResponse.learnedFact &&
      aiResponse.learnedFact.trim().length >= 12
    ) {
      const duplicate = allKnowledge.some(
        (k) => k.knowledgeText.toLowerCase() === aiResponse.learnedFact.trim().toLowerCase(),
      );
      if (!duplicate) {
        const insertedKnowledge = await db
          .insert(assistantKnowledge)
          .values({
            topic: (aiResponse.learnedTopic || 'Self-Learned Insight').slice(0, 120),
            questionPattern: (aiResponse.learnedQuestionPattern || message.slice(0, 140)).toLowerCase(),
            knowledgeText: aiResponse.learnedFact.trim().slice(0, 1800),
            source: 'self_learned',
            confidenceScore: 88,
            usageCount: 1,
          })
          .returning();
        newlyLearned = insertedKnowledge[0] || null;
      }
    }

    const assistantTurn = await db
      .insert(assistantConversations)
      .values({
        sessionId,
        userUid: req.dbUser?.uid || null,
        role: 'assistant',
        content: aiResponse.reply,
        learnedKnowledgeId: newlyLearned?.id ?? null,
      })
      .returning();

    res.json({
      reply: aiResponse.reply,
      conversationId: assistantTurn[0]?.id ?? null,
      learnedItem: newlyLearned,
      recalledCount: rankedKnowledge.length,
      totalMemories: allKnowledge.length + (newlyLearned ? 1 : 0),
      suggestedFollowUps: aiResponse.suggestedFollowUps || [],
      model: process.env.OLLAMA_MODEL || DEFAULT_OLLAMA_MODEL,
    });
  } catch (error: unknown) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Unable to reach Ollama AI Assistant model.';
    console.error('AI assistant chat error:', error);
    res.status(502).json({ error: msg });
  }
});

// ============================================================
// ADMINISTRATOR CONTROL CENTER ENDPOINTS (RBAC Protected)
// ============================================================
app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    await ensureSeededOnRequest();
    const [
      allUsers,
      allTracks,
      allStations,
      allArtists,
      allProducers,
      allPromotions,
      recentAudit,
      allSignedAgreements,
      allDisputes,
      allInquiries,
      allSchedules,
      allPremieres,
      allSyncOffers,
      legalDocsCountRes,
      splitsCountRes,
      commentsCountRes,
      allPosts,
      allNominees,
      allFrontpageUploads,
      siteSettingRows,
      allPromoItems,
      allFieldRegistry,
      allTemplates,
    ] = await Promise.all([
      db.select().from(users).orderBy(desc(users.createdAt)),
      db.select().from(tracks).orderBy(desc(tracks.createdAt)),
      db.select().from(stations).orderBy(desc(stations.featured), stations.name),
      db.select().from(artists).orderBy(desc(artists.artistOfTheWeek), desc(artists.artistOfTheMonth), desc(artists.monthlyListeners)),
      db.select().from(producers).orderBy(desc(producers.featured), desc(producers.radioPlacements)),
      db.select().from(promotions).orderBy(desc(promotions.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(80),
      db.select().from(signedAgreements).orderBy(desc(signedAgreements.acceptedAt)).limit(100),
      db.select().from(copyrightDisputes).orderBy(desc(copyrightDisputes.createdAt)).limit(60),
      db.select().from(networkInquiries).orderBy(desc(networkInquiries.createdAt)).limit(60),
      db.select().from(broadcastSchedules).orderBy(desc(broadcastSchedules.createdAt)).limit(40),
      db.select().from(premiereRequests).orderBy(desc(premiereRequests.createdAt)).limit(40),
      db.select().from(syncLicensingOffers).orderBy(desc(syncLicensingOffers.createdAt)).limit(40),
      db.select({ count: sql<number>`count(*)::int` }).from(legalDocuments),
      db.select({ count: sql<number>`count(*)::int` }).from(royaltySplits),
      db.select({ count: sql<number>`count(*)::int` }).from(trackComments),
      db.select().from(communityPosts).orderBy(desc(communityPosts.createdAt)).limit(80),
      db.select().from(awardsNominees).orderBy(awardsNominees.category, desc(awardsNominees.votesCount)),
      db.select().from(frontpageUploads).orderBy(desc(frontpageUploads.createdAt)).limit(60),
      db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'global_cms')).limit(1),
      db.select().from(promotionalItems).orderBy(promotionalItems.displayOrder, desc(promotionalItems.createdAt)),
      db.select().from(stationFieldRegistry).orderBy(stationFieldRegistry.displayOrder, stationFieldRegistry.id),
      db.select().from(stationTemplates).orderBy(stationTemplates.id),
    ]);

    const liveListeners = allStations
      .filter((s) => s.status === 'live')
      .reduce((acc, s) => acc + s.listenersCount, 0);
    const totalPlays = allStations.reduce((acc, s) => acc + s.totalPlays, 0);
    const pendingApprovals = allTracks.filter(
      (t) => t.submissionStatus === 'submitted' || t.submissionStatus === 'under_review',
    ).length;
    const openDisputes = allDisputes.filter(
      (d) => d.status === 'open' || d.status === 'investigating',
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
        signedContracts: allSignedAgreements.length,
        openDisputes,
        legalTemplates: legalDocsCountRes[0]?.count ?? 0,
        royaltySplitsLogged: splitsCountRes[0]?.count ?? 0,
        listenerReviews: commentsCountRes[0]?.count ?? 0,
        activePromos: allPromoItems.filter((p) => p.isActive).length,
      },
      users: allUsers.map(toPublicAuthUser),
      tracks: allTracks,
      stations: allStations,
      artists: allArtists,
      producers: allProducers,
      communityPosts: allPosts,
      awardsNominees: allNominees,
      frontpageUploads: allFrontpageUploads,
      promotions: allPromotions,
      auditLogs: recentAudit,
      signedAgreements: allSignedAgreements,
      copyrightDisputes: allDisputes,
      networkInquiries: allInquiries,
      broadcastSchedules: allSchedules,
      premiereRequests: allPremieres,
      syncLicensingOffers: allSyncOffers,
      siteConfig: mergeSiteCmsConfig(siteSettingRows[0]?.configJson),
      promotionalItems: allPromoItems,
      stationFieldRegistry: allFieldRegistry,
      stationTemplates: allTemplates,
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

    const existingRows = await db.select().from(stations).where(eq(stations.id, id)).limit(1);
    if (!existingRows.length) return res.status(404).json({ error: 'Station not found.' });
    const existing = existingRows[0];

    const schema = z.object({
      name: z.string().min(2).max(100).optional(),
      category: z.enum(['main', 'specialty']).optional(),
      genre: z.string().min(2).max(80).optional(),
      mood: z.string().min(2).max(80).optional(),
      energy: z.string().min(2).max(60).optional(),
      era: z.string().min(2).max(60).optional(),
      instrumentation: z.string().max(200).optional(),
      language: z.string().max(80).optional(),
      region: z.string().min(2).max(80).optional(),
      accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      bgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      listenButtonLabel: z.string().min(1).max(50).optional(),
      listenButtonColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      tagline: z.string().max(180).nullable().optional(),
      artworkUrl: z.string().max(14_000_000).nullable().optional(),
      description: z.string().min(4).max(1000).optional(),
      programmingMode: z.string().max(80).optional(),
      rotationRule: z.string().max(300).optional(),
      bpmBase: z.number().int().min(40).max(240).optional(),
      musicalKey: z.string().max(16).optional(),
      synthPreset: z.enum(['electronic', 'hiphop', 'lofi', 'pop', 'rock', 'afro', 'ambient']).optional(),
      status: z.enum(['live', 'scheduled', 'maintenance', 'disabled']).optional(),
      featured: z.boolean().optional(),
      trending: z.boolean().optional(),
      submissionEligible: z.boolean().optional(),
      listenersCount: z.number().int().min(0).max(10_000_000).optional(),
      totalPlays: z.number().int().min(0).max(2_000_000_000).optional(),
      customFieldsJson: z.string().max(10000).optional(),
      fieldsLocked: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid station field values.' });
    }

    // If station is locked, only allow unlocking fieldsLocked first
    if (existing.fieldsLocked && parsed.data.fieldsLocked !== false) {
      return res.status(423).json({
        error: 'This station is locked against edits. Unlock it in the Station Template Editor to modify its fields.',
      });
    }

    let resolvedArtworkUrl = parsed.data.artworkUrl;
    if (resolvedArtworkUrl && resolvedArtworkUrl.startsWith('data:image/')) {
      resolvedArtworkUrl = saveBase64MediaToUploads(resolvedArtworkUrl, 'image');
    } else if (resolvedArtworkUrl !== undefined && !isSafeUrl(resolvedArtworkUrl)) {
      return res.status(400).json({ error: 'Invalid station artwork URL.' });
    }

    const updatePayload = {
      ...parsed.data,
      ...(resolvedArtworkUrl !== undefined ? { artworkUrl: resolvedArtworkUrl } : {}),
    };

    const updated = await db
      .update(stations)
      .set(updatePayload)
      .where(eq(stations.id, id))
      .returning();

    await logAdminAction(
      req.dbUser!,
      'STATION_UPDATED',
      'station',
      id,
      `Updated station "${updated[0].name}" (${Object.keys(parsed.data).join(', ')})`,
    );

    res.json({ station: updated[0] });
  } catch (error: unknown) {
    console.error('Admin update station error:', error);
    const msg = error instanceof Error ? error.message : 'Could not update station configuration.';
    res.status(500).json({ error: msg });
  }
});

app.delete('/api/admin/stations/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid station ID.' });
    const existing = await db.select().from(stations).where(eq(stations.id, id)).limit(1);
    if (!existing.length) return res.status(404).json({ error: 'Station not found.' });
    if (existing[0].fieldsLocked) {
      return res.status(423).json({ error: 'Unlock this station before deleting.' });
    }
    await db.update(tracks).set({ stationId: null }).where(eq(tracks.stationId, id));
    await db.delete(broadcastSchedules).where(eq(broadcastSchedules.stationId, id));
    await db.delete(stations).where(eq(stations.id, id));
    await logAdminAction(req.dbUser!, 'STATION_DELETED', 'station', id, `Deleted station "${existing[0].name}"`);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Admin delete station error:', error);
    res.status(500).json({ error: 'Could not delete station.' });
  }
});

// Admin User Role & Suspension Management
app.patch('/api/admin/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid user ID.' });

    const schema = z.object({
      role: z.enum(['listener', 'artist', 'producer', 'moderator', 'admin', 'super_admin']).optional(),
      suspended: z.boolean().optional(),
      verified: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid user update.' });

    const targetRows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!targetRows.length) return res.status(404).json({ error: 'User not found.' });
    const target = targetRows[0];

    // Protect Top Admin (polo1energy@gmail.com) from demotion or suspension by any account
    if (isTopSuperAdminEmail(target.email)) {
      if (
        (parsed.data.role && parsed.data.role !== 'super_admin') ||
        parsed.data.suspended === true
      ) {
        return res.status(403).json({
          error: 'Top Administrator (Super Admin) account cannot be demoted or suspended.',
        });
      }
    }

    // Only Super Admin can assign admin/super_admin roles or modify existing admin/super_admin accounts
    const actorIsSuperAdmin = isSuperAdminRole(req.dbUser!.role);
    const touchesPrivilegedRole =
      parsed.data.role === 'super_admin' ||
      parsed.data.role === 'admin' ||
      target.role === 'super_admin' ||
      target.role === 'admin';
    if (touchesPrivilegedRole && !actorIsSuperAdmin) {
      return res.status(403).json({
        error: 'Only a Top Administrator (Super Admin) can grant or modify Admin / Super Admin roles.',
      });
    }

    const updated = await db
      .update(users)
      .set(parsed.data)
      .where(eq(users.id, id))
      .returning();

    await logAdminAction(
      req.dbUser!,
      'USER_UPDATED',
      'user',
      id,
      `Updated ${updated[0].email} -> role=${updated[0].role}, suspended=${updated[0].suspended}`,
    );

    res.json({ user: toPublicAuthUser(updated[0]) });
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

// Admin Persist Broadcast Schedule Block
app.post('/api/admin/schedules', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      stationId: z.number().int().positive(),
      title: z.string().min(3).max(160),
      hostName: z.string().min(2).max(100).default('Polo Energy AI Programming Desk'),
      blockType: z
        .enum(['ai_rotation', 'radio_takeover', 'live_premiere', 'scheduled_show'])
        .default('ai_rotation'),
      scheduledStart: z.string().min(4).max(60),
      scheduledEnd: z.string().min(4).max(60),
      trackIds: z.array(z.number().int().positive()).default([]),
      policySummary: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid broadcast schedule payload.' });

    const inserted = await db
      .insert(broadcastSchedules)
      .values({
        stationId: parsed.data.stationId,
        title: parsed.data.title,
        hostName: parsed.data.hostName,
        blockType: parsed.data.blockType,
        scheduledStart: parsed.data.scheduledStart,
        scheduledEnd: parsed.data.scheduledEnd,
        trackIds: JSON.stringify(parsed.data.trackIds),
        policySummary: parsed.data.policySummary || null,
        createdByUid: req.dbUser!.uid,
      })
      .returning();

    await logAdminAction(
      req.dbUser!,
      'SCHEDULE_PUBLISHED',
      'broadcast_schedule',
      inserted[0].id,
      `Published broadcast block "${parsed.data.title}" for station #${parsed.data.stationId}`,
    );

    res.status(201).json({ schedule: inserted[0] });
  } catch (error) {
    console.error('Admin save schedule error:', error);
    res.status(500).json({ error: 'Could not publish broadcast schedule.' });
  }
});

// Admin Resolve Copyright / DMCA Dispute (auto-archives contested track on takedown)
app.patch('/api/admin/disputes/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid dispute ID.' });

    const schema = z.object({
      status: z.enum(['open', 'investigating', 'takedown_enforced', 'dismissed']),
      resolutionNotes: z.string().max(800).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid dispute update.' });

    const existing = await db
      .select()
      .from(copyrightDisputes)
      .where(eq(copyrightDisputes.id, id))
      .limit(1);
    if (!existing.length) return res.status(404).json({ error: 'Dispute record not found.' });

    const updated = await db
      .update(copyrightDisputes)
      .set({
        status: parsed.data.status,
        resolutionNotes: parsed.data.resolutionNotes ?? existing[0].resolutionNotes,
      })
      .where(eq(copyrightDisputes.id, id))
      .returning();

    if (parsed.data.status === 'takedown_enforced' && existing[0].trackId) {
      await db
        .update(tracks)
        .set({
          submissionStatus: 'archived',
          reviewNotes: `Archived under DMCA / Rights Dispute #${id}`,
        })
        .where(eq(tracks.id, existing[0].trackId));
    }

    await logAdminAction(
      req.dbUser!,
      `DISPUTE_${parsed.data.status.toUpperCase()}`,
      'copyright_dispute',
      id,
      `Dispute on "${existing[0].trackTitle}" (${existing[0].disputeType}) -> ${parsed.data.status}`,
    );

    res.json({ dispute: updated[0] });
  } catch (error) {
    console.error('Admin dispute update error:', error);
    res.status(500).json({ error: 'Failed to update copyright dispute.' });
  }
});

// Admin Network Inquiry Status Update
app.patch('/api/admin/inquiries/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid inquiry ID.' });

    const schema = z.object({ status: z.enum(['new', 'reviewed', 'responded']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid inquiry status.' });

    const updated = await db
      .update(networkInquiries)
      .set({ status: parsed.data.status })
      .where(eq(networkInquiries.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Inquiry not found.' });

    await logAdminAction(
      req.dbUser!,
      'INQUIRY_UPDATED',
      'network_inquiry',
      id,
      `Inquiry from ${updated[0].email} (${updated[0].topic}) -> ${parsed.data.status}`,
    );

    res.json({ inquiry: updated[0] });
  } catch (error) {
    console.error('Admin inquiry update error:', error);
    res.status(500).json({ error: 'Failed to update inquiry.' });
  }
});

// Admin Sync Offer & Premiere Request Updates
app.patch('/api/admin/sync-offers/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid offer ID.' });

    const schema = z.object({ status: z.enum(['pending', 'accepted', 'declined']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid sync offer status.' });

    const updated = await db
      .update(syncLicensingOffers)
      .set({ status: parsed.data.status })
      .where(eq(syncLicensingOffers.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Sync offer not found.' });

    await logAdminAction(
      req.dbUser!,
      'SYNC_OFFER_UPDATED',
      'sync_licensing_offer',
      id,
      `Sync offer ($${updated[0].offerUsd}, ${updated[0].usageType}) -> ${parsed.data.status}`,
    );

    res.json({ syncOffer: updated[0] });
  } catch (error) {
    console.error('Admin sync offer update error:', error);
    res.status(500).json({ error: 'Failed to update sync offer.' });
  }
});

app.patch('/api/admin/premieres/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid premiere ID.' });

    const schema = z.object({ status: z.enum(['requested', 'scheduled', 'aired', 'declined']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid premiere status.' });

    const updated = await db
      .update(premiereRequests)
      .set({ status: parsed.data.status })
      .where(eq(premiereRequests.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Premiere request not found.' });

    await logAdminAction(
      req.dbUser!,
      'PREMIERE_UPDATED',
      'premiere_request',
      id,
      `Premiere "${updated[0].releaseTitle}" -> ${parsed.data.status}`,
    );

    res.json({ premiere: updated[0] });
  } catch (error) {
    console.error('Admin premiere update error:', error);
    res.status(500).json({ error: 'Failed to update premiere request.' });
  }
});

// ============================================================
// FULL-SITE ADMIN CMS: MEDIA UPLOAD, SITE CONFIG, PROMO AREA,
// STATION FIELD REGISTRY, TEMPLATES & REGISTERED ARTISTS CRUD
// ============================================================

function isSafeCtaLink(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (/^(home|channels|directory|charts|portals|helphub|about|admin)(:[a-z0-9_-]+)?$/i.test(trimmed)) {
    return true;
  }
  return isSafeUrl(trimmed);
}

app.post('/api/admin/upload-media', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      dataUrl: z.string().min(20).max(26_000_000),
      kind: z.enum(['image', 'audio']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Provide a valid base64 image or audio file.' });
    }
    const savedUrl = saveBase64MediaToUploads(parsed.data.dataUrl, parsed.data.kind);
    if (!savedUrl) {
      return res.status(400).json({ error: `Invalid ${parsed.data.kind} file encoding.` });
    }
    res.status(201).json({ url: savedUrl });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Unable to upload media asset.';
    res.status(400).json({ error: msg });
  }
});

// Global Site CMS Config (Front Page + Every Page Text, Pictures, Colors, Toggles)
app.patch('/api/admin/site-config', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnRequest();
    const rawPatch = req.body as Partial<SiteCmsConfig>;
    if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
      return res.status(400).json({ error: 'Invalid site configuration payload.' });
    }

    const allowedKeys = Object.keys(DEFAULT_SITE_CMS_CONFIG) as (keyof SiteCmsConfig)[];
    const sanitizedPatch: Partial<SiteCmsConfig> = {};
    const imageKeys: (keyof SiteCmsConfig)[] = [
      'heroImageUrl',
      'artistOfMonthImageUrl',
      'poloEnergyFallbackImageUrl',
      'eventsHeaderImageUrl',
    ];

    for (const key of allowedKeys) {
      if (!(key in rawPatch)) continue;
      const val = rawPatch[key];
      const defaultVal = DEFAULT_SITE_CMS_CONFIG[key];
      if (typeof defaultVal === 'boolean') {
        if (typeof val === 'boolean') {
          (sanitizedPatch as Record<string, unknown>)[key] = val;
        }
      } else if (typeof defaultVal === 'string') {
        if (typeof val !== 'string') continue;
        let nextVal = val.trim();
        if (imageKeys.includes(key)) {
          if (nextVal.startsWith('data:image/')) {
            const saved = saveBase64MediaToUploads(nextVal, 'image');
            if (!saved) return res.status(400).json({ error: `Invalid image upload for ${key}.` });
            nextVal = saved;
          } else if (!isSafeUrl(nextVal)) {
            return res.status(400).json({ error: `Unsafe image URL for ${key}.` });
          }
        } else if (key === 'primaryAccentColor' || key === 'canvasBgColor') {
          if (!/^#[0-9A-Fa-f]{6}$/.test(nextVal)) {
            return res.status(400).json({ error: `Invalid hex color for ${key}.` });
          }
        } else if (nextVal.length > 2000) {
          return res.status(400).json({ error: `Field ${key} exceeds maximum length.` });
        }
        (sanitizedPatch as Record<string, unknown>)[key] = nextVal;
      }
    }

    const existingRows = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.settingKey, 'global_cms'))
      .limit(1);

    const currentConfig = mergeSiteCmsConfig(existingRows[0]?.configJson);
    const nextConfig: SiteCmsConfig = { ...currentConfig, ...sanitizedPatch };

    if (existingRows.length > 0) {
      await db
        .update(siteSettings)
        .set({
          configJson: JSON.stringify(nextConfig),
          updatedByEmail: req.dbUser!.email,
          updatedAt: new Date(),
        })
        .where(eq(siteSettings.settingKey, 'global_cms'));
    } else {
      await db.insert(siteSettings).values({
        settingKey: 'global_cms',
        configJson: JSON.stringify(nextConfig),
        updatedByEmail: req.dbUser!.email,
      });
    }

    await logAdminAction(
      req.dbUser!,
      'SITE_CMS_UPDATED',
      'site_settings',
      'global_cms',
      `Updated site CMS fields: ${Object.keys(sanitizedPatch).join(', ')}`,
    );

    res.json({ siteConfig: nextConfig });
  } catch (error: unknown) {
    console.error('Update site CMS error:', error);
    const msg = error instanceof Error ? error.message : 'Failed to save site configuration.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/admin/site-config/reset', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureSeededOnRequest();
    await db
      .update(siteSettings)
      .set({
        configJson: JSON.stringify(DEFAULT_SITE_CMS_CONFIG),
        updatedByEmail: req.dbUser!.email,
        updatedAt: new Date(),
      })
      .where(eq(siteSettings.settingKey, 'global_cms'));

    await logAdminAction(
      req.dbUser!,
      'SITE_CMS_RESET',
      'site_settings',
      'global_cms',
      'Reset site CMS settings to Polo Energy platform defaults',
    );
    res.json({ siteConfig: DEFAULT_SITE_CMS_CONFIG });
  } catch (error) {
    console.error('Reset site CMS error:', error);
    res.status(500).json({ error: 'Could not reset site settings.' });
  }
});

// Front-Page Promotional Area CRUD (Pictures, Music, Videos, Announcements)
const promoItemSchema = z.object({
  title: z.string().min(2).max(160),
  subtitle: z.string().max(180).optional().nullable(),
  body: z.string().min(4).max(1500),
  contentType: z.enum(['image', 'music', 'video', 'announcement']).default('image'),
  badgeLabel: z.string().max(60).optional().nullable(),
  mediaImageUrl: z.string().max(14_000_000).optional().nullable(),
  audioUrl: z.string().max(26_000_000).optional().nullable(),
  youtubeUrl: z.string().max(400).optional().nullable(),
  ctaLabel: z.string().max(60).optional().nullable(),
  ctaUrl: z.string().max(400).optional().nullable(),
  bgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#111827'),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#FACC15'),
  placement: z.enum(['frontpage_promo', 'frontpage_banner', 'sidebar']).default('frontpage_promo'),
  displayOrder: z.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

app.post('/api/admin/promos', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = promoItemSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please complete promotional title, body, and valid media fields.' });
    }
    const d = parsed.data;
    if (!isSafeCtaLink(d.ctaUrl)) {
      return res.status(400).json({ error: 'Invalid CTA destination URL.' });
    }

    let resolvedImage = d.mediaImageUrl?.trim() || null;
    if (resolvedImage && resolvedImage.startsWith('data:image/')) {
      resolvedImage = saveBase64MediaToUploads(resolvedImage, 'image');
    } else if (!isSafeUrl(resolvedImage)) {
      return res.status(400).json({ error: 'Invalid promotional image URL.' });
    }

    let resolvedAudio = d.audioUrl?.trim() || null;
    if (resolvedAudio && resolvedAudio.startsWith('data:audio/')) {
      resolvedAudio = saveBase64MediaToUploads(resolvedAudio, 'audio');
    } else if (!isSafeUrl(resolvedAudio)) {
      return res.status(400).json({ error: 'Invalid promotional audio URL.' });
    }

    let youtubeVideoId: string | null = null;
    let resolvedYoutube = d.youtubeUrl?.trim() || null;
    if (d.contentType === 'video' && resolvedYoutube) {
      youtubeVideoId = extractYouTubeVideoId(resolvedYoutube);
      if (!youtubeVideoId) {
        return res.status(400).json({ error: 'Enter a valid YouTube link for video promotions.' });
      }
      if (!resolvedImage) {
        resolvedImage = `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`;
      }
    } else if (d.contentType !== 'video') {
      resolvedYoutube = null;
    }

    const inserted = await db
      .insert(promotionalItems)
      .values({
        title: d.title.trim(),
        subtitle: d.subtitle?.trim() || null,
        body: d.body.trim(),
        contentType: d.contentType,
        badgeLabel: d.badgeLabel?.trim() || 'Featured Promo',
        mediaImageUrl: resolvedImage,
        audioUrl: resolvedAudio,
        youtubeUrl: resolvedYoutube,
        youtubeVideoId,
        ctaLabel: d.ctaLabel?.trim() || 'Explore Now',
        ctaUrl: d.ctaUrl?.trim() || null,
        bgColor: d.bgColor,
        accentColor: d.accentColor,
        placement: d.placement,
        displayOrder: d.displayOrder,
        isActive: d.isActive,
        createdByEmail: req.dbUser!.email,
      })
      .returning();

    await logAdminAction(req.dbUser!, 'PROMO_CREATED', 'promotional_item', inserted[0].id, `Created promo "${inserted[0].title}" (${inserted[0].contentType})`);
    res.status(201).json({ promo: inserted[0] });
  } catch (error: unknown) {
    console.error('Create promo error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not create promotional item.' });
  }
});

app.patch('/api/admin/promos/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid promo ID.' });
    const parsed = promoItemSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid promotional update.' });

    const d = parsed.data;
    if (d.ctaUrl !== undefined && !isSafeCtaLink(d.ctaUrl)) {
      return res.status(400).json({ error: 'Invalid CTA destination URL.' });
    }

    const patch: Record<string, unknown> = { ...d };
    if (typeof d.mediaImageUrl === 'string') {
      if (d.mediaImageUrl.startsWith('data:image/')) {
        patch.mediaImageUrl = saveBase64MediaToUploads(d.mediaImageUrl, 'image');
      } else if (!isSafeUrl(d.mediaImageUrl)) {
        return res.status(400).json({ error: 'Invalid image URL.' });
      }
    }
    if (typeof d.audioUrl === 'string') {
      if (d.audioUrl.startsWith('data:audio/')) {
        patch.audioUrl = saveBase64MediaToUploads(d.audioUrl, 'audio');
      } else if (!isSafeUrl(d.audioUrl)) {
        return res.status(400).json({ error: 'Invalid audio URL.' });
      }
    }
    if (typeof d.youtubeUrl === 'string' && d.youtubeUrl.trim()) {
      const vid = extractYouTubeVideoId(d.youtubeUrl);
      if (!vid) return res.status(400).json({ error: 'Invalid YouTube link.' });
      patch.youtubeVideoId = vid;
    }

    const updated = await db
      .update(promotionalItems)
      .set(patch)
      .where(eq(promotionalItems.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Promotional item not found.' });

    await logAdminAction(req.dbUser!, 'PROMO_UPDATED', 'promotional_item', id, `Updated promo "${updated[0].title}"`);
    res.json({ promo: updated[0] });
  } catch (error: unknown) {
    console.error('Update promo error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Could not update promotional item.' });
  }
});

app.delete('/api/admin/promos/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid promo ID.' });
    const deleted = await db.delete(promotionalItems).where(eq(promotionalItems.id, id)).returning();
    if (!deleted.length) return res.status(404).json({ error: 'Promotional item not found.' });
    await logAdminAction(req.dbUser!, 'PROMO_DELETED', 'promotional_item', id, `Deleted promo "${deleted[0].title}"`);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete promo error:', error);
    res.status(500).json({ error: 'Could not delete promotional item.' });
  }
});

// Station Field Registry CRUD
app.post('/api/admin/field-registry', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      fieldKey: z.string().min(2).max(60).regex(/^[a-zA-Z][a-zA-Z0-9_]*$/),
      label: z.string().min(2).max(100),
      fieldType: z.enum(['text', 'textarea', 'number', 'color', 'image', 'select', 'boolean']).default('text'),
      sectionGroup: z.enum(['core', 'visual', 'global', 'audio', 'custom']).default('custom'),
      optionsJson: z.string().max(1000).optional().nullable(),
      defaultValue: z.string().max(400).optional().nullable(),
      showOnHomepage: z.boolean().default(true),
      displayOrder: z.number().int().min(0).max(999).default(50),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Enter a valid alphanumeric fieldKey (camelCase) and label.' });
    }
    const inserted = await db
      .insert(stationFieldRegistry)
      .values({
        ...parsed.data,
        isCore: false,
      })
      .returning();

    await logAdminAction(req.dbUser!, 'FIELD_REGISTRY_ADDED', 'station_field_registry', inserted[0].id, `Registered station field "${inserted[0].fieldKey}"`);
    res.status(201).json({ field: inserted[0] });
  } catch (error: unknown) {
    console.error('Add field registry error:', error);
    res.status(400).json({ error: 'Field key may already exist or payload is invalid.' });
  }
});

app.patch('/api/admin/field-registry/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid field ID.' });
    const schema = z.object({
      label: z.string().min(2).max(100).optional(),
      showOnHomepage: z.boolean().optional(),
      defaultValue: z.string().max(400).nullable().optional(),
      optionsJson: z.string().max(1000).nullable().optional(),
      displayOrder: z.number().int().min(0).max(999).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid field registry update.' });

    const updated = await db
      .update(stationFieldRegistry)
      .set(parsed.data)
      .where(eq(stationFieldRegistry.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Registry field not found.' });
    res.json({ field: updated[0] });
  } catch (error) {
    console.error('Update field registry error:', error);
    res.status(500).json({ error: 'Failed to update registry field.' });
  }
});

app.delete('/api/admin/field-registry/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid field ID.' });
    const existing = await db.select().from(stationFieldRegistry).where(eq(stationFieldRegistry.id, id)).limit(1);
    if (!existing.length) return res.status(404).json({ error: 'Field not found.' });
    if (existing[0].isCore) return res.status(400).json({ error: 'Core station fields cannot be deleted; toggle their visibility instead.' });
    await db.delete(stationFieldRegistry).where(eq(stationFieldRegistry.id, id));
    await logAdminAction(req.dbUser!, 'FIELD_REGISTRY_DELETED', 'station_field_registry', id, `Removed custom field "${existing[0].fieldKey}"`);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete field registry error:', error);
    res.status(500).json({ error: 'Failed to delete registry field.' });
  }
});

// Station Templates CRUD
app.post('/api/admin/station-templates', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      name: z.string().min(2).max(100),
      description: z.string().max(400).optional(),
      templateJson: z.string().min(2).max(10000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter a valid template name and settings.' });
    JSON.parse(parsed.data.templateJson); // validate JSON syntax

    const inserted = await db
      .insert(stationTemplates)
      .values({
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() || null,
        templateJson: parsed.data.templateJson,
        createdByEmail: req.dbUser!.email,
      })
      .returning();

    await logAdminAction(req.dbUser!, 'STATION_TEMPLATE_SAVED', 'station_template', inserted[0].id, `Saved station template "${inserted[0].name}"`);
    res.status(201).json({ template: inserted[0] });
  } catch (error) {
    console.error('Create station template error:', error);
    res.status(400).json({ error: 'Could not save station template.' });
  }
});

app.delete('/api/admin/station-templates/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid template ID.' });
    await db.delete(stationTemplates).where(eq(stationTemplates.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete station template error:', error);
    res.status(500).json({ error: 'Failed to delete station template.' });
  }
});

// Registered Artists Full Admin Management (List / Create / Edit All Fields / Delete)
const adminArtistSchema = z.object({
  name: z.string().min(2).max(100),
  bio: z.string().min(5).max(1500),
  genres: z.string().min(2).max(200),
  region: z.string().min(2).max(100).default('Global'),
  avatarUrl: z.string().max(14_000_000).nullable().optional(),
  verified: z.boolean().optional(),
  featured: z.boolean().optional(),
  artistOfTheWeek: z.boolean().optional(),
  artistOfTheMonth: z.boolean().optional(),
  isNewlyEmerged: z.boolean().optional(),
  followersCount: z.number().int().min(0).max(50_000_000).optional(),
  monthlyListeners: z.number().int().min(0).max(100_000_000).optional(),
  upcomingRelease: z.string().max(220).nullable().optional(),
  interviewSummary: z.string().max(1200).nullable().optional(),
});

app.post('/api/admin/artists', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = adminArtistSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Complete required artist name, genres, and bio.' });

    let resolvedAvatar = parsed.data.avatarUrl ?? null;
    if (resolvedAvatar && resolvedAvatar.startsWith('data:image/')) {
      resolvedAvatar = saveBase64MediaToUploads(resolvedAvatar, 'image');
    } else if (!isSafeUrl(resolvedAvatar)) {
      return res.status(400).json({ error: 'Invalid avatar image URL.' });
    }

    const inserted = await db
      .insert(artists)
      .values({
        slug: slugify(parsed.data.name),
        name: parsed.data.name.trim(),
        bio: parsed.data.bio.trim(),
        genres: parsed.data.genres.trim(),
        region: parsed.data.region.trim(),
        avatarUrl: resolvedAvatar,
        verified: parsed.data.verified ?? true,
        featured: parsed.data.featured ?? false,
        artistOfTheWeek: parsed.data.artistOfTheWeek ?? false,
        artistOfTheMonth: parsed.data.artistOfTheMonth ?? false,
        isNewlyEmerged: parsed.data.isNewlyEmerged ?? true,
        followersCount: parsed.data.followersCount ?? 0,
        monthlyListeners: parsed.data.monthlyListeners ?? 0,
        upcomingRelease: parsed.data.upcomingRelease || null,
        interviewSummary: parsed.data.interviewSummary || null,
      })
      .returning();

    await logAdminAction(req.dbUser!, 'ARTIST_CREATED', 'artist', inserted[0].id, `Created registered artist "${inserted[0].name}"`);
    res.status(201).json({ artist: inserted[0] });
  } catch (error: unknown) {
    console.error('Admin create artist error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to create artist.' });
  }
});

app.patch('/api/admin/artists/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid artist ID.' });
    const parsed = adminArtistSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid artist update payload.' });

    const patch: Record<string, unknown> = { ...parsed.data };
    if (typeof parsed.data.avatarUrl === 'string') {
      if (parsed.data.avatarUrl.startsWith('data:image/')) {
        patch.avatarUrl = saveBase64MediaToUploads(parsed.data.avatarUrl, 'image');
      } else if (!isSafeUrl(parsed.data.avatarUrl)) {
        return res.status(400).json({ error: 'Invalid avatar URL.' });
      }
    }

    // If promoting to Artist of the Month or Polo Energy Spotlight, clear exclusive flag from others
    if (parsed.data.artistOfTheMonth === true) {
      await db.update(artists).set({ artistOfTheMonth: false });
    }
    if (parsed.data.artistOfTheWeek === true) {
      await db.update(artists).set({ artistOfTheWeek: false });
    }

    const updated = await db
      .update(artists)
      .set(patch)
      .where(eq(artists.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Artist not found.' });

    await logAdminAction(req.dbUser!, 'ARTIST_UPDATED', 'artist', id, `Updated artist "${updated[0].name}"`);
    res.json({ artist: updated[0] });
  } catch (error: unknown) {
    console.error('Admin update artist error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update artist.' });
  }
});

app.delete('/api/admin/artists/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid artist ID.' });
    await db.update(tracks).set({ artistId: null }).where(eq(tracks.artistId, id));
    const deleted = await db.delete(artists).where(eq(artists.id, id)).returning();
    if (!deleted.length) return res.status(404).json({ error: 'Artist not found.' });
    await logAdminAction(req.dbUser!, 'ARTIST_DELETED', 'artist', id, `Removed artist "${deleted[0].name}"`);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Admin delete artist error:', error);
    res.status(500).json({ error: 'Failed to delete artist.' });
  }
});

// Admin Front-Page Uploads, Producers, Community Posts & Awards Management
app.patch('/api/admin/frontpage-uploads/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid upload ID.' });
    const schema = z.object({
      title: z.string().min(2).max(140).optional(),
      artistName: z.string().min(2).max(120).optional(),
      genre: z.string().max(80).optional(),
      featuredOnFrontPage: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid update.' });
    const updated = await db
      .update(frontpageUploads)
      .set(parsed.data)
      .where(eq(frontpageUploads.id, id))
      .returning();
    if (!updated.length) return res.status(404).json({ error: 'Upload not found.' });
    res.json({ upload: updated[0] });
  } catch (error) {
    console.error('Update frontpage upload error:', error);
    res.status(500).json({ error: 'Failed to update front-page upload.' });
  }
});

app.delete('/api/admin/frontpage-uploads/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid upload ID.' });
    await db.delete(frontpageUploads).where(eq(frontpageUploads.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete frontpage upload error:', error);
    res.status(500).json({ error: 'Failed to delete front-page upload.' });
  }
});

app.patch('/api/admin/producers/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid producer ID.' });
    const schema = z.object({
      name: z.string().min(2).max(100).optional(),
      bio: z.string().max(1200).optional(),
      specialties: z.string().max(240).optional(),
      region: z.string().max(100).optional(),
      verified: z.boolean().optional(),
      featured: z.boolean().optional(),
      openForCollab: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid producer update.' });
    const updated = await db.update(producers).set(parsed.data).where(eq(producers.id, id)).returning();
    if (!updated.length) return res.status(404).json({ error: 'Producer not found.' });
    res.json({ producer: updated[0] });
  } catch (error) {
    console.error('Admin producer update error:', error);
    res.status(500).json({ error: 'Failed to update producer.' });
  }
});

app.patch('/api/admin/community/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid post ID.' });
    const schema = z.object({
      title: z.string().min(3).max(180).optional(),
      body: z.string().min(5).max(2000).optional(),
      genre: z.string().max(80).optional(),
      scheduledDate: z.string().max(80).optional(),
      mediaUrl: z.string().max(14_000_000).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid post update.' });
    const patch: Record<string, unknown> = { ...parsed.data };
    if (typeof parsed.data.mediaUrl === 'string') {
      if (parsed.data.mediaUrl.startsWith('data:image/')) {
        patch.mediaUrl = saveBase64MediaToUploads(parsed.data.mediaUrl, 'image');
      } else if (!isSafeUrl(parsed.data.mediaUrl)) {
        return res.status(400).json({ error: 'Invalid media URL.' });
      }
    }
    const updated = await db.update(communityPosts).set(patch).where(eq(communityPosts.id, id)).returning();
    if (!updated.length) return res.status(404).json({ error: 'Post not found.' });
    res.json({ post: updated[0] });
  } catch (error) {
    console.error('Admin community update error:', error);
    res.status(500).json({ error: 'Failed to update community post.' });
  }
});

app.delete('/api/admin/community/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid post ID.' });
    await db.delete(communityPosts).where(eq(communityPosts.id, id));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Admin community delete error:', error);
    res.status(500).json({ error: 'Failed to delete community post.' });
  }
});

app.patch('/api/admin/awards/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid nominee ID.' });
    const schema = z.object({
      nomineeName: z.string().min(2).max(120).optional(),
      subtitle: z.string().max(180).optional(),
      votesCount: z.number().int().min(0).max(10_000_000).optional(),
      finalist: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid nominee update.' });
    const updated = await db.update(awardsNominees).set(parsed.data).where(eq(awardsNominees.id, id)).returning();
    if (!updated.length) return res.status(404).json({ error: 'Nominee not found.' });
    res.json({ nominee: updated[0] });
  } catch (error) {
    console.error('Admin award update error:', error);
    res.status(500).json({ error: 'Failed to update award nominee.' });
  }
});

async function startServer() {
  registerStudioRoutes(app, {
    ensureSeededOnRequest,
    isSafeUrl,
    saveBase64MediaToUploads,
    logAdminAction,
  });

  const PORT = Number(process.env.PORT) || 3000;
  const distPath = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && hasBuiltDist);

  const httpServer = http.createServer(app);
  broadcastWsHub.attach(httpServer);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: { server: httpServer } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Polo Energy AI Radio & TV Studio server running in ${isProduction ? 'production' : 'development'} mode on http://0.0.0.0:${PORT}`,
    );
  });
}

startServer();
