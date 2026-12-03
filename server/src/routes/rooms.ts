import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { requireAuth, type AuthenticatedRequest } from '../auth/session.js';
import { getPresetConfig, OFFICIAL_IPL_SLABS } from '../../../shared/rules.js';
import type { AuctionConfig, RoomSummary } from '../../../shared/types.js';
import { auctionManager } from '../auction/AuctionRoomManager.js';

export const roomsRouter = Router();

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

const createRoomSchema = z.object({
  name: z.string().trim().min(2).max(48),
  isPrivate: z.boolean().default(false),
  password: z.string().max(64).optional(),
  seasonMode: z.enum(['IPL_2026_MINI', 'IPL_2025_MEGA', 'CUSTOM']).default('IPL_2026_MINI'),
  simulationMode: z.enum(['CUSTOM_SIMULATION', 'HISTORICAL_REPLAY']).default('CUSTOM_SIMULATION'),
  maxHumans: z.number().int().min(1).max(10).default(10),
  aiFill: z.boolean().default(true),
  aiDifficulty: z.enum(['CASUAL', 'COMPETITIVE', 'RUTHLESS']).default('COMPETITIVE'),
  startingPurseLakhs: z.number().int().min(2000).max(30000).optional(),
  minSquadSize: z.number().int().min(5).max(25).optional(),
  maxSquadSize: z.number().int().min(11).max(30).optional(),
  maxOverseas: z.number().int().min(1).max(12).optional(),
  auctionSpeed: z.enum(['FAST', 'STANDARD', 'BROADCAST']).default('STANDARD'),
  timerDurationSec: z.number().int().min(8).max(45).default(15),
  voiceLanguage: z.enum(['en-IN', 'en-GB', 'hi-IN']).default('en-IN'),
  auctioneerVolume: z.number().min(0).max(1).default(0.85),
});

roomsRouter.get('/', async (_req, res) => {
  const rooms = await prisma.room.findMany({
    where: {
      isPrivate: false,
      status: { in: ['WAITING', 'IN_PROGRESS'] },
    },
    include: {
      host: { select: { displayName: true } },
      participants: { where: { isAI: false } },
    },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });

  const summaries: RoomSummary[] = rooms.map((r) => {
    const cfg = JSON.parse(r.configJson) as Partial<AuctionConfig>;
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      hostName: r.host.displayName,
      isPrivate: r.isPrivate,
      hasPassword: Boolean(r.passwordHash),
      status: r.status as RoomSummary['status'],
      humanCount: r.participants.length,
      maxHumans: cfg.maxHumans ?? 10,
      aiFill: cfg.aiFill ?? true,
      seasonMode: cfg.seasonMode ?? 'IPL_2026_MINI',
      simulationMode: cfg.simulationMode ?? 'CUSTOM_SIMULATION',
      createdAt: r.createdAt.toISOString(),
    };
  });

  res.json({ rooms: summaries });
});

roomsRouter.get('/history/completed', requireAuth, async (req: AuthenticatedRequest, res) => {
  const participations = await prisma.roomParticipant.findMany({
    where: { userId: req.user!.id },
    include: {
      room: {
        include: {
          purchases: {
            where: { acquisitionType: 'AUCTION_BOUGHT' },
            include: { player: true },
          },
          franchiseStates: true,
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
    take: 15,
  });

  const history = participations
    .filter((p) => p.room.status === 'COMPLETED')
    .map((p) => ({
      roomId: p.room.id,
      roomCode: p.room.code,
      roomName: p.room.name,
      myFranchiseId: p.franchiseId,
      totalPlayersSold: p.room.purchases.length,
      updatedAt: p.room.updatedAt.toISOString(),
      purchases: p.room.purchases.map((pur) => ({
        playerName: pur.player.fullName,
        franchiseId: pur.franchiseId,
        soldPriceLakhs: pur.soldPriceLakhs,
      })),
    }));

  res.json({ history });
});

roomsRouter.get('/active/mine', requireAuth, async (req: AuthenticatedRequest, res) => {
  const membership = await prisma.roomParticipant.findFirst({
    where: {
      userId: req.user!.id,
      room: { status: { in: ['WAITING', 'IN_PROGRESS'] } },
    },
    orderBy: { joinedAt: 'desc' },
    select: { roomId: true },
  });

  if (!membership) {
    res.json({ room: null });
    return;
  }

  const live = await auctionManager.loadRoom(membership.roomId);
  res.json({ room: live ? auctionManager.getSnapshot(live) : null });
});

roomsRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = createRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid room configuration' });
    return;
  }

  const data = parsed.data;
  const preset = getPresetConfig(data.seasonMode, data.simulationMode);

  const minSquad = data.minSquadSize ?? preset.minSquadSize;
  const maxSquad = Math.max(minSquad, data.maxSquadSize ?? preset.maxSquadSize);

  const config: AuctionConfig = {
    ...preset,
    seasonMode: data.seasonMode,
    simulationMode: data.simulationMode,
    maxHumans: data.maxHumans,
    aiFill: data.aiFill,
    aiDifficulty: data.aiDifficulty,
    startingPurseLakhs: data.startingPurseLakhs ?? preset.startingPurseLakhs,
    minSquadSize: minSquad,
    maxSquadSize: maxSquad,
    maxOverseas: data.maxOverseas ?? preset.maxOverseas,
    auctionSpeed: data.auctionSpeed,
    timerDurationSec: data.timerDurationSec,
    voiceLanguage: data.voiceLanguage,
    auctioneerVolume: data.auctioneerVolume,
    bidSlabs: OFFICIAL_IPL_SLABS,
  };

  let code = generateRoomCode();
  while (await prisma.room.findUnique({ where: { code } })) {
    code = generateRoomCode();
  }

  const passwordHash =
    data.password && data.password.trim().length > 0
      ? await hashPassword(data.password.trim())
      : null;

  const room = await prisma.room.create({
    data: {
      code,
      name: data.name,
      hostUserId: req.user!.id,
      isPrivate: data.isPrivate,
      passwordHash,
      status: 'WAITING',
      configJson: JSON.stringify(config),
      participants: {
        create: {
          userId: req.user!.id,
          username: req.user!.username,
          displayName: req.user!.displayName,
          franchiseId: null,
          isReady: false,
          isHost: true,
          isAI: false,
          isSpectator: false,
          isConnected: true,
        },
      },
      auctionState: {
        create: {
          phase: 'LOBBY',
        },
      },
    },
  });

  // Pre-seed official retained squads & remaining purses into room FranchiseState / PurchasedPlayer
  await auctionManager.initializeRoomRetentions(room.id, config);

  const live = await auctionManager.loadRoom(room.id);
  res.status(201).json({
    room: live ? auctionManager.getSnapshot(live) : null,
  });
});

const joinSchema = z.object({
  code: z.string().trim().min(4).max(12),
  password: z.string().optional(),
  asSpectator: z.boolean().optional(),
});

roomsRouter.post('/join', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = joinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid room code' });
    return;
  }

  const code = parsed.data.code.toUpperCase();
  const dbRoom = await prisma.room.findUnique({
    where: { code },
    include: { participants: { where: { isAI: false } } },
  });

  if (!dbRoom) {
    res.status(404).json({ error: `No auction room found with code ${code}` });
    return;
  }

  const existingMember = dbRoom.participants.find((p) => p.userId === req.user!.id);

  if (!existingMember) {
    if (dbRoom.passwordHash) {
      if (!parsed.data.password || !(await verifyPassword(parsed.data.password, dbRoom.passwordHash))) {
        res.status(403).json({ error: 'Incorrect room password' });
        return;
      }
    }

    const cfg = JSON.parse(dbRoom.configJson) as AuctionConfig;
    const isSpectator = Boolean(parsed.data.asSpectator) || dbRoom.status !== 'WAITING';

    if (!isSpectator && dbRoom.participants.filter((p) => !p.isSpectator).length >= cfg.maxHumans) {
      res.status(409).json({ error: 'Room has reached maximum human players' });
      return;
    }

    await prisma.roomParticipant.create({
      data: {
        roomId: dbRoom.id,
        userId: req.user!.id,
        username: req.user!.username,
        displayName: req.user!.displayName,
        franchiseId: null,
        isReady: false,
        isHost: false,
        isAI: false,
        isSpectator,
        isConnected: true,
      },
    });
  }

  const live = await auctionManager.enqueue(dbRoom.id, async () => {
    const existingLive = await auctionManager.loadRoom(dbRoom.id);
    if (!existingLive) return null;

    if (!existingMember) {
      const dbPart = await prisma.roomParticipant.findFirst({
        where: { roomId: dbRoom.id, userId: req.user!.id },
      });
      if (dbPart && !existingLive.participants.some((p) => p.userId === req.user!.id)) {
        existingLive.participants.push({
          id: dbPart.id,
          userId: dbPart.userId,
          username: dbPart.username,
          displayName: dbPart.displayName,
          franchiseId: null,
          isReady: false,
          isHost: false,
          isAI: false,
          isSpectator: dbPart.isSpectator,
          isConnected: true,
        });
      }
    }
    return existingLive;
  });

  res.json({ room: live ? auctionManager.getSnapshot(live) : null });
});

roomsRouter.get('/:roomId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const roomId = String(req.params.roomId);
  const live = await auctionManager.loadRoom(roomId);
  if (!live) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }

  const isMember = live.participants.some((p) => p.userId === req.user!.id);
  if (!isMember) {
    res.status(403).json({ error: 'You must join this room first' });
    return;
  }

  const messages = await prisma.chatMessage.findMany({
    where: { roomId: live.roomId },
    orderBy: { createdAt: 'asc' },
    take: 80,
  });

  res.json({
    room: auctionManager.getSnapshot(live),
    chatHistory: messages.map((m) => ({
      id: m.id,
      roomId: m.roomId,
      userId: m.userId,
      username: m.username,
      displayName: m.displayName,
      franchiseId: m.franchiseId,
      content: m.content,
      createdAt: m.createdAt.toISOString(),
    })),
  });
});
