import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { auditLogs, users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: typeof users.$inferSelect;
}

export const AUTHORIZED_SUPER_ADMIN_EMAIL = 'velaroux11@gmail.com';
export const SESSION_COOKIE_NAME = 'vyraan_session';
export const SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
export type AppRole = 'customer' | 'super_admin';

const CONFIGURED_ADMIN_EMAIL = (
  process.env['INITIAL_ADMIN_EMAIL'] || AUTHORIZED_SUPER_ADMIN_EMAIL
)
  .trim()
  .toLowerCase();

// Use SESSION_SECRET when configured, otherwise generate a strong ephemeral 256-bit key per server boot.
if (!process.env['SESSION_SECRET'] && process.env['NODE_ENV'] === 'production') {
  console.warn('[Auth] SESSION_SECRET is not set; using an ephemeral key. Set SESSION_SECRET on Render so sessions survive restarts.');
}
const SESSION_SIGNING_KEY: Buffer = process.env['SESSION_SECRET']
  ? crypto.createHash('sha256').update(process.env['SESSION_SECRET']).digest()
  : crypto.randomBytes(32);

// In-memory revocation set for logged-out server session IDs (expires with session TTL)
const revokedSessionIds = new Map<string, number>();

function pruneRevokedSessions() {
  const now = Date.now();
  for (const [sid, exp] of revokedSessionIds.entries()) {
    if (exp <= now) revokedSessionIds.delete(sid);
  }
}

export interface ServerSessionPayload {
  sid: string;
  uid: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
  provider: string;
  iat: number;
  exp: number;
}

export function createSignedSessionToken(decoded: DecodedIdToken): string {
  const now = Date.now();
  const payload: ServerSessionPayload = {
    sid: crypto.randomBytes(16).toString('hex'),
    uid: decoded.uid,
    email: (decoded.email || '').trim().toLowerCase(),
    email_verified: Boolean(decoded.email_verified),
    name: decoded.name || undefined,
    picture: decoded.picture || undefined,
    provider: decoded.firebase?.sign_in_provider || 'unknown',
    iat: now,
    exp: now + SESSION_MAX_AGE_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedSessionToken(token: string): { decoded: DecodedIdToken; sid: string; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;

    const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(encoded).digest('base64url');
    const a = Buffer.from(expectedSig, 'utf8');
    const b = Buffer.from(sig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as ServerSessionPayload;
    if (!payload.sid || !payload.uid || typeof payload.exp !== 'number') return null;
    if (payload.exp <= Date.now()) return null;

    pruneRevokedSessions();
    if (revokedSessionIds.has(payload.sid)) return null;

    const decoded = {
      uid: payload.uid,
      email: payload.email,
      email_verified: Boolean(payload.email_verified),
      name: payload.name,
      picture: payload.picture,
      firebase: {
        sign_in_provider: payload.provider,
        identities: {},
      },
    } as unknown as DecodedIdToken;

    return { decoded, sid: payload.sid, exp: payload.exp };
  } catch {
    return null;
  }
}

export function revokeSignedSessionToken(token: string | undefined) {
  if (!token) return;
  const verified = verifySignedSessionToken(token);
  if (verified) {
    revokedSessionIds.set(verified.sid, verified.exp);
  }
}

function makeReferralCode(name: string): string {
  const prefix = (name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 4) || 'VYRA');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}${suffix}`;
}

export function isGoogleSignIn(decoded: DecodedIdToken): boolean {
  const provider = decoded.firebase?.sign_in_provider;
  return provider === 'google.com';
}

export function isSuperAdminUser(user?: { role?: string; email?: string; emailVerified?: boolean } | null): boolean {
  if (!user) return false;
  const email = (user.email || '').trim().toLowerCase();
  return (
    user.role === 'super_admin' &&
    Boolean(user.emailVerified) &&
    email === AUTHORIZED_SUPER_ADMIN_EMAIL &&
    email === CONFIGURED_ADMIN_EMAIL
  );
}

export function isVerifiedSuperAdminToken(decoded: DecodedIdToken): boolean {
  const email = (decoded.email || '').trim().toLowerCase();
  const emailVerified = Boolean(decoded.email_verified);
  return Boolean(
    email &&
      emailVerified &&
      isGoogleSignIn(decoded) &&
      email === AUTHORIZED_SUPER_ADMIN_EMAIL &&
      email === CONFIGURED_ADMIN_EMAIL
  );
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto.includes('https') || process.env['NODE_ENV'] === 'production';
}

export function setSessionCookie(res: Response, req: Request, cookieValue: string) {
  const secure = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

export function clearSessionCookie(res: Response, req: Request) {
  const secure = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
  });
}

function isAllowedSameOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]!.trim().toLowerCase();
    return Boolean(hostHeader && originHost === hostHeader);
  } catch {
    return false;
  }
}

export async function verifyRequestIdentity(
  req: Request
): Promise<{ decoded: DecodedIdToken; authSource: 'bearer' | 'cookie' } | null> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return null;
    try {
      // checkRevoked = false verifies Google RS256 signature locally via public certs (no identitytoolkit API call required)
      const decoded = await adminAuth.verifyIdToken(token, false);
      return { decoded, authSource: 'bearer' };
    } catch {
      return null;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const sessionCookie = cookies[SESSION_COOKIE_NAME];
  if (sessionCookie) {
    const verified = verifySignedSessionToken(sessionCookie);
    if (verified) {
      return { decoded: verified.decoded, authSource: 'cookie' };
    }
  }
  return null;
}

async function logSecurityEvent(adminUid: string, action: string, entityId: string, details: Record<string, unknown>) {
  try {
    await db.insert(auditLogs).values({
      adminUid,
      action,
      entityType: 'security',
      entityId,
      details,
    });
  } catch {
    // Non-blocking security audit log write
  }
}

export async function syncFirebaseUser(decoded: DecodedIdToken) {
  const email = (decoded.email || '').trim().toLowerCase();
  const displayName = decoded.name || (email ? email.split('@')[0] : 'Customer');
  const avatarUrl = decoded.picture || '';
  const emailVerified = Boolean(decoded.email_verified);
  const authorizedSuperAdmin = isVerifiedSuperAdminToken(decoded);
  const enforcedRole: AppRole = authorizedSuperAdmin ? 'super_admin' : 'customer';

  try {
    const existing = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    const matchedExisting =
      existing[0] ||
      (emailVerified && email && isGoogleSignIn(decoded)
        ? (await db.select().from(users).where(eq(users.email, email)).limit(1))[0]
        : undefined);
    if (matchedExisting) {
      // Strictly enforce role from verified Google OAuth identity on the backend.
      // Never allow any non-authorized account to hold super_admin or admin privileges.
      const prevRole = matchedExisting.role;
      const shouldUpdateRole = prevRole !== enforcedRole;
      if (shouldUpdateRole && prevRole !== 'customer' && enforcedRole === 'customer') {
        void logSecurityEvent(decoded.uid, 'ROLE_TAMPER_DEMOTED', matchedExisting.email, {
          previousRole: prevRole,
          enforcedRole,
          provider: decoded.firebase?.sign_in_provider || 'unknown',
          emailVerified,
        });
      }
      const updated = await db
        .update(users)
        .set({
          uid: decoded.uid,
          email: email || matchedExisting.email,
          avatarUrl: avatarUrl || matchedExisting.avatarUrl,
          emailVerified: emailVerified || matchedExisting.emailVerified,
          role: enforcedRole,
          updatedAt: new Date(),
        })
        .where(eq(users.id, matchedExisting.id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: email || `${decoded.uid}@firebase.local`,
        name: displayName,
        avatarUrl,
        emailVerified,
        role: enforcedRole,
        referralCode: makeReferralCode(displayName),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || `${decoded.uid}@firebase.local`,
          avatarUrl,
          emailVerified,
          role: enforcedRole,
          updatedAt: new Date(),
        },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Authentication sync failed. Please try again.', { cause: error });
  }
}

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const verified = await verifyRequestIdentity(req);
  if (verified) {
    try {
      req.user = verified.decoded;
      req.dbUser = await syncFirebaseUser(verified.decoded);
    } catch {
      // Ignore sync error on optional routes
    }
  }
  next();
};

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const hasBearer = Boolean(authHeader && authHeader.startsWith('Bearer '));
  const cookies = parseCookies(req.headers.cookie);
  const hasCookie = Boolean(cookies[SESSION_COOKIE_NAME]);

  if (!hasBearer && !hasCookie) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const verified = await verifyRequestIdentity(req);
  if (!verified) {
    if (hasCookie && !hasBearer) {
      clearSessionCookie(res, req);
    }
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  // CSRF defense for cookie-only state-changing requests
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
  if (verified.authSource === 'cookie' && mutating && !isAllowedSameOrigin(req)) {
    res.status(403).json({ error: 'Cross-origin request rejected.' });
    return;
  }

  try {
    const dbUser = await syncFirebaseUser(verified.decoded);
    if (dbUser.status === 'Suspended') {
      res.status(403).json({ error: 'Your account has been suspended. Contact support.' });
      return;
    }
    req.user = verified.decoded;
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth sync failed:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  await requireAuth(req, res, async () => {
    const decoded = req.user;
    const dbUser = req.dbUser;
    if (!decoded || !dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const email = (dbUser.email || '').trim().toLowerCase();
    const isAuthorizedOwner =
      isSuperAdminUser(dbUser) &&
      isVerifiedSuperAdminToken(decoded);

    if (!isAuthorizedOwner) {
      void logSecurityEvent(dbUser.uid, 'ADMIN_ACCESS_DENIED', req.originalUrl || req.path, {
        email,
        role: dbUser.role,
        provider: decoded.firebase?.sign_in_provider || 'unknown',
        emailVerified: Boolean(decoded.email_verified),
      });
      res.status(403).json({ error: 'Access denied. Authorised Super Admin privileges required.' });
      return;
    }

    next();
  });
};

// Server-side guard on direct /admin browser navigation:
// If the visitor carries a verified server session cookie for a customer account, redirect straight to /account before serving HTML.
export const guardAdminPageRoute = async (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  const cookies = parseCookies(req.headers.cookie);
  const sessionCookie = cookies[SESSION_COOKIE_NAME];
  if (!sessionCookie) {
    next();
    return;
  }

  const verified = verifySignedSessionToken(sessionCookie);
  if (!verified) {
    clearSessionCookie(res, req);
    next();
    return;
  }

  if (!isVerifiedSuperAdminToken(verified.decoded)) {
    void logSecurityEvent(verified.decoded.uid, 'DIRECT_ADMIN_URL_REDIRECTED', req.originalUrl || req.path, {
      email: (verified.decoded.email || '').toLowerCase(),
      provider: verified.decoded.firebase?.sign_in_provider || 'unknown',
      emailVerified: Boolean(verified.decoded.email_verified),
    });
    res.redirect(302, '/account');
    return;
  }
  next();
};
