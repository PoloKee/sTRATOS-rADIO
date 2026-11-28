import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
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

const INITIAL_ADMIN_EMAIL = 'nts4atl@gmail.com';

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<AuthUserRecord> {
  const email = decoded.email || `${decoded.uid}@stratos.radio`;
  const displayName =
    decoded.name || email.split('@')[0] || 'Broadcast Member';
  const defaultRole =
    email.toLowerCase() === INITIAL_ADMIN_EMAIL ? 'admin' : 'listener';

  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existing.length > 0) {
      const row = existing[0];
      if (
        email.toLowerCase() === INITIAL_ADMIN_EMAIL &&
        row.role !== 'admin'
      ) {
        const updated = await db
          .update(users)
          .set({ role: 'admin', verified: true })
          .where(eq(users.uid, decoded.uid))
          .returning();
        return updated[0];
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
        verified: defaultRole === 'admin',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
        },
      })
      .returning();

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
    if (dbUser.suspended) {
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
  if (!req.dbUser || (req.dbUser.role !== 'admin' && req.dbUser.role !== 'moderator')) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  next();
};
