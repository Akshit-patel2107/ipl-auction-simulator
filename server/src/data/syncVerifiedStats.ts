import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { prisma } from '../db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface StatsSnapshotEntry {
  iplCareer: Record<string, unknown> | null;
  t20iStats: Record<string, unknown> | null;
  domesticT20Stats: Record<string, unknown> | null;
  recentForm: Record<string, unknown> | null;
}

interface VerifiedStatsFile {
  generatedAt: string;
  sourceName: string;
  sourceUrl: string;
  coverageSummary: Record<string, number>;
  players: Record<
    string,
    {
      cricsheetId: string;
      cricsheetName: string;
      snapshots: {
        IPL_2025_MEGA: StatsSnapshotEntry;
        IPL_2026_MINI: StatsSnapshotEntry;
        LATEST: StatsSnapshotEntry;
      };
    }
  >;
}

interface VerifiedPhotosFile {
  generatedAt: string;
  count: number;
  photos: Record<string, { imageUrl: string; sourceUrl: string }>;
}

function resolveOfficialFile(filename: string): string | null {
  const candidates = [
    path.resolve(__dirname, 'official', filename),
    path.resolve(__dirname, '../../../src/data/official', filename),
    path.resolve(process.cwd(), 'src/data/official', filename),
    path.resolve(process.cwd(), 'server/src/data/official', filename),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

export async function syncVerifiedStatsToDatabase(force = false): Promise<{ updatedPlayers: number; statsRows: number; photosUpdated: number }> {
  const existingStatsCount = await prisma.playerStatistic.count();
  if (!force && existingStatsCount > 100) {
    return { updatedPlayers: 0, statsRows: existingStatsCount, photosUpdated: 0 };
  }

  const statsPath = resolveOfficialFile('verified_player_stats.json');
  const photosPath = resolveOfficialFile('verified_photos.json');
  if (!statsPath) {
    console.warn('verified_player_stats.json not found; skipping verified stat sync.');
    return { updatedPlayers: 0, statsRows: 0, photosUpdated: 0 };
  }

  const statsFile = JSON.parse(fs.readFileSync(statsPath, 'utf8')) as VerifiedStatsFile;
  const photosFile = photosPath
    ? (JSON.parse(fs.readFileSync(photosPath, 'utf8')) as VerifiedPhotosFile)
    : { generatedAt: new Date().toISOString(), count: 0, photos: {} };

  const allDbPlayers = await prisma.player.findMany({
    select: { id: true, slug: true, careerStatsJson: true, imageUrl: true },
  });

  let updatedPlayers = 0;
  let photosUpdated = 0;
  let statsRows = 0;

  await prisma.$transaction(async (tx) => {
    await tx.playerStatistic.deleteMany({});

    for (const p of allDbPlayers) {
      const verified = statsFile.players[p.slug];
      const photo = photosFile.photos[p.slug];

      let nextCareerJson: string | undefined;
      if (verified) {
        const latestIpl = verified.snapshots.LATEST.iplCareer;
        const flatCareer = latestIpl
          ? {
              matches: latestIpl.matches ?? null,
              innings: latestIpl.innings ?? null,
              runs: latestIpl.runs ?? null,
              highestScore: latestIpl.highestScore ?? null,
              battingAvg: latestIpl.battingAvg ?? null,
              strikeRate: latestIpl.strikeRate ?? null,
              fifties: latestIpl.fifties ?? null,
              hundreds: latestIpl.hundreds ?? null,
              fours: latestIpl.fours ?? null,
              sixes: latestIpl.sixes ?? null,
              wickets: latestIpl.wickets ?? null,
              economy: latestIpl.economy ?? null,
              bowlingAvg: latestIpl.bowlingAvg ?? null,
              bowlingStrikeRate: latestIpl.bowlingStrikeRate ?? null,
              bestBowling: latestIpl.bestBowling ?? null,
              fiveWickets: latestIpl.fiveWickets ?? null,
              catches: latestIpl.catches ?? null,
              stumpings: latestIpl.stumpings ?? null,
            }
          : JSON.parse(p.careerStatsJson);

        nextCareerJson = JSON.stringify({
          ...flatCareer,
          cricsheetId: verified.cricsheetId,
          verifiedAt: statsFile.generatedAt,
          snapshots: verified.snapshots,
        });

        const blocks: Array<[string, Record<string, unknown> | null]> = [
          ['IPL_CAREER', verified.snapshots.LATEST.iplCareer],
          ['T20I_CAREER', verified.snapshots.LATEST.t20iStats],
          ['DOMESTIC_T20', verified.snapshots.LATEST.domesticT20Stats],
        ];

        for (const [label, block] of blocks) {
          if (!block || !(block.matches as number)) continue;
          await tx.playerStatistic.create({
            data: {
              playerId: p.id,
              seasonLabel: label,
              team: (block.competitionLabel as string) ?? label,
              matches: (block.matches as number) ?? null,
              innings: (block.innings as number) ?? null,
              runs: (block.runs as number) ?? null,
              battingAvg: (block.battingAvg as number) ?? null,
              strikeRate: (block.strikeRate as number) ?? null,
              highestScore: (block.highestScore as string) ?? null,
              hundreds: (block.hundreds as number) ?? null,
              fifties: (block.fifties as number) ?? null,
              fours: (block.fours as number) ?? null,
              sixes: (block.sixes as number) ?? null,
              wickets: (block.wickets as number) ?? null,
              bowlingAvg: (block.bowlingAvg as number) ?? null,
              economy: (block.economy as number) ?? null,
              bowlingStrikeRate: (block.bowlingStrikeRate as number) ?? null,
              bestBowling: (block.bestBowling as string) ?? null,
              fiveWickets: (block.fiveWickets as number) ?? null,
              catches: (block.catches as number) ?? null,
              stumpings: (block.stumpings as number) ?? null,
              sourceUrl: statsFile.sourceUrl,
            },
          });
          statsRows++;
        }
      }

      const nextImg = photo?.imageUrl ?? p.imageUrl ?? null;
      if (nextCareerJson || nextImg !== p.imageUrl) {
        await tx.player.update({
          where: { id: p.id },
          data: {
            ...(nextCareerJson ? { careerStatsJson: nextCareerJson } : {}),
            ...(nextImg !== p.imageUrl ? { imageUrl: nextImg } : {}),
          },
        });
        if (nextCareerJson) updatedPlayers++;
        if (photo?.imageUrl) photosUpdated++;
      }
    }

    // Ensure DataSource attribution entries exist cleanly for Cricsheet + Wikipedia
    for (const seasonId of ['IPL_2026_MINI', 'IPL_2025_MEGA']) {
      await tx.dataSource.deleteMany({
        where: {
          seasonId,
          sourceName: { in: [statsFile.sourceName, 'Wikimedia / Wikipedia Verified Cricketer Portraits'] },
        },
      });
      await tx.dataSource.createMany({
        data: [
          {
            seasonId,
            sourceName: statsFile.sourceName,
            sourceUrl: statsFile.sourceUrl,
            retrievedAt: statsFile.generatedAt,
            recordCount: statsFile.coverageSummary.matchedCount ?? 0,
            verificationStatus: 'VERIFIED',
            notes: 'Ball-by-ball competition-isolated IPL, Men T20I, Syed Mushtaq Ali Trophy, SA20, BBL, CPL, ILT20, LPL statistics with strict historical auction date cutoffs.',
          },
          {
            seasonId,
            sourceName: 'Wikimedia / Wikipedia Verified Cricketer Portraits',
            sourceUrl: 'https://en.wikipedia.org/wiki/Indian_Premier_League',
            retrievedAt: photosFile.generatedAt,
            recordCount: Object.keys(photosFile.photos).length,
            verificationStatus: 'VERIFIED',
            notes: 'Verified Wikimedia cricketer thumbnails matched strictly by article biography check.',
          },
        ],
      });
    }
  });

  return { updatedPlayers, statsRows, photosUpdated };
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url.toLowerCase().endsWith(process.argv[1].replace(/\\/g, '/').toLowerCase());

if (isDirectRun) {
  syncVerifiedStatsToDatabase(true)
    .then((res) => {
      console.log('Verified statistics sync complete:', res);
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
