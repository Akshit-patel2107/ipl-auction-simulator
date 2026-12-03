export type FranchiseId =
  | 'CSK'
  | 'MI'
  | 'RCB'
  | 'KKR'
  | 'RR'
  | 'SRH'
  | 'DC'
  | 'PBKS'
  | 'GT'
  | 'LSG';

export type PlayerRole = 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKETKEEPER';

export type BowlingStyleGroup = 'PACE' | 'SPIN' | 'NONE';

export type PlayerCategory =
  | 'MARQUEE'
  | 'BATTERS'
  | 'WICKETKEEPERS'
  | 'ALL_ROUNDERS'
  | 'FAST_BOWLERS'
  | 'SPIN_BOWLERS'
  | 'UNCAPPED';

export type AuctionSeasonMode =
  | 'IPL_2026_MINI'
  | 'IPL_2025_MEGA'
  | 'CUSTOM';

export type SimulationExperienceMode = 'CUSTOM_SIMULATION' | 'HISTORICAL_REPLAY';

export type AIDifficulty = 'CASUAL' | 'COMPETITIVE' | 'RUTHLESS';

export type AuctionSpeed = 'FAST' | 'STANDARD' | 'BROADCAST';

export type AuctionPhase =
  | 'LOBBY'
  | 'INTRODUCING'
  | 'BIDDING'
  | 'GOING_ONCE'
  | 'GOING_TWICE'
  | 'RTM_DECISION'
  | 'SOLD'
  | 'UNSOLD'
  | 'BREAK'
  | 'PAUSED'
  | 'COMPLETED';

export type AIPersonalityType =
  | 'AGGRESSIVE_SPENDER'
  | 'VALUE_BUYER'
  | 'YOUTH_FOCUSED'
  | 'BOWLING_FOCUSED'
  | 'BALANCED_STRATEGIST'
  | 'STAR_HUNTER'
  | 'CONSERVATIVE_MANAGER'
  | 'DATA_DRIVEN'
  | 'FLEXIBLE_OPPORTUNIST'
  | 'HIGH_RISK_BIDDER';

export type PlayerAssignmentStatus =
  | 'RETAINED'
  | 'RELEASED'
  | 'TRADED_IN'
  | 'TRADED_OUT'
  | 'AUCTION_REGISTERED'
  | 'SOLD'
  | 'UNSOLD'
  | 'WITHDRAWN'
  | 'NOT_SHORTLISTED';

export interface FranchiseMeta {
  id: FranchiseId;
  name: string;
  shortName: string;
  city: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  tableWoodTint: string;
  tagline: string;
  strategyLabel: string;
  defaultPersonality: AIPersonalityType;
  representative: {
    name: string;
    title: string;
    skinTone: string;
    hairColor: string;
    suitColor: string;
    tieColor: string;
    hairStyle: 'SHORT_PART' | 'SLICK_BACK' | 'CURLY' | 'BOB' | 'UNDERCUT' | 'EXECUTIVE_SILVER' | 'CROPPED' | 'WAVY';
    gender: 'M' | 'F';
    build: 'SLIM' | 'ATHLETIC' | 'BROAD';
    glasses: boolean;
  };
}

export interface BidIncrementSlab {
  upToLakhs: number | null;
  incrementLakhs: number;
}

export interface AuctionConfig {
  seasonMode: AuctionSeasonMode;
  simulationMode: SimulationExperienceMode;
  startingPurseLakhs: number;
  minSquadSize: number;
  maxSquadSize: number;
  maxOverseas: number;
  maxHumans: number;
  aiFill: boolean;
  aiDifficulty: AIDifficulty;
  auctionSpeed: AuctionSpeed;
  timerDurationSec: number;
  introDurationSec: number;
  allowAcceleratedRound: boolean;
  allowCustomBid: boolean;
  rtmEnabled: boolean;
  voiceLanguage: 'en-IN' | 'en-GB' | 'hi-IN';
  auctioneerVolume: number;
  bidSlabs: BidIncrementSlab[];
}

export interface PlayerCareerStats {
  matches: number | null;
  innings: number | null;
  runs: number | null;
  highestScore: string | null;
  battingAvg: number | null;
  strikeRate: number | null;
  fifties: number | null;
  hundreds: number | null;
  fours: number | null;
  sixes: number | null;
  wickets: number | null;
  economy: number | null;
  bowlingAvg: number | null;
  bowlingStrikeRate: number | null;
  bestBowling: string | null;
  fiveWickets: number | null;
  catches: number | null;
  stumpings: number | null;
}

export interface PlayerSeasonStats {
  seasonLabel: string;
  team: string | null;
  matches: number | null;
  runs: number | null;
  strikeRate: number | null;
  wickets: number | null;
  economy: number | null;
}

export interface AuctionHistoryEntry {
  season: number;
  basePriceLakhs: number | null;
  soldPriceLakhs: number | null;
  team: string | null;
  status: 'SOLD' | 'UNSOLD' | 'RETAINED' | 'TRADED_IN' | 'RELEASED';
  rtmUsed?: boolean;
}

export type VerifiedDataTier = 'VERIFIED' | 'PARTIAL' | 'UNAVAILABLE';

export type RatingConfidence = 'HIGH' | 'MEDIUM' | 'LIMITED';

export interface RatingBreakdownComponent {
  key: string;
  label: string;
  weightPct: number;
  score: number;
  rawDetail: string;
}

export interface PlayerRatingSummary {
  overallRating: number;
  bandLabel: string;
  confidence: RatingConfidence;
  evaluatedCompetition: string;
  seasonCutoffDate: string;
  battingSubRating: number | null;
  bowlingSubRating: number | null;
  recentFormScore: number | null;
  consistencyScore: number;
  matchImpactScore: number;
  components: RatingBreakdownComponent[];
  methodologySummary: string;
  disclaimer: string;
}

export interface RecentFormWindow {
  matches: number;
  runs: number;
  battingAvg: number | null;
  strikeRate: number | null;
  wickets: number;
  economy: number | null;
  highestScore: string | null;
  competition: string;
}

export interface PlayerRecentFormSummary {
  competition: string;
  last5: RecentFormWindow | null;
  last10: RecentFormWindow | null;
  trend: 'SURGING' | 'STEADY' | 'DIPPING' | 'LIMITED_SAMPLE' | 'UNAVAILABLE';
  lastUpdatedDate: string | null;
}

export interface CompetitionStatsBlock extends PlayerCareerStats {
  competitionLabel: string;
}

export interface PlayerDataProvenance {
  sourceName: string;
  sourceUrl: string;
  lastVerifiedDate: string;
  competitionCoverage: string;
  seasonCutoff: string;
  verificationTier: VerifiedDataTier;
  notes?: string;
}

export interface HistoricalOutcomeInfo {
  outcome: 'SOLD' | 'UNSOLD';
  winningFranchiseId: FranchiseId | null;
  soldPriceLakhs: number | null;
  rtmUsed: boolean;
  lotNo: number | null;
}

export interface PlayerRecord {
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
  isCapped: boolean;
  ageAtAuction: number | null;
  role: PlayerRole;
  secondaryRole: string | null;
  bowlingGroup: BowlingStyleGroup;
  battingStyle: string | null;
  bowlingStyle: string | null;
  specialistCategory: string | null;
  testCaps: number | null;
  odiCaps: number | null;
  t20iCaps: number | null;
  iplCaps: number | null;
  category: PlayerCategory;
  season: string;
  serialNo: number | null;
  setNo: number | null;
  setCode: string | null;
  basePriceLakhs: number;
  rtmEligibleTeam: FranchiseId | null;
  careerStats: PlayerCareerStats;
  t20iStats?: CompetitionStatsBlock | null;
  domesticT20Stats?: CompetitionStatsBlock | null;
  recentStats: PlayerSeasonStats | null;
  recentForm?: PlayerRecentFormSummary | null;
  rating?: PlayerRatingSummary;
  provenance?: PlayerDataProvenance;
  previousTeams: string[];
  auctionHistory: AuctionHistoryEntry[];
  historicalOutcome: HistoricalOutcomeInfo | null;
  strengths: string[];
  weaknesses: string[];
  estimatedValueLakhs: number;
  dataSource: string;
  verificationStatus: 'OFFICIAL_IPL_VERIFIED' | 'PARTIAL_VERIFIED';
  imageUrl: string | null;
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  displayName: string;
  preferredFranchise: FranchiseId | null;
  createdAt: string;
}

export interface RoomParticipantState {
  id: string;
  userId: string | null;
  username: string;
  displayName: string;
  franchiseId: FranchiseId | null;
  isReady: boolean;
  isHost: boolean;
  isAI: boolean;
  isSpectator: boolean;
  isConnected: boolean;
  aiPersonality?: AIPersonalityType;
}

export interface PurchasedPlayerSummary {
  playerId: string;
  fullName: string;
  nationality: string;
  isOverseas: boolean;
  role: PlayerRole;
  bowlingGroup: BowlingStyleGroup;
  category: PlayerCategory;
  soldPriceLakhs: number;
  lotNumber: number;
  acquisitionType: 'RETAINED' | 'TRADED_IN' | 'AUCTION_BOUGHT';
}

export interface FranchiseAuctionState {
  franchiseId: FranchiseId;
  isAI: boolean;
  aiPersonality: AIPersonalityType;
  controllerName: string;
  startingPurseLakhs: number;
  remainingPurseLakhs: number;
  spentLakhs: number;
  retainedCount: number;
  squadCount: number;
  overseasCount: number;
  indianCount: number;
  roleCounts: Record<PlayerRole, number>;
  paceCount: number;
  spinCount: number;
  players: PurchasedPlayerSummary[];
}

export interface BidEventRecord {
  id: string;
  playerId: string;
  franchiseId: FranchiseId;
  bidderName: string;
  isAI: boolean;
  amountLakhs: number;
  sequenceNumber: number;
  clientBidId: string;
  serverTimestamp: number;
}

export interface ChatMessageRecord {
  id: string;
  roomId: string;
  userId: string;
  username: string;
  displayName: string;
  franchiseId: FranchiseId | null;
  content: string;
  createdAt: string;
}

export interface AuctionResultSummary {
  playerId: string;
  fullName: string;
  role: PlayerRole;
  isOverseas: boolean;
  basePriceLakhs: number;
  soldPriceLakhs: number | null;
  winningFranchiseId: FranchiseId | null;
  status: 'SOLD' | 'UNSOLD';
  lotNumber: number;
  rtmUsed?: boolean;
}

export interface RtmPendingState {
  playerId: string;
  eligibleFranchiseId: FranchiseId;
  highestBidderFranchiseId: FranchiseId;
  matchedAmountLakhs: number;
  stage: 'AWAITING_RTM' | 'AWAITING_COUNTER';
}

export interface AuctionSnapshot {
  roomId: string;
  roomCode: string;
  roomName: string;
  hostUserId: string;
  isPrivate: boolean;
  status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED';
  config: AuctionConfig;
  participants: RoomParticipantState[];
  franchises: Record<FranchiseId, FranchiseAuctionState>;
  phase: AuctionPhase;
  previousPhase?: AuctionPhase;
  currentLotIndex: number;
  totalLots: number;
  currentCategory: PlayerCategory | null;
  currentPlayer: PlayerRecord | null;
  currentBidLakhs: number;
  nextLegalBidLakhs: number;
  highestBidderFranchiseId: FranchiseId | null;
  bidSequence: number;
  lotStartedAt: number | null;
  lotEndsAt: number | null;
  serverNow: number;
  remainingMs: number;
  currentLotBids: BidEventRecord[];
  recentResults: AuctionResultSummary[];
  unsoldCount: number;
  isAcceleratedRound: boolean;
  rtmPending: RtmPendingState | null;
}

export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  hostName: string;
  isPrivate: boolean;
  hasPassword: boolean;
  status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED';
  humanCount: number;
  maxHumans: number;
  aiFill: boolean;
  seasonMode: AuctionSeasonMode;
  simulationMode: SimulationExperienceMode;
  createdAt: string;
}

export interface SeasonValidationReport {
  seasonId: string;
  poolCount: number;
  indianInPool: number;
  overseasInPool: number;
  cappedInPool: number;
  uncappedInPool: number;
  retainedCount: number;
  tradedInCount: number;
  releasedCount: number;
  soldResultsCount: number;
  unsoldResultsCount: number;
  totalRemainingPurseLakhs: number;
  totalAvailableSlots: number;
  totalAvailableOverseasSlots: number;
  duplicateIdsCount: number;
  retainedInPoolOverlapCount: number;
  franchiseChecks: Array<{
    franchiseId: FranchiseId;
    retainedCount: number;
    overseasRetained: number;
    remainingPurseLakhs: number;
    availableSlots: number;
    availableOverseasSlots: number;
  }>;
  discrepancies: string[];
  passed: boolean;
}

export type CameraMode =
  | 'AUTO'
  | 'MAIN_AUCTION'
  | 'AUCTIONEER_CLOSE'
  | 'FRANCHISE_REACTION'
  | 'PLAYER_PRESENTATION'
  | 'ARENA_OVERVIEW'
  | 'SOLD_MOMENT';

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
