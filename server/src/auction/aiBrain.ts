import type {
  AIDifficulty,
  AIPersonalityType,
  AuctionConfig,
  FranchiseAuctionState,
  PlayerRecord,
} from '../../../shared/types.js';
import { getNextLegalBid } from '../../../shared/rules.js';

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/**
 * Evaluates a player independently against the franchise's ACTUAL retained + bought squad,
 * remaining purse, remaining squad slots, overseas slots, and AI personality.
 * Never peeks at future lots or forces historical outcomes.
 */
export function computeAIMaxBidLakhs(
  roomId: string,
  franchise: FranchiseAuctionState,
  player: PlayerRecord,
  config: AuctionConfig
): number {
  if (franchise.squadCount >= config.maxSquadSize) return 0;
  if (player.isOverseas && franchise.overseasCount >= config.maxOverseas) return 0;

  // Must reserve ₹30L per remaining mandatory slot to reach minSquadSize (18)
  const remainingMandatoryAfterThis = Math.max(
    0,
    config.minSquadSize - (franchise.squadCount + 1)
  );
  const maxAffordable = franchise.remainingPurseLakhs - remainingMandatoryAfterThis * 30;
  if (maxAffordable < player.basePriceLakhs) return 0;

  // Remaining slots left to fill (at least 1, up to maxSquadSize)
  const openSlots = Math.max(1, config.maxSquadSize - franchise.squadCount);
  const openOverseasSlots = Math.max(0, config.maxOverseas - franchise.overseasCount);

  let multiplier = 1.0;
  const p: AIPersonalityType = franchise.aiPersonality;

  // 1. Evaluate REAL squad gaps from retained + purchased players
  const wkCount = franchise.roleCounts.WICKETKEEPER;
  const batCount = franchise.roleCounts.BATTER;
  const arCount = franchise.roleCounts.ALL_ROUNDER;
  const bowlCount = franchise.roleCounts.BOWLER;
  const paceCount = franchise.paceCount;
  const spinCount = franchise.spinCount;

  // Wicketkeeper need (target 2-3)
  if (player.role === 'WICKETKEEPER') {
    if (wkCount === 0) multiplier += 0.32;
    else if (wkCount === 1) multiplier += 0.14;
    else if (wkCount >= 3) multiplier -= 0.42;
    else multiplier -= 0.18;
  }

  // Batter saturation vs need (target 5-7)
  if (player.role === 'BATTER') {
    if (batCount < 4) multiplier += 0.18;
    else if (batCount >= 7) multiplier -= 0.32;
  }

  // All-rounder need (target 4-6)
  if (player.role === 'ALL_ROUNDER') {
    if (arCount < 3) multiplier += 0.25;
    else if (arCount >= 6) multiplier -= 0.22;
  }

  // Specialist bowler pace/spin balance (target 6-8 bowlers, 3+ pace, 2+ spin)
  if (player.role === 'BOWLER') {
    if (bowlCount < 5) multiplier += 0.2;
    if (player.bowlingGroup === 'PACE' && paceCount < 3) multiplier += 0.18;
    if (player.bowlingGroup === 'SPIN' && spinCount < 2) multiplier += 0.18;
    if (bowlCount >= 9) multiplier -= 0.35;
  }

  // Overseas slot scarcity (e.g. MI/RR in 2026 with only 1 overseas slot left!)
  if (player.isOverseas) {
    if (openOverseasSlots === 1) {
      // Only spend the last overseas slot on high-value impact players or cheap backups
      if (player.basePriceLakhs >= 150 && franchise.remainingPurseLakhs >= 800) {
        multiplier += 0.15;
      } else if (player.basePriceLakhs >= 100 && franchise.remainingPurseLakhs < 500) {
        multiplier -= 0.25;
      } else if (!player.isCapped) {
        multiplier -= 0.55;
      }
    }
  }

  // 2. Personality bias (subtle weighting, never rigid stereotypes)
  switch (p) {
    case 'AGGRESSIVE_SPENDER':
      multiplier += player.setNo !== null && player.setNo <= 2 ? 0.25 : 0.08;
      break;
    case 'VALUE_BUYER':
      multiplier -= 0.14;
      if (player.basePriceLakhs <= 75) multiplier += 0.12;
      break;
    case 'YOUTH_FOCUSED':
      if (player.ageAtAuction !== null && player.ageAtAuction <= 24) multiplier += 0.28;
      else if (player.ageAtAuction !== null && player.ageAtAuction >= 34) multiplier -= 0.22;
      break;
    case 'BOWLING_FOCUSED':
      if (player.role === 'BOWLER') multiplier += 0.22;
      else if (player.role === 'BATTER') multiplier -= 0.12;
      break;
    case 'BALANCED_STRATEGIST':
      if (player.role === 'ALL_ROUNDER' || player.bowlingGroup === 'SPIN') multiplier += 0.1;
      break;
    case 'STAR_HUNTER':
      if ((player.setNo !== null && player.setNo <= 3) || player.basePriceLakhs >= 200) multiplier += 0.28;
      else if (!player.isCapped) multiplier -= 0.18;
      break;
    case 'CONSERVATIVE_MANAGER':
      multiplier -= 0.18;
      break;
    case 'DATA_DRIVEN':
      if (
        (player.iplCaps !== null && player.iplCaps >= 30) ||
        (player.careerStats.strikeRate && player.careerStats.strikeRate >= 140) ||
        (player.careerStats.economy && player.careerStats.economy <= 8.5)
      ) {
        multiplier += 0.18;
      }
      break;
    case 'FLEXIBLE_OPPORTUNIST':
      if (franchise.remainingPurseLakhs > 3000) multiplier += 0.1;
      break;
    case 'HIGH_RISK_BIDDER':
      if (player.isOverseas || (!player.isCapped && (player.ageAtAuction ?? 25) <= 23)) {
        multiplier += 0.2;
      }
      break;
  }

  // 2b. Intelligent verified performance rating boost/penalty (transparent analytical signal)
  if (player.rating) {
    const r = player.rating.overallRating;
    if (r >= 86) multiplier += 0.28;
    else if (r >= 78) multiplier += 0.16;
    else if (r >= 70) multiplier += 0.06;
    else if (r < 54 && player.rating.confidence === 'LIMITED') multiplier -= 0.16;
  }

  // 3. Purse pacing relative to remaining open slots
  // A team like KKR with ₹64.30 Cr and 13 slots (~₹4.9 Cr/slot) can bid much higher
  // than MI with ₹2.75 Cr and 5 slots (~₹55L/slot).
  const avgPerOpenSlot = maxAffordable / openSlots;
  const purseHealth = Math.min(2.1, Math.max(0.28, avgPerOpenSlot / 420));
  multiplier *= purseHealth;

  // Hard cap: never spend more than 55% of remaining budget on a single player if >=3 slots remain
  let singleLotCap = maxAffordable;
  if (openSlots >= 4 && franchise.squadCount < config.minSquadSize) {
    singleLotCap = Math.min(maxAffordable, Math.round(maxAffordable * 0.55));
  } else if (openSlots >= 3) {
    singleLotCap = Math.min(maxAffordable, Math.round(maxAffordable * 0.72));
  }

  const diffScale: Record<AIDifficulty, number> = {
    CASUAL: 0.84,
    COMPETITIVE: 1.0,
    RUTHLESS: 1.12,
  };
  multiplier *= diffScale[config.aiDifficulty];

  // Deterministic variance per room + player + franchise (±18%)
  const jitter = 0.82 + deterministicHash(`${roomId}:${player.id}:${franchise.franchiseId}`) * 0.36;
  const rawMax = Math.round((player.estimatedValueLakhs * multiplier * jitter) / 5) * 5;

  return Math.min(singleLotCap, Math.max(0, rawMax));
}

export function pickNextAIBidder(
  roomId: string,
  franchises: Record<string, FranchiseAuctionState>,
  player: PlayerRecord,
  currentBidLakhs: number,
  highestBidderFranchiseId: string | null,
  config: AuctionConfig
): { franchiseId: string; amountLakhs: number } | null {
  const nextBid = getNextLegalBid(
    currentBidLakhs,
    player.basePriceLakhs,
    highestBidderFranchiseId !== null,
    config.bidSlabs
  );

  const candidates: Array<{ franchiseId: string; headroom: number }> = [];

  for (const f of Object.values(franchises)) {
    if (!f.isAI) continue;
    if (f.franchiseId === highestBidderFranchiseId) continue;
    const maxBid = computeAIMaxBidLakhs(roomId, f, player, config);
    if (maxBid >= nextBid) {
      candidates.push({ franchiseId: f.franchiseId, headroom: maxBid - nextBid });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.headroom - a.headroom);
  const poolSize = Math.min(candidates.length, 3);
  const pickIdx = Math.floor(Math.random() * poolSize);
  return {
    franchiseId: candidates[pickIdx].franchiseId,
    amountLakhs: nextBid,
  };
}
