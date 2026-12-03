import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  createSessionForUser,
  destroySession,
  requireAuth,
  resolveUserFromToken,
  SESSION_COOKIE_NAME,
  toUserProfile,
  type AuthenticatedRequest,
} from '../auth/session.js';
import { FRANCHISE_IDS } from '../../../shared/franchises.js';

export const authRouter = Router();

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(24)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  email: z.string().trim().email(),
  password: z.string().min(6).max(128),
  displayName: z.string().trim().min(2).max(32),
  preferredFranchise: z.enum(FRANCHISE_IDS as [string, ...string[]]).nullable().optional(),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(2), // username or email
  password: z.string().min(1),
});

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(32).optional(),
  preferredFranchise: z.enum(FRANCHISE_IDS as [string, ...string[]]).nullable().optional(),
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data' });
    return;
  }

  const { username, email, password, displayName, preferredFranchise } = parsed.data;
  const normalizedUsername = username.toLowerCase();
  const normalizedEmail = email.toLowerCase();

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ username: normalizedUsername }, { email: normalizedEmail }],
    },
  });

  if (existing) {
    res.status(409).json({
      error:
        existing.username === normalizedUsername
          ? 'Username is already taken'
          : 'An account with this email already exists',
    });
    return;
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      username: normalizedUsername,
      email: normalizedEmail,
      passwordHash,
      displayName,
      preferredFranchise: preferredFranchise ?? null,
    },
  });

  await createSessionForUser(user.id, res);
  res.status(201).json({ user: toUserProfile(user) });
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide username/email and password' });
    return;
  }

  const identifier = parsed.data.identifier.toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username: identifier }, { email: identifier }],
    },
  });

  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  await createSessionForUser(user.id, res);
  res.json({ user: toUserProfile(user) });
});

authRouter.post('/logout', async (req, res) => {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  await destroySession(rawToken, res);
  res.json({ ok: true });
});

authRouter.get('/me', async (req, res) => {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  const user = await resolveUserFromToken(rawToken);
  if (!user) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  res.json({ user });
});

authRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update' });
    return;
  }

  const updated = await prisma.user.update({
    where: { id: req.user!.id },
    data: {
      ...(parsed.data.displayName ? { displayName: parsed.data.displayName } : {}),
      ...(parsed.data.preferredFranchise !== undefined
        ? { preferredFranchise: parsed.data.preferredFranchise }
        : {}),
    },
  });

  res.json({ user: toUserProfile(updated) });
});
