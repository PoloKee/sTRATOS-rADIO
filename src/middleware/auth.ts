import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.ts';
import { artists, users } from '../db/schema.ts';
import { eq } from 'drizzle-orm';

export interface AuthUserRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  avatarUrl: string | null;
  bio: string | null;
  location: string | null;
  verified: boolean;
  suspended: boolean;
}

export interface SessionTokenPayload {
  uid: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

export interface AuthRequest extends Request {
  user?: SessionTokenPayload;
  dbUser?: AuthUserRecord;
}

export const TOP_SUPER_ADMIN_EMAIL = 'polo1energy@gmail.com';
export const INITIAL_ADMIN_EMAIL = 'nts4atl@gmail.com';

// Ephemeral in-memory fallback only when SESSION_SECRET is omitted from env
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_SESSION_SECRET;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function isTopSuperAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === TOP_SUPER_ADMIN_EMAIL;
}

export function isInitialAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === INITIAL_ADMIN_EMAIL;
}

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === 'super_admin';
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'moderator';
}

export function toPublicAuthUser(row: typeof users.$inferSelect): AuthUserRecord {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    avatarUrl: row.avatarUrl,
    bio: row.bio,
    location: row.location,
    verified: row.verified,
    suspended: row.suspended,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

export function verifyEnvAdminPasscode(candidate: string): boolean {
  const configured = process.env.ADMIN_PASSCODE?.trim();
  if (!configured) return false;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function issueSessionToken(user: {
  uid: string;
  email: string;
  role: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: SessionTokenPayload = {
    uid: user.uid,
    email: user.email,
    role: user.role,
    iat: nowSec,
    exp: nowSec + 60 * 60 * 24 * 7, // 7 days
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(signingInput)
    .digest();
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): SessionTokenPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed session token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getSessionSecret()).update(signingInput).digest(),
  );
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Invalid session signature.');
  }
  const payload = JSON.parse(base64UrlDecode(payloadB64)) as SessionTokenPayload;
  if (!payload.uid || !payload.email || !payload.exp) {
    throw new Error('Incomplete token payload.');
  }
  if (Math.floor(Date.now() / 1000) > payload.exp) {
    throw new Error('Session expired. Please sign in again.');
  }
  return payload;
}

export async function ensureTopAdminArtistProfile(user: AuthUserRecord): Promise<void> {
  try {
    const existingArtists = await db
      .select()
      .from(artists)
      .where(eq(artists.userId, user.id))
      .limit(1);

    if (existingArtists.length > 0) {
      if (!existingArtists[0].verified) {
        await db
          .update(artists)
          .set({ verified: true, featured: true })
          .where(eq(artists.id, existingArtists[0].id));
      }
      return;
    }

    await db
      .insert(artists)
      .values({
        userId: user.id,
        slug: 'polo-energy-official',
        name: user.displayName || 'Polo Energy',
        avatarUrl:
          user.avatarUrl || '/src/assets/images/artist_spotlight_portrait_1795842094108.jpg',
        bio: 'Founder, Top Administrator, and Official Featured Recording Artist on the Polo Energy AI Radio Platform.',
        genres: 'Electronic, Hip-Hop, Pop, Synth-Pop',
        region: 'Global',
        verified: true,
        featured: true,
        artistOfTheWeek: false,
        artistOfTheMonth: false,
        isNewlyEmerged: false,
        followersCount: 0,
        monthlyListeners: 0,
      })
      .onConflictDoNothing();
  } catch (err) {
    console.error('Could not verify Top Admin artist profile:', err);
  }
}

export async function resolveAndSyncUser(uid: string): Promise<AuthUserRecord | null> {
  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing.length === 0) return null;

  let row = existing[0];
  const isTop = isTopSuperAdminEmail(row.email);
  const isInitAdmin = isInitialAdminEmail(row.email);

  if (isTop && (row.role !== 'super_admin' || !row.verified || row.suspended)) {
    const updated = await db
      .update(users)
      .set({ role: 'super_admin', verified: true, suspended: false })
      .where(eq(users.id, row.id))
      .returning();
    row = updated[0];
  } else if (isInitAdmin && row.role !== 'admin' && row.role !== 'super_admin') {
    const updated = await db
      .update(users)
      .set({ role: 'admin', verified: true })
      .where(eq(users.id, row.id))
      .returning();
    row = updated[0];
  }

  const publicUser = toPublicAuthUser(row);
  if (isTop) {
    await ensureTopAdminArtistProfile(publicUser);
  }
  return publicUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const payload = verifySessionToken(token);
    const dbUser = await resolveAndSyncUser(payload.uid);
    if (!dbUser) {
      return res.status(401).json({ error: 'Account record not found. Please sign in again.' });
    }
    if (dbUser.suspended && !isTopSuperAdminEmail(dbUser.email)) {
      return res.status(403).json({ error: 'This account is currently suspended.' });
    }
    req.user = payload;
    req.dbUser = dbUser;
    next();
  } catch (err) {
    return res.status(401).json({
      error: err instanceof Error ? err.message : 'Invalid or expired session token.',
    });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    try {
      const payload = verifySessionToken(token);
      const dbUser = await resolveAndSyncUser(payload.uid);
      if (dbUser && (!dbUser.suspended || isTopSuperAdminEmail(dbUser.email))) {
        req.user = payload;
        req.dbUser = dbUser;
      }
    } catch {
      // Proceed as anonymous listener
    }
  }
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  if (!req.dbUser || !isAdminRole(req.dbUser.role)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  next();
};

export const requireSuperAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  if (!req.dbUser || !isSuperAdminRole(req.dbUser.role)) {
    return res.status(403).json({ error: 'Top Administrator (Super Admin) privileges required.' });
  }
  next();
};
