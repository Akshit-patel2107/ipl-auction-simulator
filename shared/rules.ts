import type {
  AuctionConfig,
  AuctionSeasonMode,
  BidIncrementSlab,
  PlayerCategory,
  SimulationExperienceMode,
} from './types.js';

/**
 * Official IPL Bid Increment Slabs:
 * - Up to ₹1.00 Cr (100L): +₹5 Lakh
 * - ₹1.00 Cr to ₹2.00 Cr (100L - 200L): +₹10 Lakh
 * - ₹2.00 Cr to ₹5.00 Cr (200L - 500L): +₹20 Lakh
 * - Above ₹5.00 Cr (500L+): +₹25 Lakh
 */
export const OFFICIAL_IPL_SLABS: BidIncrementSlab[] = [
  { upToLakhs: 100, incrementLakhs: 5 },
  { upToLakhs: 200, incrementLakhs: 10 },
  { upToLakhs: 500, incrementLakhs: 20 },
  { upToLakhs: null, incrementLakhs: 25 },
];

export const OFFICIAL_IPL_2025_SLABS = OFFICIAL_IPL_SLABS;

export const CATEGORY_ORDER: PlayerCategory[] = [
  'MARQUEE',
  'BATTERS',
  'WICKETKEEPERS',
  'ALL_ROUNDERS',
  'FAST_BOWLERS',
  'SPIN_BOWLERS',
  'UNCAPPED',
];

export const CATEGORY_LABELS: Record<PlayerCategory, string> = {
  MARQUEE: 'Marquee Set',
  BATTERS: 'Capped Batters',
  WICKETKEEPERS: 'Capped Wicketkeepers',
  ALL_ROUNDERS: 'Capped All-Rounders',
  FAST_BOWLERS: 'Capped Fast Bowlers',
  SPIN_BOWLERS: 'Capped Spin Bowlers',
  UNCAPPED: 'Uncapped Players',
};

export function mapSetCodeToCategory(setCode: string | null, isCapped: boolean): PlayerCategory {
  if (!isCapped || (setCode && setCode.startsWith('U'))) return 'UNCAPPED';
  if (!setCode) return 'BATTERS';
  if (setCode.startsWith('M')) return 'MARQUEE';
  if (setCode.startsWith('BA')) return 'BATTERS';
  if (setCode.startsWith('WK')) return 'WICKETKEEPERS';
  if (setCode.startsWith('AL')) return 'ALL_ROUNDERS';
  if (setCode.startsWith('FA')) return 'FAST_BOWLERS';
  if (setCode.startsWith('SP')) return 'SPIN_BOWLERS';
  return 'BATTERS';
}

export function getPresetConfig(
  mode: AuctionSeasonMode,
  simulationMode: SimulationExperienceMode = 'CUSTOM_SIMULATION'
): AuctionConfig {
  switch (mode) {
    case 'IPL_2026_MINI':
      return {
        seasonMode: 'IPL_2026_MINI',
        simulationMode,
        startingPurseLakhs: 12500, // Official ₹125 Cr salary cap for IPL 2026
        minSquadSize: 18,
        maxSquadSize: 25,
        maxOverseas: 8,
        maxHumans: 10,
        aiFill: true,
        aiDifficulty: 'COMPETITIVE',
        auctionSpeed: 'STANDARD',
        timerDurationSec: 15,
        introDurationSec: 3,
        allowAcceleratedRound: true,
        allowCustomBid: true,
        rtmEnabled: false, // Mini auction — no RTM cards
        voiceLanguage: 'en-IN',
        auctioneerVolume: 0.85,
        bidSlabs: OFFICIAL_IPL_SLABS,
      };
    case 'IPL_2025_MEGA':
      return {
        seasonMode: 'IPL_2025_MEGA',
        simulationMode,
        startingPurseLakhs: 12000, // Official ₹120 Cr salary cap for IPL 2025 Mega
        minSquadSize: 18,
        maxSquadSize: 25,
        maxOverseas: 8,
        maxHumans: 10,
        aiFill: true,
        aiDifficulty: 'COMPETITIVE',
        auctionSpeed: 'STANDARD',
        timerDurationSec: 15,
        introDurationSec: 3,
        allowAcceleratedRound: true,
        allowCustomBid: true,
        rtmEnabled: true, // IPL 2025 Mega Auction RTM enabled
        voiceLanguage: 'en-IN',
        auctioneerVolume: 0.85,
        bidSlabs: OFFICIAL_IPL_SLABS,
      };
    case 'CUSTOM':
    default:
      return {
        seasonMode: 'CUSTOM',
        simulationMode: 'CUSTOM_SIMULATION',
        startingPurseLakhs: 12500,
        minSquadSize: 15,
        maxSquadSize: 25,
        maxOverseas: 8,
        maxHumans: 10,
        aiFill: true,
        aiDifficulty: 'COMPETITIVE',
        auctionSpeed: 'STANDARD',
        timerDurationSec: 15,
        introDurationSec: 3,
        allowAcceleratedRound: true,
        allowCustomBid: true,
        rtmEnabled: false,
        voiceLanguage: 'en-IN',
        auctioneerVolume: 0.85,
        bidSlabs: OFFICIAL_IPL_SLABS,
      };
  }
}

export function getIncrementForBid(currentBidLakhs: number, slabs: BidIncrementSlab[]): number {
  for (const slab of slabs) {
    if (slab.upToLakhs === null || currentBidLakhs < slab.upToLakhs) {
      return slab.incrementLakhs;
    }
  }
  return slabs[slabs.length - 1]?.incrementLakhs ?? 25;
}

export function getNextLegalBid(
  currentBidLakhs: number,
  basePriceLakhs: number,
  hasHighestBidder: boolean,
  slabs: BidIncrementSlab[]
): number {
  if (!hasHighestBidder) {
    return basePriceLakhs;
  }
  return currentBidLakhs + getIncrementForBid(currentBidLakhs, slabs);
}

export function formatLakhs(lakhs: number): string {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${Number.isInteger(cr) ? cr.toFixed(0) : cr.toFixed(2).replace(/0$/, '')} Cr`;
  }
  return `₹${lakhs} L`;
}

export function formatCroresFull(lakhs: number): string {
  const cr = lakhs / 100;
  return `₹${cr.toFixed(2)} Cr`;
}
