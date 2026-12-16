import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

// Server-side email + password auth. Passwords are hashed with scrypt
// (node:crypto, no extra dependency); sessions are short-lived HMAC-SHA256
// signed tokens. AUTH_SECRET must be set in the server environment — there
// is deliberately no built-in fallback secret, so auth fails closed (503)
// when it is missing or too short.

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
  createdAt?: Date;
}

export interface AuthRequest extends Request {
  dbUser?: AuthUserRecord;
}

type UserRow = typeof users.$inferSelect;

/** Strip the password hash before a user row leaves the server. */
export function publicUser(row: UserRow): AuthUserRecord {
  const { passwordHash: _passwordHash, ...rest } = row;
  return rest;
}

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === 'super_admin';
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === 'super_admin' || role === 'admin' || role === 'moderator';
}

function getAuthSecret(): string | null {
  const secret = process.env.AUTH_SECRET?.trim() || '';
  return secret.length >= 32 ? secret : null;
}

export function authConfigured(): boolean {
  return getAuthSecret() !== null;
}

// --- Password hashing (scrypt) -------------------------------------------

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, SCRYPT_PARAMS, (err, derived) => {
      if (err) return reject(err);
      resolve(
        `scrypt:${SCRYPT_PARAMS.N}:${SCRYPT_PARAMS.r}:${SCRYPT_PARAMS.p}:${salt.toString('base64')}:${derived.toString('base64')}`,
      );
    });
  });
}

export function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return Promise.resolve(false);
  const parts = stored.split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return Promise.resolve(false);
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, 'base64');
  return new Promise((resolve) => {
    crypto.scrypt(
      password,
      Buffer.from(saltB64, 'base64'),
      expected.length,
      { N: Number(n), r: Number(r), p: Number(p) },
      (err, derived) => {
        if (err || derived.length !== expected.length) return resolve(false);
        resolve(crypto.timingSafeEqual(derived, expected));
      },
    );
  });
}

/** Constant-time string compare for the admin bootstrap token. */
export function secretsMatch(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// --- Session tokens (HMAC-SHA256, JWT-shaped) -----------------------------

const SESSION_TTL_SECONDS = 24 * 60 * 60;

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

export function signSessionToken(uid: string): string {
  const secret = getAuthSecret();
  if (!secret) throw new Error('AUTH_SECRET is not configured.');
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64url(
    JSON.stringify({ sub: uid, iat: now, exp: now + SESSION_TTL_SECONDS }),
  );
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

export function verifySessionToken(token: string): string | null {
  const secret = getAuthSecret();
  if (!secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest();
  let provided: Buffer;
  try {
    provided = Buffer.from(signature, 'base64url');
  } catch {
    return null;
  }
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!claims.sub || !claims.exp || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims.sub;
  } catch {
    return null;
  }
}

async function loadUserFromRequest(req: AuthRequest): Promise<AuthUserRecord | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const uid = verifySessionToken(authHeader.slice('Bearer '.length).trim());
  if (!uid) return null;
  const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  return rows.length ? publicUser(rows[0]) : null;
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!authConfigured()) {
    return res.status(503).json({
      error: 'Authentication is not configured on this server (AUTH_SECRET missing).',
    });
  }
  try {
    const dbUser = await loadUserFromRequest(req);
    if (!dbUser) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    if (dbUser.suspended) {
      return res.status(403).json({ error: 'This account is currently suspended.' });
    }
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Error verifying session token:', error);
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  try {
    const dbUser = await loadUserFromRequest(req);
    if (dbUser && !dbUser.suspended) req.dbUser = dbUser;
  } catch {
    // Proceed as anonymous listener
  }
  next();
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.dbUser || !isAdminRole(req.dbUser.role)) {
    return res.status(403).json({ error: 'Administrator privileges required.' });
  }
  next();
};

export const requireSuperAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (!req.dbUser || !isSuperAdminRole(req.dbUser.role)) {
    return res
      .status(403)
      .json({ error: 'Top Administrator (Super Admin) privileges required.' });
  }
  next();
};
