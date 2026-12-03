import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../db.js';
import { hashToken } from './password.js';
import type { FranchiseId, UserProfile } from '../../../shared/types.js';

export const SESSION_COOKIE_NAME = 'ipl_auction_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
  sessionToken?: string;
}

export function toUserProfile(user: {
  id: string;
  username: string;
  email: string;
  displayName: string;
  preferredFranchise: string | null;
  createdAt: Date;
}): UserProfile {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    preferredFranchise: (user.preferredFranchise as FranchiseId | null) ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function createSessionForUser(userId: string, res: Response): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
    },
  });

  const crossOrigin = process.env.CROSS_ORIGIN_COOKIES === 'true';
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: crossOrigin && process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
    expires: expiresAt,
    path: '/',
  });

  return rawToken;
}

export async function resolveUserFromToken(rawToken: string | undefined): Promise<UserProfile | null> {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashToken(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return toUserProfile(session.user);
}

export async function destroySession(rawToken: string | undefined, res: Response): Promise<void> {
  if (rawToken) {
    const tokenHash = hashToken(rawToken);
    await prisma.session.deleteMany({ where: { tokenHash } }).catch(() => {});
  }
  const crossOrigin = process.env.CROSS_ORIGIN_COOKIES === 'true';
  res.clearCookie(SESSION_COOKIE_NAME, {
    path: '/',
    sameSite: crossOrigin && process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  const user = await resolveUserFromToken(rawToken);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.user = user;
  req.sessionToken = rawToken;
  next();
}
