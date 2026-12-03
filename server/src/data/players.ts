import { prisma } from '../db.js';
import { FRANCHISE_IDS } from '../../../shared/franchises.js';
import { computePlayerRating } from '../../../shared/ratingEngine.js';
import type {
  AuctionHistoryEntry,
  BowlingStyleGroup,
  CompetitionStatsBlock,
  FranchiseId,
  HistoricalOutcomeInfo,
  PlayerCareerStats,
  PlayerCategory,
  PlayerDataProvenance,
  PlayerRecentFormSummary,
  PlayerRecord,
  PlayerRole,
  PlayerSeasonStats,
  SeasonValidationReport,
  SimulationExperienceMode,
  VerifiedDataTier,
} from '../../../shared/types.js';

export const emptyCareerStats = (): PlayerCareerStats => ({
  matches: null,
  innings: null,
  runs: null,
  highestScore: null,
  battingAvg: null,
  strikeRate: null,
  fifties: null,
  hundreds: null,
  fours: null,
  sixes: null,
  wickets: null,
  economy: null,
  bowlingAvg: null,
  bowlingStrikeRate: null,
  bestBowling: null,
  fiveWickets: null,
  catches: null,
  stumpings: null,
});

export function hydratePoolEntryToPlayerRecord(
  entry: {
    seasonId: string;
    serialNo: number;
    setNo: number;
    setCode: string;
    setCategory: string;
    ageAtAuction: number | null;
    reservePriceLakhs: number;
    isCapped: boolean;
    isOverseas: boolean;
    previousSeason: string | null;
    previousTeam: string | null;
    previousSeasonMatches: number | null;
    previousTeamsJson: string;
    rtmEligibleTeam: string | null;
    estimatedValueLakhs: number;
    dataSource: string;
    verificationStatus: string;
    player: {
      id: string;
      slug: string;
      fullName: string;
      displayName: string;
      firstName: string;
      surname: string;
      dateOfBirth: string | null;
      nationality: string;
      countryCode: string | null;
      stateAssociation: string | null;
      isOverseas: boolean;
      primaryRole: string;
      secondaryRole: string | null;
      bowlingGroup: string;
      battingStyle: string | null;
      bowlingStyle: string | null;
      specialistCategory: string | null;
      testCaps: number | null;
      odiCaps: number | null;
      t20iCaps: number | null;
      iplCaps: number | null;
      careerStatsJson: string;
      strengthsJson: string;
      weaknessesJson: string;
      imageUrl: string | null;
      auctionResults?: Array<{
        seasonId: string;
        winningFranchiseId: string | null;
        outcome: string;
        basePriceLakhs: number;
        soldPriceLakhs: number | null;
        rtmUsed: boolean;
        lotNo: number | null;
      }>;
    };
  },
  simulationMode: SimulationExperienceMode = 'CUSTOM_SIMULATION'
): PlayerRecord {
  const p = entry.player;
  const parsedRaw = JSON.parse(p.careerStatsJson) as Partial<PlayerCareerStats> & {
    verifiedAt?: string;
    snapshots?: Record<
      'IPL_2025_MEGA' | 'IPL_2026_MINI' | 'LATEST',
      {
        iplCareer: CompetitionStatsBlock | null;
        t20iStats: CompetitionStatsBlock | null;
        domesticT20Stats: CompetitionStatsBlock | null;
        recentForm: PlayerRecentFormSummary | null;
      }
    >;
  };

  // Enforce strict historical auction date cutoffs:
  // - IPL 2025 Mega: always strictly pre-Nov 24, 2024 in Historical Replay OR 2025 mode
  // - IPL 2026 Mini: pre-Dec 16, 2025 in Historical Replay; Latest verified stats in Current Custom Simulation
  const snapshotKey: 'IPL_2025_MEGA' | 'IPL_2026_MINI' | 'LATEST' =
    entry.seasonId === 'IPL_2025_MEGA'
      ? 'IPL_2025_MEGA'
      : simulationMode === 'HISTORICAL_REPLAY'
        ? 'IPL_2026_MINI'
        : 'LATEST';

  const cutoffDate =
    snapshotKey === 'IPL_2025_MEGA'
      ? '2024-11-24'
      : snapshotKey === 'IPL_2026_MINI'
        ? '2025-12-16'
        : '2026-05-31';

  const snap = parsedRaw.snapshots?.[snapshotKey];
  const iplCareerSource = snap ? snap.iplCareer : parsedRaw;
  const careerStats: PlayerCareerStats = {
    ...emptyCareerStats(),
    ...(iplCareerSource ?? {}),
  };

  const t20iStats: CompetitionStatsBlock | null = snap?.t20iStats ?? null;
  const domesticT20Stats: CompetitionStatsBlock | null = snap?.domesticT20Stats ?? null;
  const recentForm: PlayerRecentFormSummary | null = snap?.recentForm ?? null;

  const role = p.primaryRole as PlayerRole;
  const rating = computePlayerRating({
    role,
    isCapped: entry.isCapped,
    seasonCutoffDate: cutoffDate,
    iplStats: careerStats,
    t20iStats,
    domesticT20Stats,
    recentForm,
    iplCaps: p.iplCaps,
    t20iCaps: p.t20iCaps,
    ageAtAuction: entry.ageAtAuction,
  });

  const coverages: string[] = [];
  if (careerStats.matches) coverages.push('IPL Career');
  if (t20iStats?.matches) coverages.push("Men's T20I");
  if (domesticT20Stats?.matches) coverages.push(domesticT20Stats.competitionLabel);

  const verificationTier: VerifiedDataTier =
    coverages.length > 0 && ((careerStats.matches ?? 0) >= 5 || (t20iStats?.matches ?? 0) >= 5 || (domesticT20Stats?.matches ?? 0) >= 5)
      ? 'VERIFIED'
      : coverages.length > 0 || p.iplCaps !== null || p.t20iCaps !== null
        ? 'PARTIAL'
        : 'UNAVAILABLE';

  const provenance: PlayerDataProvenance = {
    sourceName:
      coverages.length > 0
        ? `Cricsheet ODC-By Match Archives & ${entry.dataSource}`
        : entry.dataSource,
    sourceUrl:
      coverages.length > 0
        ? 'https://cricsheet.org/downloads/'
        : entry.seasonId === 'IPL_2026_MINI'
          ? 'https://www.iplt20.com/news/article/tata-ipl-2026-player-auction-list-announced'
          : 'https://www.iplt20.com/news/article/tata-ipl-2025-player-auction-list-announced',
    lastVerifiedDate: (parsedRaw.verifiedAt ?? '2026-12-02').slice(0, 10),
    competitionCoverage: coverages.length > 0 ? coverages.join(', ') : 'Official Auction Registry Only',
    seasonCutoff: cutoffDate,
    verificationTier,
  };

  const results = p.auctionResults ?? [];
  const currentResult = results.find((r) => r.seasonId === entry.seasonId) ?? null;

  const auctionHistory: AuctionHistoryEntry[] = results.map((r) => ({
    season: r.seasonId.includes('2026') ? 2026 : 2025,
    basePriceLakhs: r.basePriceLakhs,
    soldPriceLakhs: r.soldPriceLakhs,
    team: r.winningFranchiseId,
    status: r.outcome as 'SOLD' | 'UNSOLD',
    rtmUsed: r.rtmUsed,
  }));

  const historicalOutcome: HistoricalOutcomeInfo | null = currentResult
    ? {
        outcome: currentResult.outcome as 'SOLD' | 'UNSOLD',
        winningFranchiseId: (currentResult.winningFranchiseId as FranchiseId | null) ?? null,
        soldPriceLakhs: currentResult.soldPriceLakhs,
        rtmUsed: currentResult.rtmUsed,
        lotNo: currentResult.lotNo,
      }
    : null;

  const recentStats: PlayerSeasonStats | null =
    entry.previousTeam || entry.previousSeasonMatches !== null
      ? {
          seasonLabel: entry.previousSeason ?? (entry.seasonId.includes('2026') ? 'IPL 2025' : 'IPL 2024'),
          team: entry.previousTeam,
          matches: entry.previousSeasonMatches,
          runs: null,
          strikeRate: null,
          wickets: null,
          economy: null,
        }
      : null;

  return {
    id: p.id,
    slug: p.slug,
    fullName: p.fullName,
    displayName: p.displayName,
    firstName: p.firstName,
    surname: p.surname,
    dateOfBirth: p.dateOfBirth,
    nationality: p.nationality,
    countryCode: p.countryCode,
    stateAssociation: p.stateAssociation,
    isOverseas: entry.isOverseas,
    isCapped: entry.isCapped,
    ageAtAuction: entry.ageAtAuction,
    role: p.primaryRole as PlayerRole,
    secondaryRole: p.secondaryRole,
    bowlingGroup: p.bowlingGroup as BowlingStyleGroup,
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle,
    specialistCategory: p.specialistCategory,
    testCaps: p.testCaps,
    odiCaps: p.odiCaps,
    t20iCaps: p.t20iCaps,
    iplCaps: p.iplCaps,
    category: entry.setCategory as PlayerCategory,
    season: entry.seasonId,
    serialNo: entry.serialNo,
    setNo: entry.setNo,
    setCode: entry.setCode,
    basePriceLakhs: entry.reservePriceLakhs,
    rtmEligibleTeam: (entry.rtmEligibleTeam as FranchiseId | null) ?? null,
    careerStats,
    t20iStats,
    domesticT20Stats,
    recentStats,
    recentForm,
    rating,
    provenance,
    previousTeams: JSON.parse(entry.previousTeamsJson) as string[],
    auctionHistory,
    historicalOutcome,
    strengths: JSON.parse(p.strengthsJson) as string[],
    weaknesses: JSON.parse(p.weaknessesJson) as string[],
    estimatedValueLakhs: entry.estimatedValueLakhs,
    dataSource: entry.dataSource,
    verificationStatus: entry.verificationStatus as PlayerRecord['verificationStatus'],
    imageUrl: p.imageUrl,
  };
}

export async function loadSeasonPoolPlayers(
  seasonMode: string,
  simulationMode: SimulationExperienceMode = 'CUSTOM_SIMULATION'
): Promise<PlayerRecord[]> {
  const seasonId = seasonMode === 'CUSTOM' ? 'IPL_2026_MINI' : seasonMode;
  const entries = await prisma.auctionPlayerPool.findMany({
    where: { seasonId },
    include: {
      player: {
        include: {
          auctionResults: true,
        },
      },
    },
    orderBy: [{ serialNo: 'asc' }],
  });

  // Safety filter: strictly exclude any player retained in this season
  const retentions = await prisma.franchiseRetention.findMany({
    where: { seasonId },
    select: { playerId: true },
  });
  const retainedIds = new Set(retentions.map((r) => r.playerId));

  return entries
    .filter((e) => !retainedIds.has(e.playerId))
    .map((e) => hydratePoolEntryToPlayerRecord(e, simulationMode));
}

export async function validateSeasonDatabase(seasonId: 'IPL_2026_MINI' | 'IPL_2025_MEGA'): Promise<SeasonValidationReport> {
  const season = await prisma.auctionSeason.findUnique({ where: { id: seasonId } });
  const poolEntries = await prisma.auctionPlayerPool.findMany({
    where: { seasonId },
    include: { player: true },
  });
  const retentions = await prisma.franchiseRetention.findMany({
    where: { seasonId },
  });
  const releasedCount = await prisma.playerTransaction.count({
    where: { seasonId, transactionType: 'RELEASED' },
  });
  const results = await prisma.auctionResult.findMany({
    where: { seasonId },
  });

  const poolPlayerIds = poolEntries.map((e) => e.playerId);
  const dupCount = poolPlayerIds.length - new Set(poolPlayerIds).size;
  const retainedIdSet = new Set(retentions.map((r) => r.playerId));
  const overlapCount = poolPlayerIds.filter((id) => retainedIdSet.has(id)).length;

  const indianInPool = poolEntries.filter((e) => !e.isOverseas).length;
  const overseasInPool = poolEntries.filter((e) => e.isOverseas).length;
  const cappedInPool = poolEntries.filter((e) => e.isCapped).length;
  const uncappedInPool = poolEntries.filter((e) => !e.isCapped).length;

  const seasonConfig = season ? (JSON.parse(season.configJson) as {
    franchiseSummaries?: Record<string, { remainingPurseLakhs: number }>;
  }) : {};

  let totalRemainingPurseLakhs = 0;
  let totalAvailableSlots = 0;
  let totalAvailableOverseasSlots = 0;

  const franchiseChecks = FRANCHISE_IDS.map((fid) => {
    const fRet = retentions.filter((r) => r.franchiseId === fid);
    const fOv = fRet.filter((r) => r.isOverseas).length;
    const maxSquad = season?.maxSquadSize ?? 25;
    const maxOv = season?.maxOverseas ?? 8;
    const cap = season?.salaryCapLakhs ?? (seasonId === 'IPL_2026_MINI' ? 12500 : 12000);
    const officialRem = seasonConfig.franchiseSummaries?.[fid]?.remainingPurseLakhs;
    const remPurse =
      officialRem ?? Math.max(0, cap - fRet.reduce((s, r) => s + r.contractValueLakhs, 0));

    const availSlots = maxSquad - fRet.length;
    const availOv = maxOv - fOv;
    totalRemainingPurseLakhs += remPurse;
    totalAvailableSlots += availSlots;
    totalAvailableOverseasSlots += availOv;

    return {
      franchiseId: fid,
      retainedCount: fRet.length,
      overseasRetained: fOv,
      remainingPurseLakhs: remPurse,
      availableSlots: availSlots,
      availableOverseasSlots: availOv,
    };
  });

  const discrepancies: string[] = [];
  if (dupCount > 0) discrepancies.push(`${dupCount} duplicate player IDs found in pool`);
  if (overlapCount > 0) discrepancies.push(`${overlapCount} retained players found inside auction pool`);

  if (seasonId === 'IPL_2026_MINI') {
    if (retentions.length !== 173) discrepancies.push(`Retained count is ${retentions.length}, expected 173`);
    if (totalAvailableSlots !== 77) discrepancies.push(`Available slots is ${totalAvailableSlots}, expected 77`);
    if (totalRemainingPurseLakhs !== 23755) discrepancies.push(`Remaining purse is ${totalRemainingPurseLakhs}L, expected 23755L (₹237.55 Cr)`);
    if (totalAvailableOverseasSlots !== 31) discrepancies.push(`Available overseas slots is ${totalAvailableOverseasSlots}, expected 31`);
    if (poolEntries.length !== 369 && poolEntries.length !== 350) {
      discrepancies.push(`Unexpected 2026 pool count: ${poolEntries.length}`);
    } else if (poolEntries.length === 369) {
      discrepancies.push(
        'Official BCCI 9.12.25 PDF includes all 350 Dec 8 shortlist entries plus 19 official Dec 9 additions (369 total; 251 India, 118 Overseas).'
      );
    }
  } else {
    if (retentions.length !== 46) discrepancies.push(`2025 retained count is ${retentions.length}, expected 46`);
    if (poolEntries.length !== 577) discrepancies.push(`2025 pool count is ${poolEntries.length}, expected 577`);
  }

  const hardFailures = discrepancies.filter((d) => !d.startsWith('Official BCCI 9.12.25 PDF'));

  return {
    seasonId,
    poolCount: poolEntries.length,
    indianInPool,
    overseasInPool,
    cappedInPool,
    uncappedInPool,
    retainedCount: retentions.length,
    tradedInCount: retentions.filter((r) => r.retentionStatus === 'TRADED_IN').length,
    releasedCount,
    soldResultsCount: results.filter((r) => r.outcome === 'SOLD').length,
    unsoldResultsCount: results.filter((r) => r.outcome === 'UNSOLD').length,
    totalRemainingPurseLakhs,
    totalAvailableSlots,
    totalAvailableOverseasSlots,
    duplicateIdsCount: dupCount,
    retainedInPoolOverlapCount: overlapCount,
    franchiseChecks,
    discrepancies,
    passed: hardFailures.length === 0,
  };
}
