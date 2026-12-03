import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../db.js';
import { FRANCHISE_LIST } from '../../../shared/franchises.js';
import { getPresetConfig } from '../../../shared/rules.js';
import { emptyCareerStats } from './players.js';
import { syncVerifiedStatsToDatabase } from './syncVerifiedStats.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface OfficialDatasetFile {
  seasonId: 'IPL_2026_MINI' | 'IPL_2025_MEGA';
  generatedAt: string;
  pool: Array<{
    slug: string;
    fullName: string;
    displayName: string;
    firstName: string;
    surname: string;
    dateOfBirth: string | null;
    nationality: string;
    stateAssociation: string | null;
    isOverseas: boolean;
    isCapped: boolean;
    ageAtAuction: number | null;
    role: string;
    bowlingGroup: string;
    battingHand: string | null;
    bowlingStyle: string | null;
    testCaps: number | null;
    odiCaps: number | null;
    t20iCaps: number | null;
    iplCaps: number | null;
    serialNo: number;
    setNo: number;
    setCode: string;
    setCategory: string;
    basePriceLakhs: number;
    previousTeam: string | null;
    previousSeasonMatches: number | null;
    previousTeams: string[];
    rtmEligibleTeam: string | null;
    careerStats: Record<string, unknown> | null;
    estimatedValueLakhs: number;
    historicalOutcome: {
      outcome: 'SOLD' | 'UNSOLD';
      winningFranchiseId: string | null;
      soldPriceLakhs: number | null;
      rtmUsed: boolean;
      lotNo: number | null;
    };
  }>;
  retentions: Array<{
    franchiseId: string;
    slug: string;
    fullName: string;
    firstName: string;
    surname: string;
    nationality: string;
    isOverseas: boolean;
    role: string;
    bowlingGroup: string;
    batHand: string | null;
    bowlStyle: string | null;
    dob: string | null;
    stateAssoc: string | null;
    testCaps: number | null;
    odiCaps: number | null;
    t20Caps: number | null;
    iplCaps: number | null;
    careerStats: Record<string, unknown> | null;
    retentionStatus: 'RETAINED' | 'TRADED_IN';
    acquisitionMethod: 'RETENTION' | 'TRADE';
    contractValueLakhs: number;
    tradeNotes: string | null;
  }>;
  released?: Array<{
    fromFranchiseId: string;
    slug: string;
    fullName: string;
    firstName: string;
    surname: string;
    nationality: string;
    isOverseas: boolean;
    role: string;
    bowlingGroup: string;
    batHand: string | null;
    bowlStyle: string | null;
    dob: string | null;
    stateAssoc: string | null;
    testCaps: number | null;
    odiCaps: number | null;
    t20Caps: number | null;
    iplCaps: number | null;
    careerStats: Record<string, unknown> | null;
    deductionLakhs: number;
  }>;
  franchiseSummaries: Record<
    string,
    {
      retainedCount: number;
      overseasCount: number;
      totalSpentLakhs: number;
      totalDeductionLakhs: number;
      remainingPurseLakhs: number;
    }
  >;
}

function loadOfficialJson(filename: string): OfficialDatasetFile {
  const candidates = [
    path.resolve(__dirname, 'official', filename),
    path.resolve(__dirname, '../../../src/data/official', filename),
    path.resolve(process.cwd(), 'src/data/official', filename),
    path.resolve(process.cwd(), 'server/src/data/official', filename),
  ];
  const file = candidates.find((p) => fs.existsSync(p));
  if (!file) {
    throw new Error(`Official dataset file not found: ${filename}`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')) as OfficialDatasetFile;
}

function deriveStrengths(role: string, bowlGroup: string, iplCaps: number | null, isCapped: boolean): string[] {
  const out: string[] = [];
  if (isCapped) out.push('Capped international/senior level experience');
  else out.push('Uncapped domestic prospect');
  if (iplCaps && iplCaps >= 50) out.push(`Proven IPL veteran (${iplCaps} IPL caps)`);
  if (role === 'WICKETKEEPER') out.push('Specialist wicketkeeping option');
  if (role === 'ALL_ROUNDER') out.push('Dual-skill squad balance');
  if (bowlGroup === 'PACE') out.push('Pace bowling option');
  if (bowlGroup === 'SPIN') out.push('Spin bowling option');
  return out.slice(0, 3);
}

function deriveWeaknesses(isOverseas: boolean, age: number | null, iplCaps: number | null): string[] {
  const out: string[] = [];
  if (isOverseas) out.push('Requires overseas squad slot');
  if (age !== null && age >= 34) out.push('Senior age profile');
  if (!iplCaps || iplCaps === 0) out.push('No prior IPL appearances recorded');
  if (out.length === 0) out.push('Auction competition dependent');
  return out;
}

export async function ensurePlayersSeeded(): Promise<number> {
  // Fast check: skip re-seeding if both 2026 (369) and 2025 (577) pools are already imported
  const [pool26Count, pool25Count, ret26Count] = await Promise.all([
    prisma.auctionPlayerPool.count({ where: { seasonId: 'IPL_2026_MINI' } }),
    prisma.auctionPlayerPool.count({ where: { seasonId: 'IPL_2025_MEGA' } }),
    prisma.franchiseRetention.count({ where: { seasonId: 'IPL_2026_MINI' } }),
  ]);

  if (pool26Count >= 369 && pool25Count >= 577 && ret26Count === 173) {
    await syncVerifiedStatsToDatabase(false);
    return pool26Count + pool25Count;
  }

  const d2026 = loadOfficialJson('ipl_2026.json');
  const d2025 = loadOfficialJson('ipl_2025.json');

  // 1. Seed Franchises
  for (const f of FRANCHISE_LIST) {
    await prisma.franchise.upsert({
      where: { id: f.id },
      update: {
        name: f.name,
        shortName: f.shortName,
        city: f.city,
        primaryColor: f.primaryColor,
        secondaryColor: f.secondaryColor,
        accentColor: f.accentColor,
      },
      create: {
        id: f.id,
        name: f.name,
        shortName: f.shortName,
        city: f.city,
        primaryColor: f.primaryColor,
        secondaryColor: f.secondaryColor,
        accentColor: f.accentColor,
      },
    });
  }

  // 2. Seed AuctionSeasons
  const cfg26 = getPresetConfig('IPL_2026_MINI');
  const cfg25 = getPresetConfig('IPL_2025_MEGA');

  await prisma.auctionSeason.upsert({
    where: { id: 'IPL_2026_MINI' },
    update: {
      name: 'TATA IPL 2026 Mini Auction',
      auctionType: 'MINI',
      auctionDate: '2025-12-16',
      venue: 'Abu Dhabi, UAE',
      salaryCapLakhs: 12500,
      rtmEnabled: false,
      configJson: JSON.stringify({ ...cfg26, franchiseSummaries: d2026.franchiseSummaries }),
    },
    create: {
      id: 'IPL_2026_MINI',
      name: 'TATA IPL 2026 Mini Auction',
      auctionType: 'MINI',
      auctionDate: '2025-12-16',
      venue: 'Abu Dhabi, UAE',
      salaryCapLakhs: 12500,
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      rtmEnabled: false,
      configJson: JSON.stringify({ ...cfg26, franchiseSummaries: d2026.franchiseSummaries }),
    },
  });

  await prisma.auctionSeason.upsert({
    where: { id: 'IPL_2025_MEGA' },
    update: {
      name: 'TATA IPL 2025 Mega Auction',
      auctionType: 'MEGA',
      auctionDate: '2024-11-24',
      venue: 'Jeddah, Saudi Arabia',
      salaryCapLakhs: 12000,
      rtmEnabled: true,
      configJson: JSON.stringify({ ...cfg25, franchiseSummaries: d2025.franchiseSummaries }),
    },
    create: {
      id: 'IPL_2025_MEGA',
      name: 'TATA IPL 2025 Mega Auction',
      auctionType: 'MEGA',
      auctionDate: '2024-11-24',
      venue: 'Jeddah, Saudi Arabia',
      salaryCapLakhs: 12000,
      minSquadSize: 18,
      maxSquadSize: 25,
      maxOverseas: 8,
      rtmEnabled: true,
      configJson: JSON.stringify({ ...cfg25, franchiseSummaries: d2025.franchiseSummaries }),
    },
  });

  // 3. Seed unique Player identities across both seasons + retentions + releases
  const playerMap = new Map<
    string,
    {
      slug: string;
      fullName: string;
      displayName: string;
      firstName: string;
      surname: string;
      dateOfBirth: string | null;
      nationality: string;
      stateAssociation: string | null;
      isOverseas: boolean;
      primaryRole: string;
      bowlingGroup: string;
      battingHand: string | null;
      bowlingStyle: string | null;
      testCaps: number | null;
      odiCaps: number | null;
      t20iCaps: number | null;
      iplCaps: number | null;
      careerStats: Record<string, unknown> | null;
      isCapped: boolean;
      ageAtAuction: number | null;
    }
  >();

  const collectPlayer = (rec: {
    slug: string;
    fullName: string;
    firstName: string;
    surname: string;
    dateOfBirth?: string | null;
    dob?: string | null;
    nationality: string;
    stateAssociation?: string | null;
    stateAssoc?: string | null;
    isOverseas: boolean;
    role: string;
    bowlingGroup: string;
    battingHand?: string | null;
    batHand?: string | null;
    bowlingStyle?: string | null;
    bowlStyle?: string | null;
    testCaps: number | null;
    odiCaps: number | null;
    t20iCaps?: number | null;
    t20Caps?: number | null;
    iplCaps: number | null;
    careerStats: Record<string, unknown> | null;
    isCapped?: boolean;
    ageAtAuction?: number | null;
  }) => {
    const existing = playerMap.get(rec.slug);
    const dob = rec.dateOfBirth ?? rec.dob ?? existing?.dateOfBirth ?? null;
    const state = rec.stateAssociation ?? rec.stateAssoc ?? existing?.stateAssociation ?? null;
    const batHand = rec.battingHand ?? rec.batHand ?? existing?.battingHand ?? null;
    const bowlStyle = rec.bowlingStyle ?? rec.bowlStyle ?? existing?.bowlingStyle ?? null;
    const t20 = rec.t20iCaps ?? rec.t20Caps ?? existing?.t20iCaps ?? null;

    playerMap.set(rec.slug, {
      slug: rec.slug,
      fullName: rec.fullName,
      displayName: rec.fullName,
      firstName: rec.firstName,
      surname: rec.surname,
      dateOfBirth: dob,
      nationality: rec.nationality !== 'Overseas' ? rec.nationality : existing?.nationality ?? 'Overseas',
      stateAssociation: state,
      isOverseas: rec.isOverseas,
      primaryRole: rec.role,
      bowlingGroup: rec.bowlingGroup,
      battingHand: batHand,
      bowlingStyle: bowlStyle,
      testCaps: rec.testCaps ?? existing?.testCaps ?? null,
      odiCaps: rec.odiCaps ?? existing?.odiCaps ?? null,
      t20iCaps: t20,
      iplCaps: rec.iplCaps ?? existing?.iplCaps ?? null,
      careerStats: rec.careerStats ?? existing?.careerStats ?? null,
      isCapped: rec.isCapped ?? existing?.isCapped ?? true,
      ageAtAuction: rec.ageAtAuction ?? existing?.ageAtAuction ?? null,
    });
  };

  for (const p of d2025.pool) collectPlayer(p);
  for (const p of d2026.pool) collectPlayer(p);
  for (const r of d2025.retentions) collectPlayer(r);
  for (const r of d2026.retentions) collectPlayer(r);
  for (const r of d2026.released ?? []) collectPlayer(r);

  // Batch into transaction for sub-second SQLite seeding
  const slugToId = new Map<string, string>();
  const existingPlayers = await prisma.player.findMany({ select: { id: true, slug: true } });
  for (const ep of existingPlayers) slugToId.set(ep.slug, ep.id);

  await prisma.$transaction(async (tx) => {
    for (const p of playerMap.values()) {
      const mergedStats = {
        ...emptyCareerStats(),
        matches: p.iplCaps ?? null,
        ...(p.careerStats ?? {}),
      };
      const batLabel =
        p.battingHand === 'LHB' ? 'Left-hand bat' : p.battingHand === 'RHB' ? 'Right-hand bat' : null;
      const strengths = deriveStrengths(p.primaryRole, p.bowlingGroup, p.iplCaps, p.isCapped);
      const weaknesses = deriveWeaknesses(p.isOverseas, p.ageAtAuction, p.iplCaps);

      if (slugToId.has(p.slug)) {
        await tx.player.update({
          where: { id: slugToId.get(p.slug)! },
          data: {
            fullName: p.fullName,
            displayName: p.displayName,
            dateOfBirth: p.dateOfBirth,
            nationality: p.nationality,
            stateAssociation: p.stateAssociation,
            isOverseas: p.isOverseas,
            primaryRole: p.primaryRole,
            bowlingGroup: p.bowlingGroup,
            battingStyle: batLabel,
            bowlingStyle: p.bowlingStyle,
            battingHand: p.battingHand,
            wicketkeepingAbility: p.primaryRole === 'WICKETKEEPER',
            testCaps: p.testCaps,
            odiCaps: p.odiCaps,
            t20iCaps: p.t20iCaps,
            iplCaps: p.iplCaps,
            careerStatsJson: JSON.stringify(mergedStats),
            strengthsJson: JSON.stringify(strengths),
            weaknessesJson: JSON.stringify(weaknesses),
          },
        });
      } else {
        const created = await tx.player.create({
          data: {
            slug: p.slug,
            fullName: p.fullName,
            displayName: p.displayName,
            firstName: p.firstName,
            surname: p.surname,
            dateOfBirth: p.dateOfBirth,
            nationality: p.nationality,
            stateAssociation: p.stateAssociation,
            isOverseas: p.isOverseas,
            primaryRole: p.primaryRole,
            bowlingGroup: p.bowlingGroup,
            battingStyle: batLabel,
            bowlingStyle: p.bowlingStyle,
            battingHand: p.battingHand,
            wicketkeepingAbility: p.primaryRole === 'WICKETKEEPER',
            testCaps: p.testCaps,
            odiCaps: p.odiCaps,
            t20iCaps: p.t20iCaps,
            iplCaps: p.iplCaps,
            careerStatsJson: JSON.stringify(mergedStats),
            strengthsJson: JSON.stringify(strengths),
            weaknessesJson: JSON.stringify(weaknesses),
          },
        });
        slugToId.set(p.slug, created.id);
      }
    }

    // Clear season-scoped tables before clean insert
    await tx.auctionPlayerPool.deleteMany({});
    await tx.franchiseRetention.deleteMany({});
    await tx.auctionResult.deleteMany({});
    await tx.playerTransaction.deleteMany({});
    await tx.dataSource.deleteMany({});

    const importSeasonRecords = async (
      d: OfficialDatasetFile,
      sourceLabel: string,
      prevSeasonLabel: string
    ) => {
      for (const p of d.pool) {
        const playerId = slugToId.get(p.slug)!;
        await tx.auctionPlayerPool.create({
          data: {
            seasonId: d.seasonId,
            playerId,
            serialNo: p.serialNo,
            setNo: p.setNo,
            setCode: p.setCode,
            setCategory: p.setCategory,
            ageAtAuction: p.ageAtAuction,
            reservePriceLakhs: p.basePriceLakhs,
            currency: 'INR',
            isCapped: p.isCapped,
            isOverseas: p.isOverseas,
            previousSeason: prevSeasonLabel,
            previousTeam: p.previousTeam,
            previousSeasonMatches: p.previousSeasonMatches,
            previousTeamsJson: JSON.stringify(p.previousTeams),
            rtmEligibleTeam: p.rtmEligibleTeam,
            registeredStatus: 'AUCTION_REGISTERED',
            estimatedValueLakhs: p.estimatedValueLakhs,
            dataSource: sourceLabel,
            verificationStatus: 'OFFICIAL_IPL_VERIFIED',
          },
        });

        await tx.auctionResult.create({
          data: {
            seasonId: d.seasonId,
            playerId,
            winningFranchiseId: p.historicalOutcome.winningFranchiseId,
            outcome: p.historicalOutcome.outcome,
            basePriceLakhs: p.basePriceLakhs,
            soldPriceLakhs: p.historicalOutcome.soldPriceLakhs,
            rtmUsed: p.historicalOutcome.rtmUsed,
            serialNo: p.serialNo,
            lotNo: p.historicalOutcome.lotNo,
          },
        });

        await tx.playerTransaction.create({
          data: {
            seasonId: d.seasonId,
            playerId,
            toFranchiseId: p.historicalOutcome.winningFranchiseId,
            transactionType: p.historicalOutcome.outcome,
            amountLakhs: p.historicalOutcome.soldPriceLakhs,
            notes: p.historicalOutcome.rtmUsed ? 'Acquired via RTM' : null,
          },
        });
      }

      for (const r of d.retentions) {
        const playerId = slugToId.get(r.slug)!;
        await tx.franchiseRetention.create({
          data: {
            seasonId: d.seasonId,
            franchiseId: r.franchiseId,
            playerId,
            retentionStatus: r.retentionStatus,
            contractValueLakhs: r.contractValueLakhs,
            isOverseas: r.isOverseas,
            role: r.role,
            acquisitionMethod: r.acquisitionMethod,
            tradeNotes: r.tradeNotes,
          },
        });

        await tx.playerTransaction.create({
          data: {
            seasonId: d.seasonId,
            playerId,
            toFranchiseId: r.franchiseId,
            transactionType: r.retentionStatus,
            amountLakhs: r.contractValueLakhs,
            notes: r.tradeNotes,
          },
        });
      }

      for (const rel of d.released ?? []) {
        const playerId = slugToId.get(rel.slug)!;
        await tx.playerTransaction.create({
          data: {
            seasonId: d.seasonId,
            playerId,
            fromFranchiseId: rel.fromFranchiseId,
            transactionType: 'RELEASED',
            amountLakhs: rel.deductionLakhs,
          },
        });
      }
    };

    await importSeasonRecords(
      d2026,
      'Official BCCI/IPL 2026 Auction List (9.12.25 PDF) & iplt20.com/auction/2026/sold',
      'IPL 2025'
    );
    await importSeasonRecords(
      d2025,
      'Official BCCI/IPL 2025 Auction List (Nov 19 PDF) & iplt20.com/auction/2025/sold',
      'IPL 2024'
    );

    // Record DataSource provenance
    await tx.dataSource.createMany({
      data: [
        {
          seasonId: 'IPL_2026_MINI',
          sourceName: 'TATA IPL 2026 Official Auction List PDF (Updated 9.12.25)',
          sourceUrl: 'https://www.iplt20.com/cms/files/jot2qw8s50z1/6I7aEzrceYYpeUVi2qZm3/ce1814c9d6d5b2a8e112f45202804884/TATA-IPL-2026-Auction-List-8.12.25.pdf',
          retrievedAt: d2026.generatedAt,
          recordCount: d2026.pool.length,
          verificationStatus: 'OFFICIAL_IPL_VERIFIED',
          notes: '350 initial shortlist + 19 Dec 9 addendum = 369 official auction entries',
        },
        {
          seasonId: 'IPL_2026_MINI',
          sourceName: 'TATA IPL 2026 Playing Squad / Retentions (15.11.2025)',
          sourceUrl: 'https://www.iplt20.com/news/article/tata-ipl-2026-player-retentions-announced',
          retrievedAt: d2026.generatedAt,
          recordCount: d2026.retentions.length,
          verificationStatus: 'OFFICIAL_IPL_VERIFIED',
          notes: '173 retained/traded players across 10 franchises, ₹237.55 Cr remaining purse',
        },
        {
          seasonId: 'IPL_2026_MINI',
          sourceName: 'TATA IPL 2026 Sold Results',
          sourceUrl: 'https://www.iplt20.com/auction/2026/sold',
          retrievedAt: d2026.generatedAt,
          recordCount: d2026.pool.filter((p) => p.historicalOutcome.outcome === 'SOLD').length,
          verificationStatus: 'OFFICIAL_IPL_VERIFIED',
        },
        {
          seasonId: 'IPL_2025_MEGA',
          sourceName: 'TATA IPL 2025 Official Auction List (Nov 19, 2024)',
          sourceUrl: 'https://www.iplt20.com/news/article/tata-ipl-2025-player-auction-list-announced',
          retrievedAt: d2025.generatedAt,
          recordCount: d2025.pool.length,
          verificationStatus: 'OFFICIAL_IPL_VERIFIED',
        },
        {
          seasonId: 'IPL_2025_MEGA',
          sourceName: 'TATA IPL 2025 Retained Players (Oct 31, 2024)',
          sourceUrl: 'https://www.iplt20.com/news/article/tata-ipl-2025-player-retentions-list-announced',
          retrievedAt: d2025.generatedAt,
          recordCount: d2025.retentions.length,
          verificationStatus: 'OFFICIAL_IPL_VERIFIED',
        },
        {
          seasonId: 'IPL_2025_MEGA',
          sourceName: 'TATA IPL 2025 Sold Results',
          sourceUrl: 'https://www.iplt20.com/auction/2025/sold',
          retrievedAt: d2025.generatedAt,
          recordCount: d2025.pool.filter((p) => p.historicalOutcome.outcome === 'SOLD').length,
          verificationStatus: 'OFFICIAL_IPL_VERIFIED',
        },
      ],
    });
  });

  await syncVerifiedStatsToDatabase(true);
  return d2026.pool.length + d2025.pool.length;
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url.toLowerCase().endsWith(process.argv[1].replace(/\\/g, '/').toLowerCase());

if (isDirectRun) {
  ensurePlayersSeeded()
    .then((count) => {
      console.log(`Seeded ${count} official IPL auction pool records across 2025 & 2026.`);
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
