import test from 'node:test';
import assert from 'node:assert/strict';
import { getIncrementForBid, getNextLegalBid, getPresetConfig } from '../../../shared/rules.js';
import { computePlayerRating } from '../../../shared/ratingEngine.js';
import { computeAIMaxBidLakhs } from '../auction/aiBrain.js';
import { loadSeasonPoolPlayers, validateSeasonDatabase } from '../data/players.js';
import { prisma } from '../db.js';
import type { FranchiseAuctionState, PlayerRecord } from '../../../shared/types.js';

function makeDummyPlayer(overrides: Partial<PlayerRecord> = {}): PlayerRecord {
  return {
    id: 'p1',
    slug: 'test-player',
    fullName: 'Test Overseas Star',
    displayName: 'Test Overseas Star',
    firstName: 'Test',
    surname: 'Star',
    dateOfBirth: '1997-05-10',
    nationality: 'Australia',
    countryCode: 'AU',
    stateAssociation: null,
    isOverseas: true,
    isCapped: true,
    ageAtAuction: 28,
    role: 'BOWLER',
    secondaryRole: null,
    bowlingGroup: 'PACE',
    battingStyle: 'Left-hand bat',
    bowlingStyle: 'Left-arm fast',
    specialistCategory: null,
    testCaps: 15,
    odiCaps: 30,
    t20iCaps: 40,
    iplCaps: 50,
    category: 'FAST_BOWLERS',
    season: 'IPL_2026_MINI',
    serialNo: 1,
    setNo: 1,
    setCode: 'FA1',
    basePriceLakhs: 200,
    rtmEligibleTeam: null,
    careerStats: {
      matches: 50,
      innings: null,
      runs: null,
      highestScore: null,
      battingAvg: null,
      strikeRate: null,
      fifties: null,
      hundreds: null,
      fours: null,
      sixes: null,
      wickets: 70,
      economy: 8.2,
      bowlingAvg: null,
      bowlingStrikeRate: null,
      bestBowling: null,
      fiveWickets: null,
      catches: null,
      stumpings: null,
    },
    recentStats: null,
    previousTeams: [],
    auctionHistory: [],
    historicalOutcome: null,
    strengths: [],
    weaknesses: [],
    estimatedValueLakhs: 1200,
    dataSource: 'Test',
    verificationStatus: 'OFFICIAL_IPL_VERIFIED',
    imageUrl: null,
    ...overrides,
  };
}

test('Official IPL bid increment slabs and 2026/2025 presets match verified rules', () => {
  const cfg26 = getPresetConfig('IPL_2026_MINI');
  assert.equal(cfg26.startingPurseLakhs, 12500);
  assert.equal(cfg26.rtmEnabled, false);

  const cfg25 = getPresetConfig('IPL_2025_MEGA');
  assert.equal(cfg25.startingPurseLakhs, 12000);
  assert.equal(cfg25.rtmEnabled, true);

  assert.equal(getIncrementForBid(30, cfg26.bidSlabs), 5);
  assert.equal(getIncrementForBid(100, cfg26.bidSlabs), 10);
  assert.equal(getIncrementForBid(200, cfg26.bidSlabs), 20);
  assert.equal(getIncrementForBid(500, cfg26.bidSlabs), 25);
  assert.equal(getNextLegalBid(200, 200, false, cfg26.bidSlabs), 200);
  assert.equal(getNextLegalBid(200, 200, true, cfg26.bidSlabs), 220);
});

test('Database validation passes for both IPL 2026 Mini and IPL 2025 Mega', async () => {
  const r26 = await validateSeasonDatabase('IPL_2026_MINI');
  assert.equal(r26.passed, true);
  assert.equal(r26.retainedCount, 173);
  assert.equal(r26.totalRemainingPurseLakhs, 23755);
  assert.equal(r26.totalAvailableSlots, 77);
  assert.equal(r26.totalAvailableOverseasSlots, 31);
  assert.equal(r26.duplicateIdsCount, 0);
  assert.equal(r26.retainedInPoolOverlapCount, 0);
  assert.ok(r26.poolCount >= 350);

  const r25 = await validateSeasonDatabase('IPL_2025_MEGA');
  assert.equal(r25.passed, true);
  assert.equal(r25.retainedCount, 46);
  assert.equal(r25.poolCount, 577);
  assert.equal(r25.soldResultsCount, 182);
  assert.equal(r25.duplicateIdsCount, 0);
  assert.equal(r25.retainedInPoolOverlapCount, 0);
});

test('2026 Trades, Retentions, Historical Results, and Season Isolation are accurate', async () => {
  const pool26 = await loadSeasonPoolPlayers('IPL_2026_MINI');
  const pool25 = await loadSeasonPoolPlayers('IPL_2025_MEGA');

  // Verify Cameron Green is in 2026 pool with ₹200L base & KKR ₹25.20 Cr historical result
  const camGreen = pool26.find((p) => p.fullName === 'Cameron Green');
  assert.ok(camGreen);
  assert.equal(camGreen.basePriceLakhs, 200);
  assert.equal(camGreen.historicalOutcome?.outcome, 'SOLD');
  assert.equal(camGreen.historicalOutcome?.winningFranchiseId, 'KKR');
  assert.equal(camGreen.historicalOutcome?.soldPriceLakhs, 2520);

  // Verify Sanju Samson traded to CSK in 2026 retentions and excluded from 2026 pool
  const samsonInPool26 = pool26.find((p) => p.fullName === 'Sanju Samson');
  assert.equal(samsonInPool26, undefined);
  const samsonRet = await prisma.franchiseRetention.findFirst({
    where: { seasonId: 'IPL_2026_MINI', player: { fullName: 'Sanju Samson' } },
  });
  assert.equal(samsonRet?.franchiseId, 'CSK');
  assert.equal(samsonRet?.retentionStatus, 'TRADED_IN');

  // Verify Rishabh Pant is in 2025 Mega pool (₹200L base -> LSG ₹2700L) and NOT in 2026 pool
  const pant25 = pool25.find((p) => p.fullName === 'Rishabh Pant');
  assert.ok(pant25);
  assert.equal(pant25.historicalOutcome?.winningFranchiseId, 'LSG');
  assert.equal(pant25.historicalOutcome?.soldPriceLakhs, 2700);
  const pantInPool26 = pool26.find((p) => p.fullName === 'Rishabh Pant');
  assert.equal(pantInPool26, undefined);
});

test('AI evaluates actual retained squads, purses, and overseas constraints', () => {
  const cfg = getPresetConfig('IPL_2026_MINI');
  const overseasMarquee = makeDummyPlayer({
    setNo: 1,
    basePriceLakhs: 200,
    estimatedValueLakhs: 1800,
    isOverseas: true,
  });

  // KKR: 12 retained, 2 overseas, ₹64.30 Cr remaining -> aggressive valuation
  const kkr: FranchiseAuctionState = {
    franchiseId: 'KKR',
    isAI: true,
    aiPersonality: 'HIGH_RISK_BIDDER',
    controllerName: 'Devika Sen',
    startingPurseLakhs: 12500,
    remainingPurseLakhs: 6430,
    spentLakhs: 6070,
    retainedCount: 12,
    squadCount: 12,
    overseasCount: 2,
    indianCount: 10,
    roleCounts: { BATTER: 4, BOWLER: 3, ALL_ROUNDER: 4, WICKETKEEPER: 1 },
    paceCount: 2,
    spinCount: 1,
    players: [],
  };

  // MI: 20 retained, 7 overseas (only 1 OS slot left!), ₹2.75 Cr remaining -> strictly capped
  const mi: FranchiseAuctionState = {
    franchiseId: 'MI',
    isAI: true,
    aiPersonality: 'DATA_DRIVEN',
    controllerName: 'Ananya Deshmukh',
    startingPurseLakhs: 12500,
    remainingPurseLakhs: 275,
    spentLakhs: 12225,
    retainedCount: 20,
    squadCount: 20,
    overseasCount: 7,
    indianCount: 13,
    roleCounts: { BATTER: 6, BOWLER: 6, ALL_ROUNDER: 6, WICKETKEEPER: 2 },
    paceCount: 4,
    spinCount: 2,
    players: [],
  };

  const kkrMax = computeAIMaxBidLakhs('room1', kkr, overseasMarquee, cfg);
  const miMax = computeAIMaxBidLakhs('room1', mi, overseasMarquee, cfg);

  assert.ok(kkrMax > 1500, `Expected KKR with ₹64.30Cr to bid strongly, got ${kkrMax}`);
  assert.ok(miMax <= 275, `MI must never exceed ₹275L purse, got ${miMax}`);

  // When MI fills its 8th overseas slot, overseas valuation drops to 0
  const miFullOs: FranchiseAuctionState = { ...mi, overseasCount: 8 };
  assert.equal(computeAIMaxBidLakhs('room1', miFullOs, overseasMarquee, cfg), 0);
});

test('Verified cricket stats preserve historical cutoffs, competition isolation, and role-specific ratings', async () => {
  const pool25 = await loadSeasonPoolPlayers('IPL_2025_MEGA', 'HISTORICAL_REPLAY');
  const pool26Hist = await loadSeasonPoolPlayers('IPL_2026_MINI', 'HISTORICAL_REPLAY');
  const pool26Current = await loadSeasonPoolPlayers('IPL_2026_MINI', 'CUSTOM_SIMULATION');

  // KL Rahul pre-2025 Mega (cutoff Nov 24, 2024) vs latest
  const rahul25 = pool25.find((p) => p.fullName === 'KL Rahul');
  assert.ok(rahul25);
  assert.ok((rahul25.careerStats.matches ?? 0) >= 120);
  assert.ok((rahul25.careerStats.runs ?? 0) >= 4500);
  assert.equal(rahul25.rating?.seasonCutoffDate, '2024-11-24');
  assert.equal(rahul25.rating?.confidence, 'HIGH');
  assert.ok((rahul25.rating?.overallRating ?? 0) >= 75);

  // Rishabh Pant 2025 Mega rating components sum to 100% weight
  const pant25 = pool25.find((p) => p.fullName === 'Rishabh Pant');
  assert.ok(pant25?.rating);
  const weightSum = pant25.rating.components.reduce((acc, c) => acc + c.weightPct, 0);
  assert.equal(weightSum, 100);

  // Competition isolation: IPL career matches never overwrite T20I or Domestic T20 matches
  const devonHist = pool26Hist.find((p) => p.fullName === 'Devon Conway');
  const devonLatest = pool26Current.find((p) => p.fullName === 'Devon Conway');
  assert.ok(devonHist && devonLatest);
  assert.equal(devonHist.rating?.seasonCutoffDate, '2025-12-16');
  assert.equal(devonLatest.rating?.seasonCutoffDate, '2026-05-31');
  if (devonLatest.t20iStats && devonLatest.careerStats.runs !== null) {
    assert.notEqual(devonLatest.t20iStats.runs, devonLatest.careerStats.runs);
  }

  // Uncapped small-sample confidence shrinkage test
  const smallSampleUncapped = computePlayerRating({
    role: 'BATTER',
    isCapped: false,
    seasonCutoffDate: '2025-12-16',
    iplStats: {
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
    },
    domesticT20Stats: {
      competitionLabel: 'Syed Mushtaq Ali Trophy',
      matches: 2,
      innings: 2,
      runs: 110,
      highestScore: '65',
      battingAvg: 55,
      strikeRate: 175,
      fifties: 1,
      hundreds: 0,
      fours: 10,
      sixes: 6,
      wickets: null,
      economy: null,
      bowlingAvg: null,
      bowlingStrikeRate: null,
      bestBowling: null,
      fiveWickets: null,
      catches: 1,
      stumpings: 0,
    },
  });
  assert.equal(smallSampleUncapped.confidence, 'LIMITED');
  assert.ok(
    smallSampleUncapped.overallRating < 70,
    `Small 2-match uncapped player must not inflate above 70, got ${smallSampleUncapped.overallRating}`
  );
});
