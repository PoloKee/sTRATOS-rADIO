import crypto from 'crypto';
import type { Express, Response } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  artists,
  blockedChatUsers,
  broadcastIncidents,
  broadcastRecordings,
  broadcastRolePermissions,
  broadcastScenes,
  broadcastSchedules,
  broadcastSessions,
  countdownEntries,
  countdownShows,
  guestInvites,
  liveChatMessages,
  livePolls,
  livePollVotes,
  rundownSegments,
  segmentTemplates,
  showRundowns,
  siteSettings,
  songRequests,
  stations,
  studioMediaAssets,
  tracks,
  viewerSessions,
} from '../db/schema.ts';
import {
  type AuthRequest,
  optionalAuth,
  requireAuth,
} from '../middleware/auth.ts';
import {
  canAccessBroadcastStudio,
  DEFAULT_BROADCAST_ROLES,
  mapAccountRoleToBroadcastRole,
  roleHasCapability,
} from '../lib/studioRbac.ts';
import type { StudioCapability } from '../types/studio.ts';
import { DEFAULT_STUDIO_INFRASTRUCTURE_SETTINGS } from '../db/studioSeeds.ts';
import { runExecutiveBroadcastProducer } from '../lib/ollama.ts';
import { broadcastWsHub } from './broadcastWs.ts';

export interface StudioRouteHelpers {
  ensureSeededOnRequest: () => Promise<void>;
  isSafeUrl: (url: string | null | undefined) => boolean;
  saveBase64MediaToUploads: (dataUrl: string, kind: 'audio' | 'image') => string | null;
  logAdminAction: (
    actor: { uid: string; email: string },
    action: string,
    entityType: string,
    entityId: string | number | null,
    details: string,
  ) => Promise<void>;
}

const chatLimiterMap = new Map<string, number[]>();

function isRateLimited(key: string, maxPerMin: number): boolean {
  const now = Date.now();
  const prev = (chatLimiterMap.get(key) || []).filter((ts) => now - ts < 60_000);
  if (prev.length >= maxPerMin) {
    chatLimiterMap.set(key, prev);
    return true;
  }
  prev.push(now);
  chatLimiterMap.set(key, prev);
  return false;
}

function sanitizeText(raw: string): string {
  return raw.replace(/[<>]/g, '').trim();
}

async function getCustomRoleMatrix(): Promise<Record<string, StudioCapability[]>> {
  const rows = await db.select().from(broadcastRolePermissions);
  const matrix: Record<string, StudioCapability[]> = {};
  for (const r of rows) {
    try {
      const caps = JSON.parse(r.capabilitiesJson);
      if (Array.isArray(caps)) matrix[r.roleKey] = caps as StudioCapability[];
    } catch {
      // ignore invalid
    }
  }
  return matrix;
}

async function requireCapability(
  req: AuthRequest,
  res: Response,
  cap: StudioCapability,
): Promise<boolean> {
  if (!req.dbUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return false;
  }
  const matrix = await getCustomRoleMatrix();
  const allowed = roleHasCapability(req.dbUser.role, cap, req.dbUser.email, matrix);
  if (!allowed) {
    res.status(403).json({
      error: `Permission denied: role lacks "${cap}" broadcast capability.`,
    });
    return false;
  }
  return true;
}

function parseSceneRow(row: typeof broadcastScenes.$inferSelect) {
  let layers = [];
  try {
    layers = JSON.parse(row.layersJson);
  } catch {
    layers = [];
  }
  return { ...row, layers };
}

function parseSegmentRow(row: typeof segmentTemplates.$inferSelect) {
  let elements = [];
  try {
    elements = JSON.parse(row.elementsJson);
  } catch {
    elements = [];
  }
  return { ...row, elements };
}

function parsePollRow(row: typeof livePolls.$inferSelect) {
  let options = [];
  try {
    options = JSON.parse(row.optionsJson);
  } catch {
    options = [];
  }
  return { ...row, options };
}

async function getActiveSessionOrDefault() {
  const rows = await db
    .select()
    .from(broadcastSessions)
    .orderBy(desc(broadcastSessions.id))
    .limit(1);
  return rows[0] || null;
}

export function registerStudioRoutes(app: Express, helpers: StudioRouteHelpers) {
  const { ensureSeededOnRequest, isSafeUrl, saveBase64MediaToUploads, logAdminAction } = helpers;

  // =========================================================================
  // 1. PUBLIC AUDIENCE EXPERIENCE (/api/live/*)
  // =========================================================================
  app.get('/api/live/status', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnRequest();
      const stationIdParam = Number(req.query.stationId) || null;
      const session = await getActiveSessionOrDefault();
      const targetStationId = stationIdParam || session?.stationId || 1;

      const [
        allScenes,
        allSegments,
        countdownShowRows,
        chatRows,
        pollRows,
        vodRows,
        requestRows,
        scheduleRows,
      ] = await Promise.all([
        db.select().from(broadcastScenes).orderBy(asc(broadcastScenes.id)),
        db.select().from(segmentTemplates).orderBy(asc(segmentTemplates.id)),
        db.select().from(countdownShows).orderBy(desc(countdownShows.id)),
        db
          .select()
          .from(liveChatMessages)
          .where(
            and(
              sql`${liveChatMessages.moderatedStatus} IN ('visible', 'pinned')`,
              sql`${liveChatMessages.kind} != 'backstage'`,
            ),
          )
          .orderBy(desc(liveChatMessages.id))
          .limit(60),
        db.select().from(livePolls).orderBy(desc(livePolls.id)).limit(8),
        db
          .select()
          .from(broadcastRecordings)
          .where(
            and(
              eq(broadcastRecordings.rightsCleared, true),
              eq(broadcastRecordings.isPublishedVod, true),
            ),
          )
          .orderBy(desc(broadcastRecordings.id))
          .limit(24),
        db.select().from(songRequests).orderBy(desc(songRequests.id)).limit(20),
        db.select().from(broadcastSchedules).orderBy(asc(broadcastSchedules.scheduledStart)).limit(20),
      ]);

      const activeCountdownId = session?.activeCountdownId || countdownShowRows[0]?.id || null;
      let countdownEntriesList: (typeof countdownEntries.$inferSelect)[] = [];
      if (activeCountdownId) {
        countdownEntriesList = await db
          .select()
          .from(countdownEntries)
          .where(eq(countdownEntries.showId, activeCountdownId))
          .orderBy(asc(countdownEntries.position));
      }

      const activeScene = allScenes.find((s) => s.id === session?.activeSceneId) || allScenes[0] || null;
      const activeSegmentTemplate =
        allSegments.find((s) => s.id === session?.activeSegmentTemplateId) || allSegments[0] || null;
      const wsCounts = broadcastWsHub.getAudienceCounts(targetStationId);

      res.json({
        session,
        activeScene: activeScene ? parseSceneRow(activeScene) : null,
        activeSegmentTemplate: activeSegmentTemplate ? parseSegmentRow(activeSegmentTemplate) : null,
        activeCountdown: countdownShowRows.find((c) => c.id === activeCountdownId) || null,
        countdownShows: countdownShowRows,
        countdownEntries: countdownEntriesList,
        chatMessages: chatRows.reverse(),
        polls: pollRows.map(parsePollRow),
        vodRecordings: vodRows,
        songRequests: requestRows,
        schedules: scheduleRows,
        liveCounts: wsCounts,
      });
    } catch (err) {
      console.error('Live status error:', err);
      res.status(500).json({ error: 'Unable to fetch live broadcast state.' });
    }
  });

  app.get('/api/live/countdowns/:id', async (req, res) => {
    try {
      await ensureSeededOnRequest();
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid countdown ID.' });
      const [show] = await db.select().from(countdownShows).where(eq(countdownShows.id, id)).limit(1);
      if (!show) return res.status(404).json({ error: 'Countdown show not found.' });
      const entries = await db
        .select()
        .from(countdownEntries)
        .where(eq(countdownEntries.showId, id))
        .orderBy(asc(countdownEntries.position));
      res.json({ show, entries });
    } catch (err) {
      console.error('Fetch countdown error:', err);
      res.status(500).json({ error: 'Failed to load countdown.' });
    }
  });

  app.post('/api/live/countdowns/:entryId/vote', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnRequest();
      const entryId = Number(req.params.entryId);
      if (!Number.isInteger(entryId)) return res.status(400).json({ error: 'Invalid entry ID.' });
      const voterKey = req.dbUser?.uid || req.ip || 'anon';
      if (isRateLimited(`cdvote:${voterKey}:${entryId}`, 3)) {
        return res.status(429).json({ error: 'Vote rate limit reached. Please wait a moment.' });
      }
      const [updated] = await db
        .update(countdownEntries)
        .set({ votesCount: sql`${countdownEntries.votesCount} + 1` })
        .where(eq(countdownEntries.id, entryId))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Countdown entry not found.' });
      const session = await getActiveSessionOrDefault();
      if (session?.stationId) {
        broadcastWsHub.broadcastToStation(session.stationId, {
          type: 'countdown:vote',
          entryId: updated.id,
          votesCount: updated.votesCount,
          showId: updated.showId,
        });
      }
      res.json({ entry: updated });
    } catch (err) {
      console.error('Countdown vote error:', err);
      res.status(500).json({ error: 'Unable to record countdown vote.' });
    }
  });

  app.post('/api/live/polls/:pollId/vote', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnRequest();
      const pollId = Number(req.params.pollId);
      const schema = z.object({ optionId: z.string().min(1).max(60), voterKey: z.string().max(120).optional() });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(pollId) || !parsed.success) {
        return res.status(400).json({ error: 'Invalid poll vote request.' });
      }
      const voterKey = req.dbUser?.uid || parsed.data.voterKey || req.ip || 'anon';
      const [poll] = await db.select().from(livePolls).where(eq(livePolls.id, pollId)).limit(1);
      if (!poll) return res.status(404).json({ error: 'Poll not found.' });
      if (poll.status !== 'active') return res.status(400).json({ error: 'This poll is closed.' });

      const existingVote = await db
        .select()
        .from(livePollVotes)
        .where(and(eq(livePollVotes.pollId, pollId), eq(livePollVotes.voterKey, voterKey)))
        .limit(1);
      if (existingVote.length > 0) {
        return res.status(409).json({ error: 'You already voted in this live poll.' });
      }

      const opts = JSON.parse(poll.optionsJson) as { id: string; label: string; votes: number }[];
      const targetOpt = opts.find((o) => o.id === parsed.data.optionId);
      if (!targetOpt) return res.status(400).json({ error: 'Invalid poll option.' });
      targetOpt.votes += 1;

      await db.insert(livePollVotes).values({
        pollId,
        voterKey,
        optionId: parsed.data.optionId,
      });

      const [updated] = await db
        .update(livePolls)
        .set({ optionsJson: JSON.stringify(opts) })
        .where(eq(livePolls.id, pollId))
        .returning();

      const parsedPoll = parsePollRow(updated);
      broadcastWsHub.broadcastToStation(updated.stationId || 1, {
        type: 'poll:update',
        poll: parsedPoll,
      });
      res.json({ poll: parsedPoll });
    } catch (err) {
      console.error('Poll vote error:', err);
      res.status(500).json({ error: 'Failed to submit poll vote.' });
    }
  });

  app.post('/api/live/chat', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnRequest();
      const schema = z.object({
        stationId: z.number().int().positive().optional(),
        authorName: z.string().min(1).max(60),
        message: z.string().min(1).max(400),
        kind: z.enum(['chat', 'reaction', 'backstage']).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Enter a message (1–400 chars).' });
      }
      const authorName = req.dbUser?.displayName || sanitizeText(parsed.data.authorName);
      const message = sanitizeText(parsed.data.message);
      if (!message) return res.status(400).json({ error: 'Message cannot be empty.' });

      const stationId = parsed.data.stationId || 1;
      const rateKey = `chat:${req.dbUser?.uid || req.ip || authorName}`;
      if (isRateLimited(rateKey, 12)) {
        return res.status(429).json({ error: 'Slow down—chat rate limit reached.' });
      }

      // Check block list
      const blocked = await db
        .select()
        .from(blockedChatUsers)
        .where(
          sql`lower(${blockedChatUsers.targetNameOrUid}) IN (${authorName.toLowerCase()}, ${(req.dbUser?.uid || '').toLowerCase()})`,
        )
        .limit(1);
      if (blocked.length > 0) {
        return res.status(403).json({ error: 'You have been muted/blocked from live chat by a moderator.' });
      }

      const kind =
        parsed.data.kind === 'backstage' && req.dbUser && canAccessBroadcastStudio(req.dbUser.role, req.dbUser.email)
          ? 'backstage'
          : parsed.data.kind === 'reaction'
            ? 'reaction'
            : 'chat';

      const session = await getActiveSessionOrDefault();
      const authorRole = req.dbUser
        ? mapAccountRoleToBroadcastRole(req.dbUser.role, req.dbUser.email)
        : 'viewer';

      const [inserted] = await db
        .insert(liveChatMessages)
        .values({
          stationId,
          sessionId: session?.id || null,
          authorUid: req.dbUser?.uid || null,
          authorName,
          authorRole,
          message,
          kind,
          moderatedStatus: 'visible',
        })
        .returning();

      if (kind === 'backstage') {
        broadcastWsHub.broadcastToStation(stationId, { type: 'chat:backstage', message: inserted }, ['studio', 'guest']);
      } else {
        broadcastWsHub.broadcastToStation(stationId, { type: 'chat:message', message: inserted });
      }
      res.status(201).json({ message: inserted });
    } catch (err) {
      console.error('Live chat error:', err);
      res.status(500).json({ error: 'Failed to send chat message.' });
    }
  });

  app.post('/api/live/requests', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnRequest();
      const schema = z.object({
        stationId: z.number().int().positive().optional(),
        requesterName: z.string().min(1).max(80),
        trackTitle: z.string().min(1).max(120),
        artistName: z.string().min(1).max(100),
        dedicationNote: z.string().max(300).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Complete track title, artist, and your name.' });
      const stationId = parsed.data.stationId || 1;
      const [inserted] = await db
        .insert(songRequests)
        .values({
          stationId,
          requesterName: sanitizeText(parsed.data.requesterName),
          trackTitle: sanitizeText(parsed.data.trackTitle),
          artistName: sanitizeText(parsed.data.artistName),
          dedicationNote: parsed.data.dedicationNote ? sanitizeText(parsed.data.dedicationNote) : null,
          status: 'pending',
        })
        .returning();
      broadcastWsHub.broadcastToStation(stationId, { type: 'request:new', request: inserted }, ['studio']);
      res.status(201).json({ request: inserted });
    } catch (err) {
      console.error('Song request error:', err);
      res.status(500).json({ error: 'Failed to submit song request.' });
    }
  });

  app.post('/api/live/telemetry', async (req, res) => {
    try {
      await ensureSeededOnRequest();
      const schema = z.object({
        clientKey: z.string().min(3).max(120),
        stationId: z.number().int().positive().optional(),
        mode: z.enum(['listen', 'watch']),
        deviceCategory: z.enum(['desktop', 'mobile', 'tablet']).optional(),
        regionLabel: z.string().max(80).optional(),
        durationDeltaSec: z.number().int().min(0).max(120).optional(),
        bufferingIncrement: z.number().int().min(0).max(10).optional(),
        commercialIncrement: z.number().int().min(0).max(10).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid telemetry payload.' });

      const session = await getActiveSessionOrDefault();
      const existing = await db
        .select()
        .from(viewerSessions)
        .where(eq(viewerSessions.clientKey, parsed.data.clientKey))
        .limit(1);

      if (existing.length > 0) {
        await db
          .update(viewerSessions)
          .set({
            stationId: parsed.data.stationId || session?.stationId || existing[0].stationId,
            mode: parsed.data.mode,
            durationSec: sql`${viewerSessions.durationSec} + ${parsed.data.durationDeltaSec ?? 15}`,
            bufferingEvents: sql`${viewerSessions.bufferingEvents} + ${parsed.data.bufferingIncrement ?? 0}`,
            commercialImpressions: sql`${viewerSessions.commercialImpressions} + ${parsed.data.commercialIncrement ?? 0}`,
            active: true,
            lastHeartbeatAt: new Date(),
          })
          .where(eq(viewerSessions.id, existing[0].id));
      } else {
        await db.insert(viewerSessions).values({
          clientKey: parsed.data.clientKey,
          stationId: parsed.data.stationId || session?.stationId || 1,
          sessionId: session?.id || null,
          mode: parsed.data.mode,
          deviceCategory: parsed.data.deviceCategory || 'desktop',
          regionLabel: parsed.data.regionLabel || 'Global',
          durationSec: parsed.data.durationDeltaSec ?? 5,
          bufferingEvents: parsed.data.bufferingIncrement ?? 0,
          commercialImpressions: parsed.data.commercialIncrement ?? 0,
          active: true,
        });
      }
      res.json({ ok: true });
    } catch (err) {
      console.error('Telemetry record error:', err);
      res.status(500).json({ error: 'Telemetry failed.' });
    }
  });

  // =========================================================================
  // 2. REMOTE GUEST GREEN ROOM (Secure Invite Token Gate)
  // =========================================================================
  app.get('/api/guest/:token', async (req, res) => {
    try {
      await ensureSeededOnRequest();
      const token = (req.params.token || '').trim();
      if (!token) return res.status(400).json({ error: 'Invite token required.' });
      const [invite] = await db
        .select()
        .from(guestInvites)
        .where(eq(guestInvites.inviteToken, token))
        .limit(1);
      if (!invite) return res.status(404).json({ error: 'Guest invite not found or expired.' });
      if (invite.status === 'removed') {
        return res.status(403).json({ error: 'This guest invitation has been closed by the studio producer.' });
      }
      const session = await getActiveSessionOrDefault();
      res.json({ invite, session });
    } catch (err) {
      console.error('Guest token fetch error:', err);
      res.status(500).json({ error: 'Unable to load guest room.' });
    }
  });

  app.post('/api/guest/:token/consent', async (req, res) => {
    try {
      await ensureSeededOnRequest();
      const token = (req.params.token || '').trim();
      const schema = z.object({
        guestName: z.string().min(2).max(80).optional(),
        consentSigned: z.literal(true),
        cameraEnabled: z.boolean().optional(),
        micMuted: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Explicit broadcast & recording consent is required.' });
      }

      const [existing] = await db.select().from(guestInvites).where(eq(guestInvites.inviteToken, token)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Invite not found.' });
      if (existing.status === 'removed') return res.status(403).json({ error: 'Invite revoked.' });

      const nextStatus = existing.status === 'invited' ? 'waiting_room' : existing.status;
      const [updated] = await db
        .update(guestInvites)
        .set({
          guestName: parsed.data.guestName ? sanitizeText(parsed.data.guestName) : existing.guestName,
          consentSigned: true,
          consentSignedAt: new Date().toISOString(),
          status: nextStatus,
          cameraEnabled: parsed.data.cameraEnabled ?? existing.cameraEnabled,
          micMuted: parsed.data.micMuted ?? existing.micMuted,
        })
        .where(eq(guestInvites.id, existing.id))
        .returning();

      const session = await getActiveSessionOrDefault();
      broadcastWsHub.broadcastToStation(session?.stationId || 1, {
        type: 'guest:updated',
        guest: updated,
      });
      res.json({ invite: updated });
    } catch (err) {
      console.error('Guest consent error:', err);
      res.status(500).json({ error: 'Could not save guest consent.' });
    }
  });

  // =========================================================================
  // 3. PRIVATE BROADCAST STUDIO BOOTSTRAP & CONTROL ROOM
  // =========================================================================
  app.get('/api/studio/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnRequest();
      if (!req.dbUser || !canAccessBroadcastStudio(req.dbUser.role, req.dbUser.email)) {
        return res.status(403).json({ error: 'Broadcast Studio requires DJ, Host, Producer, Engineer, or Admin privileges.' });
      }

      const [
        session,
        scenes,
        segments,
        countdowns,
        entries,
        media,
        guests,
        rundowns,
        rundownSegs,
        recordings,
        schedules,
        incidents,
        roles,
        infraSettingRow,
        viewerRows,
        chatRows,
        pollRows,
        requestRows,
      ] = await Promise.all([
        getActiveSessionOrDefault(),
        db.select().from(broadcastScenes).orderBy(asc(broadcastScenes.id)),
        db.select().from(segmentTemplates).orderBy(asc(segmentTemplates.id)),
        db.select().from(countdownShows).orderBy(desc(countdownShows.id)),
        db.select().from(countdownEntries).orderBy(asc(countdownEntries.position)),
        db.select().from(studioMediaAssets).orderBy(desc(studioMediaAssets.id)),
        db.select().from(guestInvites).orderBy(desc(guestInvites.id)),
        db.select().from(showRundowns).orderBy(desc(showRundowns.id)),
        db.select().from(rundownSegments).orderBy(asc(rundownSegments.sortOrder)),
        db.select().from(broadcastRecordings).orderBy(desc(broadcastRecordings.id)),
        db.select().from(broadcastSchedules).orderBy(asc(broadcastSchedules.scheduledStart)),
        db.select().from(broadcastIncidents).orderBy(desc(broadcastIncidents.id)).limit(40),
        db.select().from(broadcastRolePermissions).orderBy(asc(broadcastRolePermissions.id)),
        db.select().from(siteSettings).where(eq(siteSettings.settingKey, 'studio_infrastructure')).limit(1),
        db.select().from(viewerSessions).orderBy(desc(viewerSessions.id)).limit(500),
        db.select().from(liveChatMessages).orderBy(desc(liveChatMessages.id)).limit(80),
        db.select().from(livePolls).orderBy(desc(livePolls.id)).limit(20),
        db.select().from(songRequests).orderBy(desc(songRequests.id)).limit(40),
      ]);

      let infrastructure = DEFAULT_STUDIO_INFRASTRUCTURE_SETTINGS;
      if (infraSettingRow.length > 0) {
        try {
          infrastructure = {
            ...DEFAULT_STUDIO_INFRASTRUCTURE_SETTINGS,
            ...JSON.parse(infraSettingRow[0].configJson),
          };
        } catch {
          // keep default
        }
      }

      const entriesByShow = new Map<number, (typeof countdownEntries.$inferSelect)[]>();
      for (const e of entries) {
        const list = entriesByShow.get(e.showId) || [];
        list.push(e);
        entriesByShow.set(e.showId, list);
      }

      const segsByRundown = new Map<number, (typeof rundownSegments.$inferSelect)[]>();
      for (const seg of rundownSegs) {
        const list = segsByRundown.get(seg.rundownId) || [];
        list.push(seg);
        segsByRundown.set(seg.rundownId, list);
      }

      const wsCounts = broadcastWsHub.getAudienceCounts(session?.stationId || 1);

      // Compute strictly measured analytics from real viewerSessions + DB totals
      const totalUniqueClients = new Set(viewerRows.map((v) => v.clientKey)).size;
      const totalDurationSec = viewerRows.reduce((acc, v) => acc + v.durationSec, 0);
      const avgDurationSec = viewerRows.length > 0 ? Math.round(totalDurationSec / viewerRows.length) : 0;
      const totalBufferingEvents = viewerRows.reduce((acc, v) => acc + v.bufferingEvents, 0);
      const totalCommercialImpressions = viewerRows.reduce((acc, v) => acc + v.commercialImpressions, 0);
      const deviceBreakdown = { desktop: 0, mobile: 0, tablet: 0 };
      const regionBreakdown: Record<string, number> = {};
      for (const v of viewerRows) {
        if (v.deviceCategory === 'mobile') deviceBreakdown.mobile += 1;
        else if (v.deviceCategory === 'tablet') deviceBreakdown.tablet += 1;
        else deviceBreakdown.desktop += 1;
        const reg = v.regionLabel || 'Global';
        regionBreakdown[reg] = (regionBreakdown[reg] || 0) + 1;
      }

      res.json({
        currentBroadcastRole: mapAccountRoleToBroadcastRole(req.dbUser.role, req.dbUser.email),
        session,
        scenes: scenes.map(parseSceneRow),
        segmentTemplates: segments.map(parseSegmentRow),
        countdownShows: countdowns.map((c) => ({ ...c, entries: entriesByShow.get(c.id) || [] })),
        mediaAssets: media,
        guests,
        rundowns: rundowns.map((r) => ({ ...r, segments: segsByRundown.get(r.id) || [] })),
        recordings,
        schedules,
        incidents,
        roles: roles.map((r) => ({
          ...r,
          capabilities: JSON.parse(r.capabilitiesJson || '[]'),
        })),
        infrastructure,
        chatMessages: chatRows.reverse(),
        polls: pollRows.map(parsePollRow),
        songRequests: requestRows,
        analytics: {
          measuredOnline: wsCounts,
          totalMeasuredSessions: viewerRows.length,
          uniqueAudience: totalUniqueClients,
          peakAudience: session?.peakAudience || wsCounts.total,
          avgDurationSec,
          totalBufferingEvents,
          totalCommercialImpressions,
          deviceBreakdown,
          regionBreakdown,
        },
      });
    } catch (err) {
      console.error('Studio bootstrap error:', err);
      res.status(500).json({ error: 'Unable to load Broadcast Studio data.' });
    }
  });

  // Session Control (GO LIVE, END, MODE, SCENE, BREAK, COUNTDOWN ADVANCE, FAILOVER)
  app.post('/api/studio/session/control', requireAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeededOnRequest();
      const schema = z.object({
        action: z.enum([
          'preview',
          'go_live',
          'end_broadcast',
          'switch_mode',
          'switch_scene',
          'set_preview_scene',
          'set_segment_template',
          'toggle_camera',
          'toggle_mic',
          'toggle_avatar',
          'toggle_recording',
          'take_break',
          'return_live',
          'advance_countdown',
          'select_countdown',
          'select_rundown_segment',
          'play_commercial',
          'emergency_standby',
          'log_failover',
          'update_meta',
        ]),
        stationId: z.number().int().positive().optional(),
        title: z.string().min(2).max(160).optional(),
        mode: z.enum(['audio_only', 'live_video', 'tv_show', 'faceless', 'automated']).optional(),
        sceneId: z.number().int().positive().optional(),
        segmentTemplateId: z.number().int().positive().nullable().optional(),
        countdownId: z.number().int().positive().nullable().optional(),
        countdownPosition: z.number().int().positive().nullable().optional(),
        rundownId: z.number().int().positive().nullable().optional(),
        rundownSegmentId: z.number().int().positive().nullable().optional(),
        cameraEnabled: z.boolean().optional(),
        micEnabled: z.boolean().optional(),
        aiAvatarEnabled: z.boolean().optional(),
        isRecording: z.boolean().optional(),
        videoQuality: z.enum(['1080p', '720p', '480p', 'audio']).optional(),
        incidentType: z.string().max(60).optional(),
        incidentSummary: z.string().max(300).optional(),
        autoActionTaken: z.string().max(300).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid studio control payload.' });

      const { action } = parsed.data;
      const capMap: Record<string, StudioCapability> = {
        preview: 'go_live',
        go_live: 'go_live',
        end_broadcast: 'end_broadcast',
        switch_mode: 'switch_mode',
        switch_scene: 'switch_scenes',
        set_preview_scene: 'switch_scenes',
        set_segment_template: 'switch_scenes',
        toggle_camera: 'control_video',
        toggle_mic: 'control_audio',
        toggle_avatar: 'switch_mode',
        toggle_recording: 'record_broadcast',
        take_break: 'go_live',
        return_live: 'go_live',
        advance_countdown: 'manage_countdowns',
        select_countdown: 'manage_countdowns',
        select_rundown_segment: 'go_live',
        play_commercial: 'control_audio',
        emergency_standby: 'emergency_override',
        log_failover: 'control_video',
        update_meta: 'go_live',
      };

      if (!(await requireCapability(req, res, capMap[action]))) return;

      let session = await getActiveSessionOrDefault();
      if (!session) {
        const [created] = await db
          .insert(broadcastSessions)
          .values({
            stationId: parsed.data.stationId || 1,
            title: parsed.data.title || 'Polo Energy Live Studio Broadcast',
            hostUid: req.dbUser!.uid,
            hostName: req.dbUser!.displayName,
            mode: 'audio_only',
            status: 'idle',
          })
          .returning();
        session = created;
      }

      const patch: Record<string, unknown> = {};
      const wsCounts = broadcastWsHub.getAudienceCounts(parsed.data.stationId || session.stationId || 1);
      patch.currentListeners = wsCounts.listeners;
      patch.currentViewers = wsCounts.viewers;
      patch.peakAudience = Math.max(session.peakAudience, wsCounts.total);

      if (parsed.data.stationId) patch.stationId = parsed.data.stationId;
      if (parsed.data.title) patch.title = sanitizeText(parsed.data.title);
      if (parsed.data.videoQuality) patch.videoQuality = parsed.data.videoQuality;

      if (action === 'preview') {
        patch.status = 'preview';
        patch.hostUid = req.dbUser!.uid;
        patch.hostName = req.dbUser!.displayName;
      } else if (action === 'go_live') {
        patch.status = 'live';
        patch.startedAt = session.startedAt || new Date();
        patch.endedAt = null;
        patch.hostUid = req.dbUser!.uid;
        patch.hostName = req.dbUser!.displayName;
        if (parsed.data.mode) patch.mode = parsed.data.mode;
      } else if (action === 'end_broadcast') {
        patch.status = 'ended';
        patch.endedAt = new Date();
        patch.cameraEnabled = false;
        patch.micEnabled = false;
        patch.isRecording = false;
      } else if (action === 'switch_mode' && parsed.data.mode) {
        patch.mode = parsed.data.mode;
        if (parsed.data.mode === 'audio_only' || parsed.data.mode === 'faceless' || parsed.data.mode === 'automated') {
          patch.cameraEnabled = false;
        }
      } else if (action === 'switch_scene' && parsed.data.sceneId) {
        patch.activeSceneId = parsed.data.sceneId;
      } else if (action === 'set_preview_scene' && parsed.data.sceneId) {
        patch.previewSceneId = parsed.data.sceneId;
      } else if (action === 'set_segment_template') {
        patch.activeSegmentTemplateId = parsed.data.segmentTemplateId ?? null;
      } else if (action === 'toggle_camera') {
        patch.cameraEnabled = parsed.data.cameraEnabled ?? !session.cameraEnabled;
      } else if (action === 'toggle_mic') {
        patch.micEnabled = parsed.data.micEnabled ?? !session.micEnabled;
      } else if (action === 'toggle_avatar') {
        patch.aiAvatarEnabled = parsed.data.aiAvatarEnabled ?? !session.aiAvatarEnabled;
      } else if (action === 'toggle_recording') {
        patch.isRecording = parsed.data.isRecording ?? !session.isRecording;
      } else if (action === 'take_break') {
        patch.status = 'break';
        const brb = await db
          .select({ id: broadcastScenes.id })
          .from(broadcastScenes)
          .where(eq(broadcastScenes.slug, 'be-right-back'))
          .limit(1);
        if (brb[0]) patch.activeSceneId = brb[0].id;
      } else if (action === 'return_live') {
        patch.status = 'live';
      } else if (action === 'play_commercial') {
        patch.status = 'break';
        const comm = await db
          .select({ id: broadcastScenes.id })
          .from(broadcastScenes)
          .where(eq(broadcastScenes.slug, 'commercial-break'))
          .limit(1);
        if (comm[0]) patch.activeSceneId = comm[0].id;
      } else if (action === 'select_countdown') {
        patch.activeCountdownId = parsed.data.countdownId ?? session.activeCountdownId;
        patch.activeCountdownPosition = parsed.data.countdownPosition ?? 10;
      } else if (action === 'advance_countdown') {
        const showId = parsed.data.countdownId || session.activeCountdownId;
        if (showId) {
          patch.activeCountdownId = showId;
          const entries = await db
            .select()
            .from(countdownEntries)
            .where(eq(countdownEntries.showId, showId))
            .orderBy(desc(countdownEntries.position));
          if (entries.length > 0) {
            const currentPos = session.activeCountdownPosition ?? entries[0].position;
            const targetPos =
              parsed.data.countdownPosition ??
              (entries.find((e) => e.position < currentPos)?.position ?? entries[0].position);
            patch.activeCountdownPosition = targetPos;
          }
          const cdScene = await db
            .select({ id: broadcastScenes.id })
            .from(broadcastScenes)
            .where(eq(broadcastScenes.slug, 'countdown-presentation'))
            .limit(1);
          if (cdScene[0]) patch.activeSceneId = cdScene[0].id;
        }
      } else if (action === 'select_rundown_segment') {
        if (parsed.data.rundownId) patch.activeRundownId = parsed.data.rundownId;
        if (parsed.data.rundownSegmentId) {
          patch.activeRundownSegmentId = parsed.data.rundownSegmentId;
          const [seg] = await db
            .select()
            .from(rundownSegments)
            .where(eq(rundownSegments.id, parsed.data.rundownSegmentId))
            .limit(1);
          if (seg) {
            if (seg.sceneId) patch.activeSceneId = seg.sceneId;
            if (seg.segmentTemplateId) patch.activeSegmentTemplateId = seg.segmentTemplateId;
            if (seg.countdownShowId) patch.activeCountdownId = seg.countdownShowId;
          }
        }
      } else if (action === 'emergency_standby') {
        patch.status = 'standby';
        patch.mode = 'automated';
        patch.cameraEnabled = false;
        patch.micEnabled = false;
        const em = await db
          .select({ id: broadcastScenes.id })
          .from(broadcastScenes)
          .where(eq(broadcastScenes.slug, 'emergency-standby'))
          .limit(1);
        if (em[0]) patch.activeSceneId = em[0].id;
        await db.insert(broadcastIncidents).values({
          sessionId: session.id,
          incidentType: 'failover_activated',
          severity: 'critical',
          summary: parsed.data.incidentSummary || 'Emergency Broadcast Standby triggered by control room operator.',
          autoActionTaken: 'Switched live feed to Emergency Standby slate and continuous automated backup audio.',
        });
      } else if (action === 'log_failover') {
        const incType = parsed.data.incidentType || 'camera_drop';
        if (incType === 'camera_drop' || incType === 'video_fail') {
          patch.cameraEnabled = false;
        }
        if (incType === 'mic_fail') {
          patch.micEnabled = false;
        }
        const [inc] = await db
          .insert(broadcastIncidents)
          .values({
            sessionId: session.id,
            incidentType: incType,
            severity: 'warning',
            summary: parsed.data.incidentSummary || `Signal interruption detected: ${incType}`,
            autoActionTaken:
              parsed.data.autoActionTaken || 'Auto-switched visual feed to station artwork/visualizer while preserving live audio stream.',
          })
          .returning();
        broadcastWsHub.broadcastToStation(session.stationId || 1, {
          type: 'failover:alert',
          incident: inc,
        });
      }

      const [updated] = await db
        .update(broadcastSessions)
        .set(patch)
        .where(eq(broadcastSessions.id, session.id))
        .returning();

      const stationId = updated.stationId || 1;
      const [activeSceneRow] = updated.activeSceneId
        ? await db.select().from(broadcastScenes).where(eq(broadcastScenes.id, updated.activeSceneId)).limit(1)
        : [];
      const [activeSegRow] = updated.activeSegmentTemplateId
        ? await db.select().from(segmentTemplates).where(eq(segmentTemplates.id, updated.activeSegmentTemplateId)).limit(1)
        : [];

      broadcastWsHub.broadcastToStation(stationId, {
        type: 'session:state',
        session: updated,
        activeScene: activeSceneRow ? parseSceneRow(activeSceneRow) : null,
        activeSegmentTemplate: activeSegRow ? parseSegmentRow(activeSegRow) : null,
      });

      await logAdminAction(
        { uid: req.dbUser!.uid, email: req.dbUser!.email },
        `STUDIO_${action.toUpperCase()}`,
        'broadcast_session',
        updated.id,
        `Mode: ${updated.mode}, Status: ${updated.status}`,
      );

      res.json({ session: updated });
    } catch (err) {
      console.error('Studio session control error:', err);
      res.status(500).json({ error: 'Broadcast session control failed.' });
    }
  });

  // =========================================================================
  // 4. SCENES & SEGMENT TEMPLATE DESIGNER CRUD
  // =========================================================================
  app.post('/api/studio/scenes', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'edit_scenes'))) return;
      const schema = z.object({
        name: z.string().min(2).max(80),
        category: z.string().max(40).default('studio'),
        sceneType: z.string().max(40).default('tv_studio'),
        description: z.string().max(300).optional(),
        backgroundColor: z.string().max(30).default('#090D16'),
        transitionType: z.enum(['cut', 'fade', 'dissolve', 'slide', 'zoom', 'branded']).default('fade'),
        transitionDurationMs: z.number().int().min(50).max(3000).default(450),
        layers: z.array(z.record(z.string(), z.unknown())),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid scene payload.' });
      const slug =
        parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) +
        '-' +
        crypto.randomBytes(2).toString('hex');
      const [created] = await db
        .insert(broadcastScenes)
        .values({
          name: sanitizeText(parsed.data.name),
          slug,
          category: parsed.data.category,
          sceneType: parsed.data.sceneType,
          description: parsed.data.description || null,
          backgroundColor: parsed.data.backgroundColor,
          transitionType: parsed.data.transitionType,
          transitionDurationMs: parsed.data.transitionDurationMs,
          isPreset: false,
          layersJson: JSON.stringify(parsed.data.layers),
          createdByUid: req.dbUser!.uid,
        })
        .returning();
      res.status(201).json({ scene: parseSceneRow(created) });
    } catch (err) {
      console.error('Create scene error:', err);
      res.status(500).json({ error: 'Failed to create scene.' });
    }
  });

  app.patch('/api/studio/scenes/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'edit_scenes'))) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid scene ID.' });
      const schema = z.object({
        name: z.string().min(2).max(80).optional(),
        backgroundColor: z.string().max(30).optional(),
        transitionType: z.enum(['cut', 'fade', 'dissolve', 'slide', 'zoom', 'branded']).optional(),
        transitionDurationMs: z.number().int().min(50).max(3000).optional(),
        layers: z.array(z.record(z.string(), z.unknown())).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid scene update.' });
      const patch: Record<string, unknown> = {};
      if (parsed.data.name) patch.name = sanitizeText(parsed.data.name);
      if (parsed.data.backgroundColor) patch.backgroundColor = parsed.data.backgroundColor;
      if (parsed.data.transitionType) patch.transitionType = parsed.data.transitionType;
      if (parsed.data.transitionDurationMs) patch.transitionDurationMs = parsed.data.transitionDurationMs;
      if (parsed.data.layers) patch.layersJson = JSON.stringify(parsed.data.layers);

      const [updated] = await db
        .update(broadcastScenes)
        .set(patch)
        .where(eq(broadcastScenes.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Scene not found.' });
      const session = await getActiveSessionOrDefault();
      if (session?.activeSceneId === updated.id) {
        broadcastWsHub.broadcastToStation(session.stationId || 1, {
          type: 'scene:switch',
          scene: parseSceneRow(updated),
        });
      }
      res.json({ scene: parseSceneRow(updated) });
    } catch (err) {
      console.error('Update scene error:', err);
      res.status(500).json({ error: 'Failed to update scene.' });
    }
  });

  app.post('/api/studio/segments', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'edit_segments'))) return;
      const schema = z.object({
        name: z.string().min(2).max(100),
        templateType: z.string().max(60).default('talk_show'),
        description: z.string().max(300).optional(),
        backgroundColor: z.string().max(30).default('#0B1120'),
        introAnimation: z.string().max(40).default('slide_up'),
        outroAnimation: z.string().max(40).default('fade_out'),
        elements: z.array(z.record(z.string(), z.unknown())),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid segment template payload.' });
      const [created] = await db
        .insert(segmentTemplates)
        .values({
          name: sanitizeText(parsed.data.name),
          templateType: parsed.data.templateType,
          description: parsed.data.description || null,
          backgroundColor: parsed.data.backgroundColor,
          introAnimation: parsed.data.introAnimation,
          outroAnimation: parsed.data.outroAnimation,
          isPreset: false,
          elementsJson: JSON.stringify(parsed.data.elements),
          createdByUid: req.dbUser!.uid,
        })
        .returning();
      res.status(201).json({ template: parseSegmentRow(created) });
    } catch (err) {
      console.error('Create segment template error:', err);
      res.status(500).json({ error: 'Failed to save segment template.' });
    }
  });

  app.patch('/api/studio/segments/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'edit_segments'))) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid template ID.' });
      const schema = z.object({
        name: z.string().min(2).max(100).optional(),
        backgroundColor: z.string().max(30).optional(),
        introAnimation: z.string().max(40).optional(),
        outroAnimation: z.string().max(40).optional(),
        elements: z.array(z.record(z.string(), z.unknown())).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid template update.' });
      const patch: Record<string, unknown> = {};
      if (parsed.data.name) patch.name = sanitizeText(parsed.data.name);
      if (parsed.data.backgroundColor) patch.backgroundColor = parsed.data.backgroundColor;
      if (parsed.data.introAnimation) patch.introAnimation = parsed.data.introAnimation;
      if (parsed.data.outroAnimation) patch.outroAnimation = parsed.data.outroAnimation;
      if (parsed.data.elements) patch.elementsJson = JSON.stringify(parsed.data.elements);
      const [updated] = await db
        .update(segmentTemplates)
        .set(patch)
        .where(eq(segmentTemplates.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Template not found.' });
      res.json({ template: parseSegmentRow(updated) });
    } catch (err) {
      console.error('Update segment template error:', err);
      res.status(500).json({ error: 'Failed to update segment template.' });
    }
  });

  // =========================================================================
  // 5. MUSIC COUNTDOWN SHOW BUILDER & RANKING ENGINE
  // =========================================================================
  app.post('/api/studio/countdowns', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_countdowns'))) return;
      const schema = z.object({
        title: z.string().min(2).max(120),
        showType: z.string().min(2).max(80),
        stationId: z.number().int().positive().nullable().optional(),
        hostName: z.string().min(2).max(80).default('Polo Energy Host'),
        rankingMode: z.enum(['manual', 'votes', 'streams', 'weighted_hybrid']).default('weighted_hybrid'),
        voteWeightPercent: z.number().int().min(0).max(100).default(50),
        streamWeightPercent: z.number().int().min(0).max(100).default(50),
        closingCreditsText: z.string().max(400).optional(),
        autoPopulateFromTopTracks: z.boolean().optional(),
        trackLimit: z.number().int().min(3).max(40).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid countdown show fields.' });

      const [show] = await db
        .insert(countdownShows)
        .values({
          title: sanitizeText(parsed.data.title),
          showType: parsed.data.showType,
          stationId: parsed.data.stationId ?? 1,
          hostName: sanitizeText(parsed.data.hostName),
          rankingMode: parsed.data.rankingMode,
          voteWeightPercent: parsed.data.voteWeightPercent,
          streamWeightPercent: parsed.data.streamWeightPercent,
          closingCreditsText: parsed.data.closingCreditsText || 'Produced by Polo Energy Publishing Group.',
          createdByUid: req.dbUser!.uid,
        })
        .returning();

      let createdEntries: (typeof countdownEntries.$inferSelect)[] = [];
      if (parsed.data.autoPopulateFromTopTracks) {
        const limitCount = parsed.data.trackLimit || 10;
        const topTracks = await db
          .select()
          .from(tracks)
          .where(eq(tracks.submissionStatus, 'broadcasting'))
          .orderBy(desc(tracks.playsCount))
          .limit(limitCount);
        const artistRows = await db.select().from(artists);
        const artistMap = new Map(artistRows.map((a) => [a.id, a]));
        if (topTracks.length > 0) {
          createdEntries = await db
            .insert(countdownEntries)
            .values(
              topTracks.map((t, idx) => {
                const art = t.artistId ? artistMap.get(t.artistId) : undefined;
                const pos = topTracks.length - idx;
                return {
                  showId: show.id,
                  position: pos,
                  prevPosition: idx === 0 ? null : Math.min(topTracks.length, pos + 1),
                  weeksOnChart: 1,
                  isNewEntry: idx === 0,
                  trackId: t.id,
                  artistId: t.artistId ?? null,
                  artistName: t.artistName,
                  trackTitle: t.title,
                  artworkUrl: t.artworkUrl || art?.avatarUrl || null,
                  photoUrl: art?.avatarUrl || t.artworkUrl || null,
                  audioPreviewUrl: t.audioUrl || null,
                  bio: art?.bio || t.description || '',
                  commentaryScript: `Now at #${pos}: "${t.title}" by ${t.artistName}.`,
                  votesCount: 0,
                  streamsScore: t.playsCount,
                };
              }),
            )
            .returning();
        }
      }

      res.status(201).json({ show: { ...show, entries: createdEntries } });
    } catch (err) {
      console.error('Create countdown error:', err);
      res.status(500).json({ error: 'Failed to create countdown show.' });
    }
  });

  app.post('/api/studio/countdowns/:id/entries', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_countdowns'))) return;
      const showId = Number(req.params.id);
      if (!Number.isInteger(showId)) return res.status(400).json({ error: 'Invalid show ID.' });
      const schema = z.object({
        position: z.number().int().min(1).max(100),
        prevPosition: z.number().int().min(1).max(100).nullable().optional(),
        weeksOnChart: z.number().int().min(1).max(520).default(1),
        isNewEntry: z.boolean().default(false),
        trackId: z.number().int().positive().nullable().optional(),
        artistName: z.string().min(1).max(100),
        trackTitle: z.string().min(1).max(140),
        artworkUrl: z.string().max(1000).nullable().optional(),
        videoUrl: z.string().max(1000).nullable().optional(),
        audioPreviewUrl: z.string().max(1000).nullable().optional(),
        bio: z.string().max(1000).nullable().optional(),
        commentaryScript: z.string().max(1000).nullable().optional(),
        commercialBreakAfter: z.boolean().default(false),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid countdown entry fields.' });

      const [entry] = await db
        .insert(countdownEntries)
        .values({
          showId,
          position: parsed.data.position,
          prevPosition: parsed.data.prevPosition ?? null,
          weeksOnChart: parsed.data.weeksOnChart,
          isNewEntry: parsed.data.isNewEntry,
          trackId: parsed.data.trackId ?? null,
          artistName: sanitizeText(parsed.data.artistName),
          trackTitle: sanitizeText(parsed.data.trackTitle),
          artworkUrl: isSafeUrl(parsed.data.artworkUrl) ? parsed.data.artworkUrl ?? null : null,
          videoUrl: isSafeUrl(parsed.data.videoUrl) ? parsed.data.videoUrl ?? null : null,
          audioPreviewUrl: isSafeUrl(parsed.data.audioPreviewUrl) ? parsed.data.audioPreviewUrl ?? null : null,
          bio: parsed.data.bio ?? null,
          commentaryScript: parsed.data.commentaryScript ?? null,
          commercialBreakAfter: parsed.data.commercialBreakAfter,
        })
        .returning();

      res.status(201).json({ entry });
    } catch (err) {
      console.error('Add countdown entry error:', err);
      res.status(500).json({ error: 'Failed to add countdown entry.' });
    }
  });

  app.post('/api/studio/countdowns/:id/recalculate', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_countdowns'))) return;
      const showId = Number(req.params.id);
      if (!Number.isInteger(showId)) return res.status(400).json({ error: 'Invalid show ID.' });
      const [show] = await db.select().from(countdownShows).where(eq(countdownShows.id, showId)).limit(1);
      if (!show) return res.status(404).json({ error: 'Countdown show not found.' });

      const entries = await db.select().from(countdownEntries).where(eq(countdownEntries.showId, showId));
      const maxVotes = Math.max(1, ...entries.map((e) => e.votesCount));
      const maxStreams = Math.max(1, ...entries.map((e) => e.streamsScore));

      const scored = entries.map((e) => {
        const voteNorm = e.votesCount / maxVotes;
        const streamNorm = e.streamsScore / maxStreams;
        const weightSum = Math.max(1, show.voteWeightPercent + show.streamWeightPercent);
        const composite =
          show.rankingMode === 'votes'
            ? voteNorm
            : show.rankingMode === 'streams'
              ? streamNorm
              : (voteNorm * show.voteWeightPercent + streamNorm * show.streamWeightPercent) / weightSum;
        return { entry: e, composite };
      });
      scored.sort((a, b) => b.composite - a.composite);

      const updatedList = [];
      for (let i = 0; i < scored.length; i++) {
        const item = scored[i];
        const nextPos = i + 1;
        const [upd] = await db
          .update(countdownEntries)
          .set({
            prevPosition: item.entry.position,
            position: nextPos,
          })
          .where(eq(countdownEntries.id, item.entry.id))
          .returning();
        updatedList.push(upd);
      }

      res.json({ entries: updatedList });
    } catch (err) {
      console.error('Recalculate countdown error:', err);
      res.status(500).json({ error: 'Failed to recalculate rankings.' });
    }
  });

  // =========================================================================
  // 6. MEDIA LIBRARY & LICENSING GATE
  // =========================================================================
  app.post('/api/studio/media', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_media'))) return;
      const schema = z.object({
        title: z.string().min(2).max(140),
        category: z.string().min(2).max(40),
        tags: z.string().max(240).default(''),
        folderName: z.string().max(80).default('General'),
        fileUrl: z.string().max(24_000_000).nullable().optional(),
        mimeType: z.string().max(80).nullable().optional(),
        durationSec: z.number().int().min(1).max(36_000).default(30),
        licenseHolder: z.string().max(140).nullable().optional(),
        licenseNotes: z.string().max(400).nullable().optional(),
        rightsApproved: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid media asset details.' });

      let finalUrl = parsed.data.fileUrl || null;
      if (finalUrl && finalUrl.startsWith('data:image/')) {
        finalUrl = saveBase64MediaToUploads(finalUrl, 'image');
      } else if (finalUrl && finalUrl.startsWith('data:audio/')) {
        finalUrl = saveBase64MediaToUploads(finalUrl, 'audio');
      } else if (!isSafeUrl(finalUrl)) {
        return res.status(400).json({ error: 'Invalid media URL format.' });
      }

      // Only users with approve_media_rights can immediately mark rightsApproved=true
      const canApprove = await roleHasCapability(
        req.dbUser!.role,
        'approve_media_rights',
        req.dbUser!.email,
        await getCustomRoleMatrix(),
      );
      const rightsApproved = canApprove ? Boolean(parsed.data.rightsApproved) : false;

      const [asset] = await db
        .insert(studioMediaAssets)
        .values({
          title: sanitizeText(parsed.data.title),
          category: parsed.data.category,
          tags: sanitizeText(parsed.data.tags),
          folderName: sanitizeText(parsed.data.folderName),
          fileUrl: finalUrl,
          mimeType: parsed.data.mimeType || null,
          durationSec: parsed.data.durationSec,
          rightsApproved,
          licenseHolder: parsed.data.licenseHolder || null,
          licenseNotes: parsed.data.licenseNotes || null,
          uploadedByUid: req.dbUser!.uid,
        })
        .returning();

      res.status(201).json({ asset });
    } catch (err) {
      console.error('Create media asset error:', err);
      res.status(500).json({ error: 'Failed to save media asset.' });
    }
  });

  app.patch('/api/studio/media/:id/approve', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid media ID.' });
      const schema = z.object({
        rightsApproved: z.boolean().optional(),
        isFavorite: z.boolean().optional(),
        incrementUsage: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid media update.' });

      if (typeof parsed.data.rightsApproved === 'boolean') {
        if (!(await requireCapability(req, res, 'approve_media_rights'))) return;
      } else if (!(await requireCapability(req, res, 'manage_media'))) {
        return;
      }

      const patch: Record<string, unknown> = {};
      if (typeof parsed.data.rightsApproved === 'boolean') patch.rightsApproved = parsed.data.rightsApproved;
      if (typeof parsed.data.isFavorite === 'boolean') patch.isFavorite = parsed.data.isFavorite;
      if (parsed.data.incrementUsage) patch.usageCount = sql`${studioMediaAssets.usageCount} + 1`;

      const [updated] = await db
        .update(studioMediaAssets)
        .set(patch)
        .where(eq(studioMediaAssets.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Media asset not found.' });
      res.json({ asset: updated });
    } catch (err) {
      console.error('Update media asset error:', err);
      res.status(500).json({ error: 'Failed to update media asset.' });
    }
  });

  // =========================================================================
  // 7. REMOTE GUESTS & VIRTUAL GREEN ROOM MANAGEMENT
  // =========================================================================
  app.post('/api/studio/guests', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_guests'))) return;
      const schema = z.object({
        guestName: z.string().min(2).max(80),
        guestEmail: z.string().email().optional().or(z.literal('')),
        roleLabel: z.enum(['guest', 'co_host']).default('guest'),
        notes: z.string().max(400).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Enter a valid guest name.' });

      const session = await getActiveSessionOrDefault();
      const inviteToken = `guest-${crypto.randomBytes(8).toString('hex')}`;
      const [guest] = await db
        .insert(guestInvites)
        .values({
          sessionId: session?.id || null,
          inviteToken,
          guestName: sanitizeText(parsed.data.guestName),
          guestEmail: parsed.data.guestEmail || null,
          roleLabel: parsed.data.roleLabel,
          status: 'invited',
          notes: parsed.data.notes || null,
        })
        .returning();

      res.status(201).json({ guest });
    } catch (err) {
      console.error('Create guest invite error:', err);
      res.status(500).json({ error: 'Failed to generate guest invitation.' });
    }
  });

  app.patch('/api/studio/guests/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_guests'))) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid guest ID.' });
      const schema = z.object({
        status: z.enum(['invited', 'waiting_room', 'approved', 'on_air', 'removed', 'left']).optional(),
        micMuted: z.boolean().optional(),
        cameraEnabled: z.boolean().optional(),
        gainLevel: z.number().int().min(0).max(100).optional(),
        notes: z.string().max(400).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid guest control payload.' });

      const [existing] = await db.select().from(guestInvites).where(eq(guestInvites.id, id)).limit(1);
      if (!existing) return res.status(404).json({ error: 'Guest invite not found.' });

      // Enforce explicit consent gate before promoting guest to on_air
      if (parsed.data.status === 'on_air' && !existing.consentSigned) {
        return res.status(400).json({
          error: 'Guest must accept broadcast & recording consent in the Green Room before going on air.',
        });
      }

      const [updated] = await db
        .update(guestInvites)
        .set(parsed.data)
        .where(eq(guestInvites.id, id))
        .returning();

      const session = await getActiveSessionOrDefault();
      broadcastWsHub.broadcastToStation(session?.stationId || 1, {
        type: 'guest:updated',
        guest: updated,
      });

      res.json({ guest: updated });
    } catch (err) {
      console.error('Update guest invite error:', err);
      res.status(500).json({ error: 'Failed to update guest status.' });
    }
  });

  // =========================================================================
  // 8. SCHEDULES (WITH CONFLICT CHECK + BACKUP FAILOVER) & RUNDOWNS
  // =========================================================================
  app.post('/api/studio/schedules', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_schedule'))) return;
      const schema = z.object({
        stationId: z.number().int().positive(),
        title: z.string().min(2).max(140),
        hostName: z.string().min(2).max(100),
        blockType: z.string().min(2).max(60),
        mode: z.enum(['audio_only', 'live_video', 'tv_show', 'faceless', 'automated']),
        scheduledStart: z.string().min(4).max(40),
        scheduledEnd: z.string().min(4).max(40),
        recurrenceRule: z.enum(['once', 'daily', 'weekdays', 'weekly']).default('once'),
        timezone: z.string().max(60).default('UTC'),
        backupProgramTitle: z.string().max(140).optional(),
        failoverEnabled: z.boolean().default(true),
        policySummary: z.string().max(400).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Complete all schedule fields.' });

      const startMs = Date.parse(parsed.data.scheduledStart);
      const endMs = Date.parse(parsed.data.scheduledEnd);
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
        return res.status(400).json({ error: 'Scheduled end time must be after start time.' });
      }

      // Conflict detection on the same station
      const existing = await db
        .select()
        .from(broadcastSchedules)
        .where(eq(broadcastSchedules.stationId, parsed.data.stationId));

      const conflict = existing.find((s) => {
        if (s.status === 'cancelled') return false;
        const sStart = Date.parse(s.scheduledStart);
        const sEnd = Date.parse(s.scheduledEnd);
        return startMs < sEnd && endMs > sStart;
      });
      if (conflict) {
        return res.status(409).json({
          error: `Schedule conflict with "${conflict.title}" (${conflict.scheduledStart} – ${conflict.scheduledEnd}).`,
        });
      }

      const [schedule] = await db
        .insert(broadcastSchedules)
        .values({
          stationId: parsed.data.stationId,
          title: sanitizeText(parsed.data.title),
          hostName: sanitizeText(parsed.data.hostName),
          blockType: parsed.data.blockType,
          mode: parsed.data.mode,
          scheduledStart: parsed.data.scheduledStart,
          scheduledEnd: parsed.data.scheduledEnd,
          recurrenceRule: parsed.data.recurrenceRule,
          timezone: parsed.data.timezone,
          backupProgramTitle: parsed.data.backupProgramTitle || 'Polo Energy 24/7 Automated Backup',
          failoverEnabled: parsed.data.failoverEnabled,
          policySummary: parsed.data.policySummary || 'Automated schedule block with failover protection.',
          createdByUid: req.dbUser!.uid,
        })
        .returning();

      res.status(201).json({ schedule });
    } catch (err) {
      console.error('Create schedule error:', err);
      res.status(500).json({ error: 'Failed to create program schedule.' });
    }
  });

  app.post('/api/studio/rundowns', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_schedule'))) return;
      const schema = z.object({
        title: z.string().min(2).max(140),
        hostName: z.string().min(2).max(100),
        stationId: z.number().int().positive().nullable().optional(),
        segments: z.array(
          z.object({
            title: z.string().min(2).max(120),
            segmentType: z.string().max(40).default('talk'),
            durationSec: z.number().int().min(10).max(14400).default(180),
            teleprompterScript: z.string().max(8000).optional(),
            pronunciationNotes: z.string().max(500).optional(),
            interviewQuestions: z.array(z.string().max(300)).optional(),
            transitionType: z.enum(['cut', 'fade', 'dissolve', 'slide', 'zoom', 'branded']).default('fade'),
            sceneId: z.number().int().positive().nullable().optional(),
            autoAdvance: z.boolean().default(false),
          }),
        ),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid rundown payload.' });

      const [rd] = await db
        .insert(showRundowns)
        .values({
          stationId: parsed.data.stationId ?? 1,
          title: sanitizeText(parsed.data.title),
          hostName: sanitizeText(parsed.data.hostName),
          status: 'active',
          createdByUid: req.dbUser!.uid,
        })
        .returning();

      const segRows = parsed.data.segments.length
        ? await db
            .insert(rundownSegments)
            .values(
              parsed.data.segments.map((s, idx) => ({
                rundownId: rd.id,
                title: sanitizeText(s.title),
                segmentType: s.segmentType,
                durationSec: s.durationSec,
                teleprompterScript: s.teleprompterScript || null,
                pronunciationNotes: s.pronunciationNotes || null,
                interviewQuestionsJson: JSON.stringify(s.interviewQuestions || []),
                transitionType: s.transitionType,
                sceneId: s.sceneId ?? null,
                sortOrder: idx + 1,
                autoAdvance: s.autoAdvance,
                status: idx === 0 ? 'active' : 'pending',
              })),
            )
            .returning()
        : [];

      res.status(201).json({ rundown: { ...rd, segments: segRows } });
    } catch (err) {
      console.error('Create rundown error:', err);
      res.status(500).json({ error: 'Failed to create show rundown.' });
    }
  });

  // =========================================================================
  // 9. RECORDING, CLIPPING & VOD APPROVAL
  // =========================================================================
  app.post('/api/studio/recordings', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'record_broadcast'))) return;
      const schema = z.object({
        title: z.string().min(2).max(160),
        recordingType: z.enum(['full_show', 'audio_only', 'video', 'segment', 'clip']).default('full_show'),
        stationId: z.number().int().positive().nullable().optional(),
        durationSec: z.number().int().min(1).max(43200).default(60),
        mediaUrl: z.string().max(1000).nullable().optional(),
        thumbnailUrl: z.string().max(14_000_000).nullable().optional(),
        chapters: z.array(z.object({ label: z.string().max(120), timeSec: z.number().int().min(0) })).optional(),
        captionsText: z.string().max(15_000).nullable().optional(),
        rightsCleared: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid recording details.' });

      let thumb = parsed.data.thumbnailUrl || null;
      if (thumb && thumb.startsWith('data:image/')) {
        thumb = saveBase64MediaToUploads(thumb, 'image');
      } else if (!isSafeUrl(thumb)) {
        thumb = null;
      }

      const session = await getActiveSessionOrDefault();
      const [rec] = await db
        .insert(broadcastRecordings)
        .values({
          sessionId: session?.id || null,
          stationId: parsed.data.stationId ?? session?.stationId ?? 1,
          title: sanitizeText(parsed.data.title),
          recordingType: parsed.data.recordingType,
          mediaUrl: isSafeUrl(parsed.data.mediaUrl) ? parsed.data.mediaUrl ?? null : null,
          thumbnailUrl: thumb,
          durationSec: parsed.data.durationSec,
          chaptersJson: JSON.stringify(parsed.data.chapters || []),
          captionsText: parsed.data.captionsText || null,
          rightsCleared: Boolean(parsed.data.rightsCleared),
          isPublishedVod: false, // Always requires explicit VOD publish approval
          createdByUid: req.dbUser!.uid,
        })
        .returning();

      res.status(201).json({ recording: rec });
    } catch (err) {
      console.error('Save recording error:', err);
      res.status(500).json({ error: 'Failed to save recording.' });
    }
  });

  app.patch('/api/studio/recordings/:id/publish', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'publish_vod'))) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid recording ID.' });
      const schema = z.object({
        rightsCleared: z.boolean().optional(),
        isPublishedVod: z.boolean().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid publish update.' });

      const [existing] = await db
        .select()
        .from(broadcastRecordings)
        .where(eq(broadcastRecordings.id, id))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Recording not found.' });

      const rights = parsed.data.rightsCleared ?? existing.rightsCleared;
      if (parsed.data.isPublishedVod === true && !rights) {
        return res.status(400).json({
          error: 'Rights & copyright clearance is required before publishing any recording to public VOD.',
        });
      }

      const [updated] = await db
        .update(broadcastRecordings)
        .set({
          rightsCleared: rights,
          isPublishedVod: parsed.data.isPublishedVod ?? existing.isPublishedVod,
          approvedByEmail: parsed.data.isPublishedVod ? req.dbUser!.email : existing.approvedByEmail,
        })
        .where(eq(broadcastRecordings.id, id))
        .returning();

      res.json({ recording: updated });
    } catch (err) {
      console.error('Publish VOD error:', err);
      res.status(500).json({ error: 'Failed to update VOD status.' });
    }
  });

  // =========================================================================
  // 10. CHAT MODERATION, POLLS, SONG REQUESTS & ANALYTICS EXPORT
  // =========================================================================
  app.post('/api/studio/polls', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_polls'))) return;
      const schema = z.object({
        stationId: z.number().int().positive().optional(),
        question: z.string().min(4).max(200),
        options: z.array(z.string().min(1).max(80)).min(2).max(5),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Provide a poll question and 2–5 choices.' });

      const session = await getActiveSessionOrDefault();
      const stationId = parsed.data.stationId || session?.stationId || 1;
      const formattedOpts = parsed.data.options.map((label, idx) => ({
        id: `opt_${idx + 1}`,
        label: sanitizeText(label),
        votes: 0,
      }));

      const [poll] = await db
        .insert(livePolls)
        .values({
          stationId,
          sessionId: session?.id || null,
          question: sanitizeText(parsed.data.question),
          optionsJson: JSON.stringify(formattedOpts),
          status: 'active',
          createdByUid: req.dbUser!.uid,
        })
        .returning();

      const parsedPoll = parsePollRow(poll);
      broadcastWsHub.broadcastToStation(stationId, { type: 'poll:update', poll: parsedPoll });
      res.status(201).json({ poll: parsedPoll });
    } catch (err) {
      console.error('Create live poll error:', err);
      res.status(500).json({ error: 'Failed to launch live poll.' });
    }
  });

  app.post('/api/studio/chat/moderate', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'moderate_chat'))) return;
      const schema = z.object({
        messageId: z.number().int().positive().optional(),
        action: z.enum(['delete', 'hide', 'pin', 'block_user']),
        targetUser: z.string().max(120).optional(),
        reason: z.string().max(240).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid moderation payload.' });

      const session = await getActiveSessionOrDefault();
      const stationId = session?.stationId || 1;

      if (parsed.data.messageId && parsed.data.action !== 'block_user') {
        const nextStatus =
          parsed.data.action === 'delete'
            ? 'deleted'
            : parsed.data.action === 'hide'
              ? 'hidden'
              : 'pinned';
        const [upd] = await db
          .update(liveChatMessages)
          .set({ moderatedStatus: nextStatus })
          .where(eq(liveChatMessages.id, parsed.data.messageId))
          .returning();
        if (upd) {
          broadcastWsHub.broadcastToStation(stationId, {
            type: 'chat:moderate',
            messageId: upd.id,
            moderatedStatus: upd.moderatedStatus,
          });
        }
      }

      if (parsed.data.action === 'block_user' && parsed.data.targetUser) {
        await db.insert(blockedChatUsers).values({
          stationId,
          targetNameOrUid: sanitizeText(parsed.data.targetUser),
          reason: parsed.data.reason || 'Moderated by broadcast team',
          blockedByEmail: req.dbUser!.email,
        });
      }

      res.json({ ok: true });
    } catch (err) {
      console.error('Moderate chat error:', err);
      res.status(500).json({ error: 'Chat moderation failed.' });
    }
  });

  app.patch('/api/studio/requests/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'moderate_chat'))) return;
      const id = Number(req.params.id);
      const schema = z.object({ status: z.enum(['pending', 'queued', 'played', 'declined']) });
      const parsed = schema.safeParse(req.body);
      if (!Number.isInteger(id) || !parsed.success) {
        return res.status(400).json({ error: 'Invalid song request update.' });
      }
      const [updated] = await db
        .update(songRequests)
        .set({ status: parsed.data.status })
        .where(eq(songRequests.id, id))
        .returning();
      res.json({ request: updated });
    } catch (err) {
      console.error('Song request update error:', err);
      res.status(500).json({ error: 'Failed to update song request.' });
    }
  });

  app.get('/api/studio/analytics/export', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'export_reports'))) return;
      const format = req.query.format === 'csv' ? 'csv' : 'json';
      const [viewerRows, sessionRows, stationRows, incidentRows] = await Promise.all([
        db.select().from(viewerSessions).orderBy(desc(viewerSessions.id)).limit(1000),
        db.select().from(broadcastSessions).orderBy(desc(broadcastSessions.id)).limit(50),
        db.select().from(stations).orderBy(desc(stations.listenersCount)).limit(20),
        db.select().from(broadcastIncidents).orderBy(desc(broadcastIncidents.id)).limit(100),
      ]);

      if (format === 'csv') {
        const lines = [
          'session_client_key,station_id,mode,device_category,region_label,duration_sec,buffering_events,commercial_impressions,started_at',
          ...viewerRows.map(
            (v) =>
              `"${v.clientKey}",${v.stationId ?? ''},"${v.mode}","${v.deviceCategory}","${v.regionLabel}",${v.durationSec},${v.bufferingEvents},${v.commercialImpressions},"${v.startedAt.toISOString()}"`,
          ),
        ];
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="polo-energy-broadcast-analytics.csv"');
        return res.send(lines.join('\n'));
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="polo-energy-broadcast-analytics.json"');
      return res.json({
        generatedAt: new Date().toISOString(),
        viewerSessions: viewerRows,
        broadcastSessions: sessionRows,
        topStationsSnapshot: stationRows.map((s) => ({
          id: s.id,
          name: s.name,
          listenersCount: s.listenersCount,
          totalPlays: s.totalPlays,
        })),
        incidents: incidentRows,
      });
    } catch (err) {
      console.error('Analytics export error:', err);
      res.status(500).json({ error: 'Failed to export analytics.' });
    }
  });

  // =========================================================================
  // 11. ROLES MATRIX & STUDIO INFRASTRUCTURE SETTINGS
  // =========================================================================
  app.patch('/api/studio/roles/:roleKey', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_roles'))) return;
      const roleKey = (req.params.roleKey || '').trim();
      const schema = z.object({ capabilities: z.array(z.string()) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid capabilities array.' });
      if (roleKey === 'station_owner') {
        return res.status(400).json({ error: 'Station Owner keeps full executive governance.' });
      }
      const [updated] = await db
        .update(broadcastRolePermissions)
        .set({
          capabilitiesJson: JSON.stringify(parsed.data.capabilities),
          updatedAt: new Date(),
        })
        .where(eq(broadcastRolePermissions.roleKey, roleKey))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Role not found.' });
      res.json({ role: { ...updated, capabilities: JSON.parse(updated.capabilitiesJson) } });
    } catch (err) {
      console.error('Update role permissions error:', err);
      res.status(500).json({ error: 'Failed to update role permissions.' });
    }
  });

  app.patch('/api/studio/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'manage_infrastructure'))) return;
      const schema = z.object({
        rtmpIngestUrl: z.string().max(300).optional(),
        srtIngestUrl: z.string().max(300).optional(),
        hlsOutputBaseUrl: z.string().max(300).optional(),
        ffmpegProfile: z.string().max(200).optional(),
        objectStorageProvider: z.enum(['local_uploads', 's3', 'cloudflare_r2', 'gcs']).optional(),
        objectStorageBucket: z.string().max(120).optional(),
        cloudflareStreamAccountId: z.string().max(120).optional(),
        ollamaBaseUrl: z.string().max(200).optional(),
        ollamaModel: z.string().max(80).optional(),
        autoFailoverDelaySec: z.number().int().min(3).max(120).optional(),
        defaultBackupProgramTitle: z.string().max(160).optional(),
        requireMfaForAdmins: z.boolean().optional(),
        defaultStudioTheme: z.enum(['dark', 'light']).optional(),
        maxChatRatePerMinute: z.number().int().min(2).max(60).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid infrastructure settings.' });

      const existing = await db
        .select()
        .from(siteSettings)
        .where(eq(siteSettings.settingKey, 'studio_infrastructure'))
        .limit(1);
      const current = existing[0]
        ? { ...DEFAULT_STUDIO_INFRASTRUCTURE_SETTINGS, ...JSON.parse(existing[0].configJson) }
        : DEFAULT_STUDIO_INFRASTRUCTURE_SETTINGS;
      const merged = { ...current, ...parsed.data };

      await db
        .insert(siteSettings)
        .values({
          settingKey: 'studio_infrastructure',
          configJson: JSON.stringify(merged),
          updatedByEmail: req.dbUser!.email,
        })
        .onConflictDoUpdate({
          target: siteSettings.settingKey,
          set: {
            configJson: JSON.stringify(merged),
            updatedByEmail: req.dbUser!.email,
            updatedAt: new Date(),
          },
        });

      res.json({ infrastructure: merged });
    } catch (err) {
      console.error('Update studio infrastructure settings error:', err);
      res.status(500).json({ error: 'Failed to save studio infrastructure settings.' });
    }
  });

  // =========================================================================
  // 12. PRIVATE OLLAMA QWEN3.5 AI EXECUTIVE BROADCAST PRODUCER
  // =========================================================================
  app.post('/api/studio/ai-producer', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await requireCapability(req, res, 'use_ai_producer'))) return;
      const schema = z.object({
        taskType: z.enum([
          'rundown',
          'dj_intro',
          'talking_points',
          'interview_questions',
          'countdown_commentary',
          'artist_bio',
          'commercial_script',
          'post_show_report',
          'promo_copy',
          'captions_summary',
        ]),
        showTitle: z.string().max(160).default('Polo Energy Live Broadcast'),
        stationName: z.string().max(120).default('AI Top 40 HIGH ENERGY'),
        mode: z.string().max(40).default('live_video'),
        hostName: z.string().max(100).default('Host'),
        contextNotes: z.string().max(2000).default(''),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Invalid AI producer request.' });

      const recentTracks = await db
        .select()
        .from(tracks)
        .where(eq(tracks.submissionStatus, 'broadcasting'))
        .orderBy(desc(tracks.playsCount))
        .limit(8);
      const tracksSummary = recentTracks
        .map((t) => `"${t.title}" by ${t.artistName} (${t.genre}, ${t.bpm} BPM, ${t.musicalKey})`)
        .join('\n');

      try {
        const result = await runExecutiveBroadcastProducer({
          ...parsed.data,
          tracksSummary,
        });
        res.json({ result, source: 'ollama_qwen3.5', privateChannelOnly: true });
      } catch (ollamaErr: unknown) {
        // Explicit transparent operational notice when Ollama daemon is offline
        const msg = ollamaErr instanceof Error ? ollamaErr.message : 'Ollama unreachable';
        res.json({
          source: 'offline_draft_notice',
          privateChannelOnly: true,
          ollamaNotice: msg,
          result: {
            headline: `${parsed.data.taskType.replace('_', ' ').toUpperCase()} — Control Room Draft`,
            teleprompterScript: `[PRIVATE STUDIO DRAFT — OLLAMA SERVER OFFLINE]\nWelcome to ${parsed.data.stationName} — "${parsed.data.showTitle}" with ${parsed.data.hostName}.\n\nNotes from Producer Brief:\n${parsed.data.contextNotes || 'Review upcoming verified tracks and listener requests.'}\n\n[CUE: Run "ollama serve" with qwen3.5 pulled to enable live Ollama AI scripting.]`,
            bulletPoints: [
              `Confirm broadcast mode (${parsed.data.mode}) and microphone check before GO LIVE.`,
              'Review verified countdown entries and rights-cleared media only.',
              'Monitor audience requests and polls inside the live theater rail.',
            ],
            rundownSuggestions: [
              {
                title: 'Show Open & Welcome',
                segmentType: 'intro',
                durationSec: 120,
                script: `Welcome to ${parsed.data.showTitle} on ${parsed.data.stationName}.`,
              },
              {
                title: 'Featured Music & Countdown Block',
                segmentType: 'countdown',
                durationSec: 360,
                script: 'Introduce upcoming tracks from the verified Polo Energy broadcast queue.',
              },
            ],
            producerAlertNote: `Ollama server unavailable (${msg}). Using safe local structural outline.`,
            promoSocialCopy: `Tune in now to ${parsed.data.showTitle} live on Polo Energy (${parsed.data.stationName}).`,
          },
        });
      }
    } catch (err) {
      console.error('AI producer error:', err);
      res.status(500).json({ error: 'AI Executive Producer request failed.' });
    }
  });
}
