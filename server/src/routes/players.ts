import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import {
  hydratePoolEntryToPlayerRecord,
  validateSeasonDatabase,
} from '../data/players.js';
import { requireAuth, type AuthenticatedRequest } from '../auth/session.js';
import { FRANCHISES, FRANCHISE_IDS } from '../../../shared/franchises.js';

export const playersRouter = Router();

/**
 * Indexed, paginated player search & filter across official 2026 & 2025 pools.
 */
playersRouter.get('/', async (req, res) => {
  const season = typeof req.query.season === 'string' && req.query.season !== 'CUSTOM'
    ? req.query.season
    : 'IPL_2026_MINI';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const role = typeof req.query.role === 'string' ? req.query.role : '';
  const setCategory = typeof req.query.category === 'string' ? req.query.category : '';
  const setCode = typeof req.query.setCode === 'string' ? req.query.setCode : '';
  const nationality = typeof req.query.nationality === 'string' ? req.query.nationality.trim().toLowerCase() : '';
  const franchise = typeof req.query.franchise === 'string' ? req.query.franchise.toUpperCase() : '';
  const battingHand = typeof req.query.battingHand === 'string' ? req.query.battingHand.toUpperCase() : '';
  const bowlingStyle = typeof req.query.bowlingStyle === 'string' ? req.query.bowlingStyle.toLowerCase() : '';
  const cappedParam = typeof req.query.capped === 'string' ? req.query.capped : '';
  const overseasParam = typeof req.query.overseas === 'string' ? req.query.overseas : '';
  const outcomeParam = typeof req.query.outcome === 'string' ? req.query.outcome.toUpperCase() : '';
  const simMode = req.query.simulationMode === 'HISTORICAL_REPLAY' ? 'HISTORICAL_REPLAY' : 'CUSTOM_SIMULATION';
  const minBasePrice = Number(req.query.minBasePrice || 0);
  const maxBasePrice = Number(req.query.maxBasePrice || 99999);
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 40)));

  const entries = await prisma.auctionPlayerPool.findMany({
    where: {
      seasonId: season,
      ...(setCategory ? { setCategory } : {}),
      ...(setCode ? { setCode } : {}),
      ...(cappedParam === 'true' ? { isCapped: true } : cappedParam === 'false' ? { isCapped: false } : {}),
      ...(overseasParam === 'true' ? { isOverseas: true } : overseasParam === 'false' ? { isOverseas: false } : {}),
      reservePriceLakhs: {
        gte: Number.isFinite(minBasePrice) ? minBasePrice : 0,
        lte: Number.isFinite(maxBasePrice) ? maxBasePrice : 99999,
      },
      player: {
        ...(role ? { primaryRole: role } : {}),
        ...(battingHand ? { battingHand } : {}),
      },
    },
    include: {
      player: {
        include: {
          auctionResults: true,
        },
      },
    },
    orderBy: [{ serialNo: 'asc' }],
  });

  const hydrated = entries.map((e) => hydratePoolEntryToPlayerRecord(e, simMode)).filter((p) => {
    if (q) {
      const hay = `${p.fullName} ${p.nationality} ${p.stateAssociation ?? ''} ${p.setCode ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (nationality && !p.nationality.toLowerCase().includes(nationality)) return false;
    if (bowlingStyle && !(p.bowlingStyle ?? '').toLowerCase().includes(bowlingStyle)) return false;
    if (franchise) {
      const matchPrev = p.previousTeams.some((t) => t.toUpperCase() === franchise) || p.recentStats?.team?.toUpperCase() === franchise;
      const matchWin = p.historicalOutcome?.winningFranchiseId === franchise;
      if (!matchPrev && !matchWin) return false;
    }
    if (outcomeParam === 'SOLD' || outcomeParam === 'UNSOLD') {
      if (p.historicalOutcome?.outcome !== outcomeParam) return false;
    }
    return true;
  });

  const total = hydrated.length;
  const start = (page - 1) * limit;
  const sliced = hydrated.slice(start, start + limit);

  res.json({
    players: sliced,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
});

playersRouter.get('/validation/:seasonId', async (req, res) => {
  const seasonId = req.params.seasonId === 'IPL_2025_MEGA' ? 'IPL_2025_MEGA' : 'IPL_2026_MINI';
  const report = await validateSeasonDatabase(seasonId);
  res.json({ report });
});

playersRouter.get('/retentions/:seasonId', async (req, res) => {
  const seasonId = req.params.seasonId === 'IPL_2025_MEGA' ? 'IPL_2025_MEGA' : 'IPL_2026_MINI';
  const season = await prisma.auctionSeason.findUnique({ where: { id: seasonId } });
  const rows = await prisma.franchiseRetention.findMany({
    where: { seasonId },
    include: { player: true },
    orderBy: [{ contractValueLakhs: 'desc' }],
  });

  const seasonCfg = season
    ? (JSON.parse(season.configJson) as {
        franchiseSummaries?: Record<string, { remainingPurseLakhs: number; totalSpentLakhs: number }>;
      })
    : {};

  const franchises = FRANCHISE_IDS.map((fid) => {
    const fRows = rows.filter((r) => r.franchiseId === fid);
    const meta = FRANCHISES[fid];
    const summary = seasonCfg.franchiseSummaries?.[fid];
    const cap = season?.salaryCapLakhs ?? 12500;
    const remPurse =
      summary?.remainingPurseLakhs ?? Math.max(0, cap - fRows.reduce((s, r) => s + r.contractValueLakhs, 0));

    return {
      franchiseId: fid,
      name: meta.name,
      shortName: meta.shortName,
      retainedCount: fRows.length,
      overseasCount: fRows.filter((r) => r.isOverseas).length,
      remainingPurseLakhs: remPurse,
      availableSlots: (season?.maxSquadSize ?? 25) - fRows.length,
      availableOverseasSlots: (season?.maxOverseas ?? 8) - fRows.filter((r) => r.isOverseas).length,
      players: fRows.map((r) => ({
        playerId: r.playerId,
        fullName: r.player.fullName,
        nationality: r.player.nationality,
        isOverseas: r.isOverseas,
        role: r.role,
        retentionStatus: r.retentionStatus,
        acquisitionMethod: r.acquisitionMethod,
        contractValueLakhs: r.contractValueLakhs,
        tradeNotes: r.tradeNotes,
      })),
    };
  });

  res.json({
    seasonId,
    seasonName: season?.name ?? seasonId,
    salaryCapLakhs: season?.salaryCapLakhs ?? 12500,
    totalRetained: rows.length,
    franchises,
  });
});

playersRouter.get('/results/:seasonId', async (req, res) => {
  const seasonId = req.params.seasonId === 'IPL_2025_MEGA' ? 'IPL_2025_MEGA' : 'IPL_2026_MINI';
  const outcomeFilter = typeof req.query.outcome === 'string' ? req.query.outcome.toUpperCase() : '';
  const results = await prisma.auctionResult.findMany({
    where: {
      seasonId,
      ...(outcomeFilter === 'SOLD' || outcomeFilter === 'UNSOLD' ? { outcome: outcomeFilter } : {}),
    },
    include: { player: true },
    orderBy: [{ serialNo: 'asc' }],
  });

  res.json({
    seasonId,
    total: results.length,
    results: results.map((r) => ({
      playerId: r.playerId,
      fullName: r.player.fullName,
      nationality: r.player.nationality,
      isOverseas: r.player.isOverseas,
      role: r.player.primaryRole,
      outcome: r.outcome,
      winningFranchiseId: r.winningFranchiseId,
      basePriceLakhs: r.basePriceLakhs,
      soldPriceLakhs: r.soldPriceLakhs,
      rtmUsed: r.rtmUsed,
      serialNo: r.serialNo,
      lotNo: r.lotNo,
    })),
  });
});

playersRouter.get('/watchlist', requireAuth, async (req: AuthenticatedRequest, res) => {
  const items = await prisma.watchlistItem.findMany({
    where: { userId: req.user!.id },
    select: { playerId: true },
  });
  res.json({ playerIds: items.map((i) => i.playerId) });
});

const toggleWatchlistSchema = z.object({
  playerId: z.string().min(1),
});

playersRouter.post('/watchlist/toggle', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = toggleWatchlistSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid playerId' });
    return;
  }

  const { playerId } = parsed.data;
  const existing = await prisma.watchlistItem.findUnique({
    where: { userId_playerId: { userId: req.user!.id, playerId } },
  });

  if (existing) {
    await prisma.watchlistItem.delete({ where: { id: existing.id } });
    res.json({ watched: false, playerId });
  } else {
    await prisma.watchlistItem.create({
      data: { userId: req.user!.id, playerId },
    });
    res.json({ watched: true, playerId });
  }
});

playersRouter.get('/:id', async (req, res) => {
  const player = await prisma.player.findUnique({
    where: { id: req.params.id },
    include: {
      poolEntries: true,
      retentions: true,
      transactions: true,
      auctionResults: true,
      statistics: true,
    },
  });
  if (!player) {
    res.status(404).json({ error: 'Player not found' });
    return;
  }
  res.json({ player });
});
