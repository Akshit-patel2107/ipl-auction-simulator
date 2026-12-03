import type {
  CompetitionStatsBlock,
  PlayerCareerStats,
  PlayerRatingSummary,
  PlayerRecentFormSummary,
  PlayerRole,
  RatingBreakdownComponent,
  RatingConfidence,
} from './types.js';

const RATING_DISCLAIMER =
  'Simulator analytical performance index computed strictly from verified statistics; not an official IPL, BCCI, or ICC ranking.';

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, v));
}

function normRange(val: number | null | undefined, minVal: number, maxVal: number, invert = false): number {
  if (val === null || val === undefined || !Number.isFinite(val)) return 46;
  const ratio = (val - minVal) / (maxVal - minVal);
  const clamped = Math.max(0, Math.min(1, ratio));
  return clamp((invert ? 1 - clamped : clamped) * 100);
}

export function getRatingBandLabel(rating: number): string {
  if (rating >= 90) return 'Elite / World-class';
  if (rating >= 85) return 'Exceptional';
  if (rating >= 80) return 'Excellent';
  if (rating >= 75) return 'Very Good';
  if (rating >= 70) return 'Good';
  if (rating >= 60) return 'Promising / Average';
  if (rating >= 50) return 'Developing';
  return 'Limited verified performance';
}

/**
 * Selects the highest-priority competition dataset cleanly without mixing competitions:
 * 1) Verified IPL Career Stats (when matches >= 3 or player is IPL-active)
 * 2) Verified T20I Stats (when no sufficient IPL record exists)
 * 3) Verified Domestic T20 Stats (e.g. Syed Mushtaq Ali Trophy / BBL / SA20 / CPL)
 */
function selectPrimaryEvaluationDataset(input: {
  role: PlayerRole;
  isCapped: boolean;
  iplStats: PlayerCareerStats;
  t20iStats?: CompetitionStatsBlock | null;
  domesticT20Stats?: CompetitionStatsBlock | null;
  iplCaps?: number | null;
  t20iCaps?: number | null;
}): {
  stats: PlayerCareerStats;
  sourceKind: 'IPL' | 'T20I' | 'DOMESTIC' | 'NONE';
  competitionLabel: string;
  sampleMatches: number;
} {
  const iplMatches = input.iplStats.matches ?? 0;
  const iplHasMeaningfulData =
    iplMatches >= 3 || (input.iplStats.runs ?? 0) > 0 || (input.iplStats.wickets ?? 0) > 0;

  if (iplHasMeaningfulData && (iplMatches >= 5 || !(input.t20iStats?.matches && input.t20iStats.matches >= 10))) {
    return {
      stats: input.iplStats,
      sourceKind: 'IPL',
      competitionLabel: 'IPL Career Statistics',
      sampleMatches: Math.max(iplMatches, input.iplCaps ?? 0),
    };
  }

  if (input.t20iStats && (input.t20iStats.matches ?? 0) >= 3) {
    return {
      stats: input.t20iStats,
      sourceKind: 'T20I',
      competitionLabel: "Men's T20 Internationals",
      sampleMatches: Math.max(input.t20iStats.matches ?? 0, input.t20iCaps ?? 0),
    };
  }

  if (input.domesticT20Stats && (input.domesticT20Stats.matches ?? 0) >= 1) {
    return {
      stats: input.domesticT20Stats,
      sourceKind: 'DOMESTIC',
      competitionLabel: input.domesticT20Stats.competitionLabel || 'Domestic / Franchise T20',
      sampleMatches: input.domesticT20Stats.matches ?? 0,
    };
  }

  if (iplHasMeaningfulData) {
    return {
      stats: input.iplStats,
      sourceKind: 'IPL',
      competitionLabel: 'IPL Career Statistics (Small Sample)',
      sampleMatches: iplMatches,
    };
  }

  return {
    stats: input.iplStats,
    sourceKind: 'NONE',
    competitionLabel: 'Limited Available Records',
    sampleMatches: input.iplCaps ?? input.t20iCaps ?? 0,
  };
}

function scoreBattingMetrics(stats: PlayerCareerStats): {
  avgScore: number;
  srScore: number;
  runsScore: number;
  consistencyScore: number;
  boundaryScore: number;
  overallBat: number;
} {
  const matches = stats.matches ?? 0;
  const runs = stats.runs ?? 0;
  const avg = stats.battingAvg;
  const sr = stats.strikeRate;
  const fifties = stats.fifties ?? 0;
  const hundreds = stats.hundreds ?? 0;
  const fours = stats.fours ?? 0;
  const sixes = stats.sixes ?? 0;

  const avgScore = normRange(avg, 12, 41);
  const srScore = normRange(sr, 104, 156);
  const runsScore = normRange(runs, 40, 3600);
  const milestoneRate = matches > 0 ? (fifties + hundreds * 2) / matches : 0;
  const consistencyScore =
    avg !== null
      ? clamp(normRange(avg, 14, 39) * 0.65 + normRange(milestoneRate, 0.02, 0.28) * 0.35)
      : 42;
  const boundaryRunsPct = runs > 20 ? ((fours * 4 + sixes * 6) / runs) * 100 : null;
  const sixRatePerMatch = matches > 0 ? sixes / matches : 0;
  const boundaryScore =
    boundaryRunsPct !== null
      ? clamp(normRange(boundaryRunsPct, 36, 70) * 0.65 + normRange(sixRatePerMatch, 0.15, 1.8) * 0.35)
      : sr !== null
        ? normRange(sr, 108, 156)
        : 45;

  const overallBat = Math.round(
    clamp(avgScore * 0.28 + srScore * 0.28 + runsScore * 0.18 + consistencyScore * 0.14 + boundaryScore * 0.12)
  );

  return {
    avgScore: Math.round(avgScore),
    srScore: Math.round(srScore),
    runsScore: Math.round(runsScore),
    consistencyScore: Math.round(consistencyScore),
    boundaryScore: Math.round(boundaryScore),
    overallBat,
  };
}

function scoreBowlingMetrics(stats: PlayerCareerStats): {
  avgScore: number;
  econScore: number;
  srScore: number;
  wicketScore: number;
  consistencyScore: number;
  overallBowl: number;
} {
  const matches = stats.matches ?? 0;
  const wkts = stats.wickets ?? 0;
  const bAvg = stats.bowlingAvg;
  const econ = stats.economy;
  const bSr = stats.bowlingStrikeRate;
  const fiveW = stats.fiveWickets ?? 0;

  const avgScore = bAvg !== null && wkts >= 3 ? normRange(bAvg, 17, 41, true) : 44;
  const econScore = econ !== null ? normRange(econ, 6.4, 9.8, true) : 46;
  const srScore = bSr !== null && wkts >= 3 ? normRange(bSr, 13.0, 27, true) : 44;
  const wktPerMatch = matches > 0 ? wkts / matches : 0;
  const wicketScore = clamp(
    normRange(wkts, 3, 135) * 0.52 + normRange(wktPerMatch, 0.25, 1.38) * 0.42 + (fiveW > 0 ? 6 : 0)
  );
  const consistencyScore = clamp(econScore * 0.55 + avgScore * 0.45);

  const overallBowl = Math.round(
    clamp(econScore * 0.3 + wicketScore * 0.28 + avgScore * 0.22 + srScore * 0.2)
  );

  return {
    avgScore: Math.round(avgScore),
    econScore: Math.round(econScore),
    srScore: Math.round(srScore),
    wicketScore: Math.round(wicketScore),
    consistencyScore: Math.round(consistencyScore),
    overallBowl,
  };
}

function scoreRecentForm(
  role: PlayerRole,
  recentForm?: PlayerRecentFormSummary | null
): { score: number; detail: string; available: boolean } {
  const win = recentForm?.last10 ?? recentForm?.last5;
  if (!win || win.matches === 0) {
    return { score: 52, detail: 'No verified recent match log', available: false };
  }
  let s = 55;
  if (role === 'BOWLER') {
    const econPart = win.economy !== null ? normRange(win.economy, 6.2, 10.8, true) : 52;
    const wpm = win.wickets / win.matches;
    const wktPart = normRange(wpm, 0.2, 1.65);
    s = econPart * 0.5 + wktPart * 0.5;
  } else if (role === 'ALL_ROUNDER') {
    const rpm = win.runs / win.matches;
    const batPart = clamp(normRange(rpm, 6, 36) * 0.55 + normRange(win.strikeRate, 110, 165) * 0.45);
    const wpm = win.wickets / win.matches;
    const bowlPart = clamp(normRange(wpm, 0.2, 1.4) * 0.55 + normRange(win.economy, 6.5, 10.6, true) * 0.45);
    s = batPart * 0.5 + bowlPart * 0.5;
  } else {
    const rpm = win.runs / win.matches;
    const avgPart = win.battingAvg !== null ? normRange(win.battingAvg, 14, 48) : normRange(rpm, 8, 42);
    const srPart = normRange(win.strikeRate, 108, 170);
    s = avgPart * 0.55 + srPart * 0.45;
  }

  // Slight shrink if last sample < 5 matches
  if (win.matches < 5) {
    s = s * (win.matches / 5) + 52 * (1 - win.matches / 5);
  }
  return {
    score: Math.round(clamp(s)),
    detail: `Last ${win.matches} ${win.competition}: ${win.runs}R, ${win.wickets}W${win.strikeRate ? `, SR ${win.strikeRate}` : ''}${win.economy ? `, Econ ${win.economy}` : ''}`,
    available: true,
  };
}

export function computePlayerRating(input: {
  role: PlayerRole;
  isCapped: boolean;
  seasonCutoffDate: string;
  iplStats: PlayerCareerStats;
  t20iStats?: CompetitionStatsBlock | null;
  domesticT20Stats?: CompetitionStatsBlock | null;
  recentForm?: PlayerRecentFormSummary | null;
  iplCaps?: number | null;
  t20iCaps?: number | null;
  ageAtAuction?: number | null;
}): PlayerRatingSummary {
  const { role, isCapped } = input;
  const selected = selectPrimaryEvaluationDataset(input);
  const s = selected.stats;
  const matches = selected.sampleMatches;

  const bat = scoreBattingMetrics(s);
  const bowl = scoreBowlingMetrics(s);
  const recent = scoreRecentForm(role, input.recentForm);
  const expScore = Math.round(
    clamp(
      normRange(matches, 1, 130) * 0.72 +
        (isCapped ? 22 : 6) +
        (input.t20iCaps ? normRange(input.t20iCaps, 1, 70) * 0.08 : 0)
    )
  );

  const fieldingScore = Math.round(
    clamp(
      normRange(
        matches > 0 ? ((s.catches ?? 0) + (s.stumpings ?? 0) * 2) / matches : 0,
        0.1,
        1.05
      )
    )
  );

  let components: RatingBreakdownComponent[] = [];
  let rawWeighted = 50;
  let consistencyScore = 50;
  let matchImpactScore = 50;

  if (role === 'BATTER') {
    consistencyScore = bat.consistencyScore;
    matchImpactScore = Math.round(bat.srScore * 0.55 + bat.boundaryScore * 0.45);
    components = [
      { key: 'bat_avg', label: 'Batting Average', weightPct: 20, score: bat.avgScore, rawDetail: s.battingAvg !== null ? `Avg ${s.battingAvg}` : 'Unavailable' },
      { key: 'strike_rate', label: 'Strike Rate', weightPct: 20, score: bat.srScore, rawDetail: s.strikeRate !== null ? `SR ${s.strikeRate}` : 'Unavailable' },
      { key: 'runs', label: 'Runs & Scoring', weightPct: 15, score: bat.runsScore, rawDetail: s.runs !== null ? `${s.runs} runs (${matches} M)` : 'Unavailable' },
      { key: 'consistency', label: 'Consistency', weightPct: 15, score: bat.consistencyScore, rawDetail: `${s.fifties ?? 0}x50, ${s.hundreds ?? 0}x100` },
      { key: 'recent_form', label: 'Recent Form', weightPct: 15, score: recent.score, rawDetail: recent.detail },
      { key: 'boundaries', label: 'Boundary Power', weightPct: 10, score: bat.boundaryScore, rawDetail: `${s.fours ?? 0}x4s, ${s.sixes ?? 0}x6s` },
      { key: 'experience', label: 'Experience', weightPct: 5, score: expScore, rawDetail: `${matches} matches` },
    ];
  } else if (role === 'BOWLER') {
    consistencyScore = bowl.consistencyScore;
    matchImpactScore = Math.round(bowl.wicketScore * 0.55 + bowl.econScore * 0.45);
    components = [
      { key: 'bowl_avg', label: 'Bowling Average', weightPct: 15, score: bowl.avgScore, rawDetail: s.bowlingAvg !== null ? `Avg ${s.bowlingAvg}` : 'Unavailable' },
      { key: 'economy', label: 'Economy Rate', weightPct: 20, score: bowl.econScore, rawDetail: s.economy !== null ? `Econ ${s.economy}` : 'Unavailable' },
      { key: 'bowl_sr', label: 'Bowling Strike Rate', weightPct: 15, score: bowl.srScore, rawDetail: s.bowlingStrikeRate !== null ? `SR ${s.bowlingStrikeRate}` : 'Unavailable' },
      { key: 'wickets', label: 'Wicket-Taking', weightPct: 20, score: bowl.wicketScore, rawDetail: s.wickets !== null ? `${s.wickets} wkts (${matches} M)` : 'Unavailable' },
      { key: 'recent_form', label: 'Recent Form', weightPct: 15, score: recent.score, rawDetail: recent.detail },
      { key: 'consistency', label: 'Consistency', weightPct: 10, score: bowl.consistencyScore, rawDetail: s.bestBowling ? `Best ${s.bestBowling}` : 'Economy/Control' },
      { key: 'experience', label: 'Experience', weightPct: 5, score: expScore, rawDetail: `${matches} matches` },
    ];
  } else if (role === 'ALL_ROUNDER') {
    consistencyScore = Math.round((bat.consistencyScore + bowl.consistencyScore) / 2);
    matchImpactScore = Math.round(bat.overallBat * 0.5 + bowl.overallBowl * 0.5);
    components = [
      { key: 'batting', label: 'Batting Contribution', weightPct: 25, score: bat.overallBat, rawDetail: s.runs !== null ? `${s.runs}R @ SR ${s.strikeRate ?? '-'}` : 'Unavailable' },
      { key: 'bowling', label: 'Bowling Contribution', weightPct: 25, score: bowl.overallBowl, rawDetail: s.wickets !== null ? `${s.wickets}W @ Econ ${s.economy ?? '-'}` : 'Unavailable' },
      { key: 'recent_form', label: 'Recent Form', weightPct: 15, score: recent.score, rawDetail: recent.detail },
      { key: 'consistency', label: 'Consistency', weightPct: 15, score: consistencyScore, rawDetail: `${matches} matches` },
      { key: 'fielding', label: 'Fielding Impact', weightPct: 10, score: fieldingScore, rawDetail: `${s.catches ?? 0} catches` },
      { key: 'impact', label: 'Match Impact', weightPct: 10, score: matchImpactScore, rawDetail: 'Dual-discipline impact' },
    ];
  } else {
    // WICKETKEEPER
    const wkFielding = Math.round(
      clamp(
        normRange(
          matches > 0 ? ((s.catches ?? 0) + (s.stumpings ?? 0) * 1.8) / matches : 0,
          0.1,
          0.76
        )
      )
    );
    consistencyScore = bat.consistencyScore;
    matchImpactScore = Math.round(bat.overallBat * 0.65 + wkFielding * 0.35);
    components = [
      { key: 'bat_perf', label: 'Batting Output', weightPct: 30, score: Math.round(bat.avgScore * 0.55 + bat.runsScore * 0.45), rawDetail: s.runs !== null ? `${s.runs}R @ Avg ${s.battingAvg ?? '-'}` : 'Unavailable' },
      { key: 'consistency', label: 'Batting Consistency', weightPct: 15, score: bat.consistencyScore, rawDetail: `${s.fifties ?? 0}x50, ${s.hundreds ?? 0}x100` },
      { key: 'strike_rate', label: 'Strike Rate', weightPct: 20, score: bat.srScore, rawDetail: s.strikeRate !== null ? `SR ${s.strikeRate}` : 'Unavailable' },
      { key: 'keeping', label: 'Wicketkeeping', weightPct: 15, score: wkFielding, rawDetail: `${s.catches ?? 0} ct, ${s.stumpings ?? 0} st` },
      { key: 'recent_form', label: 'Recent Form', weightPct: 10, score: recent.score, rawDetail: recent.detail },
      { key: 'impact', label: 'Match Impact', weightPct: 10, score: matchImpactScore, rawDetail: `${s.sixes ?? 0}x6s + keeping` },
    ];
  }

  rawWeighted = components.reduce((acc, c) => acc + c.score * (c.weightPct / 100), 0);

  // Competition level adjustment: T20I & IPL have full competitive weight; purely domestic T20 gets realistic step scaling
  if (selected.sourceKind === 'DOMESTIC') {
    rawWeighted = rawWeighted * 0.86 + 6;
  } else if (selected.sourceKind === 'NONE') {
    rawWeighted = isCapped ? 52 : 44;
  }

  // Confidence calculation & Bayesian small-sample shrinkage so 2-match uncapped players never get inflated 88+ ratings
  let confidence: RatingConfidence = 'LIMITED';
  if (selected.sourceKind !== 'NONE' && matches >= 30) {
    confidence = 'HIGH';
  } else if (selected.sourceKind !== 'NONE' && matches >= 10) {
    confidence = 'MEDIUM';
  } else {
    confidence = 'LIMITED';
  }

  const shrinkThreshold = isCapped ? 14 : 20;
  const baseline = selected.sourceKind === 'NONE' ? 46 : isCapped ? 58 : 50;
  const sampleWeight = matches > 0 ? Math.min(1, matches / shrinkThreshold) : 0;
  const calibrated =
    selected.sourceKind === 'NONE'
      ? baseline
      : rawWeighted * sampleWeight + baseline * (1 - sampleWeight);

  const overallRating = Math.round(clamp(calibrated, 25, 98));

  return {
    overallRating,
    bandLabel: getRatingBandLabel(overallRating),
    confidence,
    evaluatedCompetition: selected.competitionLabel,
    seasonCutoffDate: input.seasonCutoffDate,
    battingSubRating: role === 'BOWLER' && (s.runs ?? 0) < 60 ? null : bat.overallBat,
    bowlingSubRating: role === 'BATTER' || role === 'WICKETKEEPER' ? ((s.wickets ?? 0) >= 3 ? bowl.overallBowl : null) : bowl.overallBowl,
    recentFormScore: recent.available ? recent.score : null,
    consistencyScore,
    matchImpactScore,
    components,
    methodologySummary: `${role.replace('_', ' ')} weighted model (${selected.competitionLabel}, ${matches} verified matches, cutoff ${input.seasonCutoffDate})`,
    disclaimer: RATING_DISCLAIMER,
  };
}
