import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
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

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: AuthUserRecord;
}

export const TOP_SUPER_ADMIN_EMAIL = 'polo1energy@gmail.com';
const INITIAL_ADMIN_EMAIL = 'nts4atl@gmail.com';

export function isTopSuperAdminEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === TOP_SUPER_ADMIN_EMAIL;
}

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === 'super_admin';
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'moderator';
}

async function ensureTopAdminArtistProfile(user: AuthUserRecord): Promise<void> {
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
        avatarUrl: user.avatarUrl || '/src/assets/images/artist_spotlight_portrait_1795842094108.jpg',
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

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<AuthUserRecord> {
  const email = decoded.email || `${decoded.uid}@poloenergy.radio`;
  const lowerEmail = email.toLowerCase();
  const displayName =
    decoded.name || email.split('@')[0] || 'Broadcast Member';
  const isTopSuperAdmin = lowerEmail === TOP_SUPER_ADMIN_EMAIL;
  const isInitialAdmin = lowerEmail === INITIAL_ADMIN_EMAIL;
  const defaultRole = isTopSuperAdmin
    ? 'super_admin'
    : isInitialAdmin
      ? 'admin'
      : 'listener';

  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing.length > 0) {
      let row = existing[0];
      if (isTopSuperAdmin && (row.role !== 'super_admin' || !row.verified || row.suspended)) {
        const updated = await db
          .update(users)
          .set({ role: 'super_admin', verified: true, suspended: false })
          .where(eq(users.uid, decoded.uid))
          .returning();
        row = updated[0];
      } else if (isInitialAdmin && row.role !== 'admin' && row.role !== 'super_admin') {
        const updated = await db
          .update(users)
          .set({ role: 'admin', verified: true })
          .where(eq(users.uid, decoded.uid))
          .returning();
        row = updated[0];
      }
      if (isTopSuperAdmin) {
        await ensureTopAdminArtistProfile(row);
      }
      return row;
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        displayName,
        role: defaultRole,
        avatarUrl: decoded.picture || null,
        verified: isTopSuperAdmin || isInitialAdmin,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          ...(isTopSuperAdmin ? { role: 'super_admin', verified: true, suspended: false } : {}),
        },
      })
      .returning();

    if (isTopSuperAdmin) {
      await ensureTopAdminArtistProfile(inserted[0]);
    }
    return inserted[0];
  } catch (error) {
    console.error('Failed to sync Firebase user to PostgreSQL:', error);
    throw new Error('Unable to verify account profile.', { cause: error });
  }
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

  const token = authHeader.split('Bearer ')[1];
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
    const dbUser = await syncFirebaseUser(decodedToken);
    if (dbUser.suspended && !isTopSuperAdminEmail(dbUser.email)) {
      return res.status(403).json({ error: 'This account is currently suspended.' });
    }
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split('Bearer ')[1];
    try {
      const decodedToken = await adminAuth.verifyIdToken(token);
      req.user = decodedToken;
      req.dbUser = await syncFirebaseUser(decodedToken);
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
