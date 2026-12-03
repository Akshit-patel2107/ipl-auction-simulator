import { useState } from 'react';
import { Award, BarChart3, CheckCircle2, ExternalLink, Info, ShieldAlert, TrendingUp, X } from 'lucide-react';
import { formatCroresFull, formatLakhs } from '@shared/rules';
import type { CompetitionStatsBlock, PlayerCareerStats, PlayerRecord } from '@shared/types';
import { PlayerPortrait, getCountryMeta } from './PlayerPortrait';
import { PlayerRatingBadge } from './PlayerRatingBadge';

type StatsTab = 'OVERVIEW' | 'IPL' | 'T20I' | 'DOMESTIC' | 'RECENT' | 'PROVENANCE';

function fmtVal(val: number | string | null | undefined, suffix = ''): string {
  if (val === null || val === undefined || val === '') return 'Data unavailable';
  return `${val}${suffix}`;
}

function getRelevantBattingRows(s: PlayerCareerStats): Array<[string, string]> {
  return [
    ['Matches', fmtVal(s.matches)],
    ['Innings', fmtVal(s.innings)],
    ['Runs', fmtVal(s.runs)],
    ['Average', fmtVal(s.battingAvg)],
    ['Strike Rate', fmtVal(s.strikeRate)],
    ['Highest Score', fmtVal(s.highestScore)],
    ['100s / 50s', s.hundreds !== null || s.fifties !== null ? `${s.hundreds ?? 0} / ${s.fifties ?? 0}` : 'Data unavailable'],
    ['Fours / Sixes', s.fours !== null || s.sixes !== null ? `${s.fours ?? 0} / ${s.sixes ?? 0}` : 'Data unavailable'],
  ];
}

function getRelevantBowlingRows(s: PlayerCareerStats): Array<[string, string]> {
  return [
    ['Matches', fmtVal(s.matches)],
    ['Wickets', fmtVal(s.wickets)],
    ['Economy', fmtVal(s.economy)],
    ['Bowling Avg', fmtVal(s.bowlingAvg)],
    ['Bowling SR', fmtVal(s.bowlingStrikeRate)],
    ['Best Bowling', fmtVal(s.bestBowling)],
    ['5W Hauls', fmtVal(s.fiveWickets)],
    ['Catches / Stumpings', s.catches !== null || s.stumpings !== null ? `${s.catches ?? 0} / ${s.stumpings ?? 0}` : 'Data unavailable'],
  ];
}

function CompetitionStatsGrid({
  player,
  stats,
  title,
  emptyLabel,
}: {
  player: PlayerRecord;
  stats: PlayerCareerStats | CompetitionStatsBlock | null | undefined;
  title: string;
  emptyLabel: string;
}) {
  if (!stats || !stats.matches) {
    return (
      <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-5 text-center space-y-1">
        <div className="text-xs font-bold text-slate-300">{title}</div>
        <div className="text-xs text-slate-500">{emptyLabel}</div>
      </div>
    );
  }

  const showBatting =
    player.role === 'BATTER' ||
    player.role === 'WICKETKEEPER' ||
    player.role === 'ALL_ROUNDER' ||
    (stats.runs ?? 0) >= 40;
  const showBowling =
    player.role === 'BOWLER' ||
    player.role === 'ALL_ROUNDER' ||
    (stats.wickets ?? 0) >= 2;

  return (
    <div className="space-y-4">
      {showBatting && (
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300 mb-2">
            {title} — Batting & Milestones
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {getRelevantBattingRows(stats).map(([k, v]) => (
              <div key={k} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="text-[10px] text-slate-400">{k}</div>
                <div className="font-mono-num text-xs sm:text-sm font-bold text-white mt-0.5">{v}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showBowling && (
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 mb-2">
            {title} — Bowling & Fielding
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {getRelevantBowlingRows(stats).map(([k, v]) => (
              <div key={k} className="rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="text-[10px] text-slate-400">{k}</div>
                <div className="font-mono-num text-xs sm:text-sm font-bold text-white mt-0.5">{v}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!showBatting && !showBowling && (
        <div className="text-xs text-slate-400">
          Matches: {stats.matches} • Catches: {stats.catches ?? 0}
        </div>
      )}
    </div>
  );
}

export function PlayerProfileModal({
  player,
  initialTab = 'OVERVIEW',
  onClose,
}: {
  player: PlayerRecord | null;
  initialTab?: StatsTab;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<StatsTab>(initialTab);

  if (!player) return null;

  const country = getCountryMeta(player.nationality);
  const rating = player.rating;
  const prov = player.provenance;
  const recent = player.recentForm;

  const tierBadge =
    prov?.verificationTier === 'VERIFIED'
      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
      : prov?.verificationTier === 'PARTIAL'
        ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
        : 'border-amber-500/40 bg-amber-500/15 text-amber-300';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 sm:p-4 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-slate-700 bg-[#080f20] shadow-2xl">
        {/* Top Identity Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 bg-gradient-to-r from-[#091c46] to-[#0b1834] px-4 sm:px-6 py-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <PlayerPortrait player={player} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-base leading-none">{country.flag}</span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  {player.nationality} {player.stateAssociation ? `(${player.stateAssociation})` : ''}
                </span>
                <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${tierBadge}`}>
                  {prov?.verificationTier ?? player.verificationStatus}
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white truncate">
                {player.fullName}
              </h2>
              <div className="text-xs text-slate-300 flex flex-wrap gap-x-2 gap-y-0.5">
                <span className="font-semibold text-amber-300">{player.role.replace('_', ' ')}</span>
                <span>• {player.battingStyle ?? 'Batting style unavailable'}</span>
                {player.bowlingStyle && <span>• {player.bowlingStyle}</span>}
                <span>• Age: {player.ageAtAuction ?? 'Data unavailable'}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close player profile"
            onClick={onClose}
            className="rounded-lg border border-slate-700 bg-slate-900/70 p-2 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800 px-4 sm:px-6 py-2.5 shrink-0">
          {(
            [
              ['OVERVIEW', 'Rating Breakdown'],
              ['IPL', 'IPL Career'],
              ['RECENT', 'Recent Form'],
              ['T20I', 'T20I Career'],
              ['DOMESTIC', player.domesticT20Stats?.competitionLabel ?? 'Domestic T20'],
              ['PROVENANCE', 'Sources & History'],
            ] as Array<[StatsTab, string]>
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === id
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {tab === 'OVERVIEW' && (
            <>
              {/* Hero Rating & Auction Card */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-7 rounded-2xl border border-sky-500/30 bg-[#0b1b3e]/75 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <PlayerRatingBadge rating={rating} size="lg" />
                    <div className="text-right space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        Role Model Cutoff
                      </div>
                      <div className="font-mono-num text-xs font-bold text-white">
                        {rating?.seasonCutoffDate ?? 'Latest'}
                      </div>
                    </div>
                  </div>
                  {rating && (
                    <>
                      <div className="text-[11px] text-slate-300">
                        <span className="font-semibold text-white">Methodology:</span> {rating.methodologySummary}
                      </div>
                      <div className="flex items-start gap-1.5 rounded-lg border border-white/10 bg-slate-950/55 px-2.5 py-2 text-[10px] text-slate-400">
                        <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                        <span>{rating.disclaimer}</span>
                      </div>
                    </>
                  )}
                </div>

                <div className="md:col-span-5 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] uppercase text-slate-400">Base Price</div>
                    <div className="font-mono-num text-lg font-extrabold text-white mt-0.5">
                      {formatLakhs(player.basePriceLakhs)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] uppercase text-slate-400">Previous Team</div>
                    <div className="font-mono-num text-base font-extrabold text-amber-300 mt-0.5 truncate">
                      {player.recentStats?.team ?? (player.previousTeams[0] || 'None / New')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] uppercase text-slate-400">Official Caps</div>
                    <div className="font-mono-num text-xs font-bold text-white mt-1">
                      IPL {player.iplCaps ?? 'N/A'} • T20I {player.t20iCaps ?? 'N/A'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                    <div className="text-[10px] uppercase text-slate-400">Set & Serial</div>
                    <div className="font-mono-num text-xs font-bold text-sky-300 mt-1">
                      {player.setCode ?? '-'} • #{player.serialNo ?? '-'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Transparent Weighted Rating Bar Chart */}
              {rating && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                      <BarChart3 className="w-4 h-4" />
                      Role-Specific Rating Breakdown ({player.role.replace('_', ' ')})
                    </div>
                    <span className="text-[11px] text-slate-400">100% Statistical Formula</span>
                  </div>
                  <div className="space-y-2.5">
                    {rating.components.map((c) => (
                      <div key={c.key} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-200">
                            {c.label} <span className="text-slate-500">({c.weightPct}%)</span>
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span className="text-[11px] text-slate-400 hidden sm:inline">{c.rawDetail}</span>
                            <span className="font-mono-num font-bold text-white w-9 text-right">
                              {c.score}
                            </span>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              c.score >= 82
                                ? 'bg-amber-400'
                                : c.score >= 68
                                  ? 'bg-sky-400'
                                  : c.score >= 52
                                    ? 'bg-emerald-400'
                                    : 'bg-slate-500'
                            }`}
                            style={{ width: `${c.score}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'IPL' && (
            <CompetitionStatsGrid
              player={player}
              stats={player.careerStats}
              title="Official IPL Career"
              emptyLabel="No verified IPL match appearances recorded prior to this auction cutoff. Inspect T20I or Domestic T20 tabs separately."
            />
          )}

          {tab === 'T20I' && (
            <CompetitionStatsGrid
              player={player}
              stats={player.t20iStats}
              title="Men's T20 Internationals"
              emptyLabel="Data unavailable — player has no verified T20 International appearances in this archive before the cutoff."
            />
          )}

          {tab === 'DOMESTIC' && (
            <CompetitionStatsGrid
              player={player}
              stats={player.domesticT20Stats}
              title={player.domesticT20Stats?.competitionLabel ?? 'Domestic / Franchise T20'}
              emptyLabel="Data unavailable — no verified Syed Mushtaq Ali / BBL / SA20 / CPL / ILT20 / LPL appearances before the cutoff."
            />
          )}

          {tab === 'RECENT' && (
            <div className="space-y-4">
              {!recent || (!recent.last5 && !recent.last10) ? (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-6 text-center text-xs text-slate-400">
                  Recent match log unavailable prior to the selected auction cutoff.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <TrendingUp className="w-4 h-4 text-sky-400" />
                      Recent Match Form ({recent.competition})
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          recent.trend === 'SURGING'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : recent.trend === 'DIPPING'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                        }`}
                      >
                        Trend: {recent.trend.replace('_', ' ')}
                      </span>
                      {recent.lastUpdatedDate && (
                        <span className="text-[11px] text-slate-400">
                          Last Match: {recent.lastUpdatedDate}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {(
                      [
                        { heading: 'Last 5 Matches', win: recent.last5 },
                        { heading: 'Last 10 Matches', win: recent.last10 },
                      ] as const
                    ).map(({ heading, win }) => {
                      if (!win) return null;
                      return (
                        <div
                          key={heading}
                          className="rounded-xl border border-slate-800 bg-slate-900/65 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                              {heading}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {win.matches} {win.competition}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="rounded-lg bg-slate-950/70 p-2.5">
                              <div className="text-[10px] text-slate-400">Runs (HS)</div>
                              <div className="font-mono-num text-sm font-bold text-white">
                                {win.runs} ({win.highestScore ?? '-'})
                              </div>
                            </div>
                            <div className="rounded-lg bg-slate-950/70 p-2.5">
                              <div className="text-[10px] text-slate-400">Strike Rate</div>
                              <div className="font-mono-num text-sm font-bold text-white">
                                {win.strikeRate ?? 'N/A'}
                              </div>
                            </div>
                            <div className="rounded-lg bg-slate-950/70 p-2.5">
                              <div className="text-[10px] text-slate-400">Wickets</div>
                              <div className="font-mono-num text-sm font-bold text-white">
                                {win.wickets}
                              </div>
                            </div>
                            <div className="rounded-lg bg-slate-950/70 p-2.5">
                              <div className="text-[10px] text-slate-400">Economy</div>
                              <div className="font-mono-num text-sm font-bold text-white">
                                {win.economy ?? 'N/A'}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'PROVENANCE' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                    {prov?.verificationTier === 'VERIFIED' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-amber-400" />
                    )}
                    Data Verification & Provenance
                  </span>
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${tierBadge}`}>
                    {prov?.verificationTier ?? player.verificationStatus}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-slate-300">
                  <div><span className="text-slate-500">Source:</span> {prov?.sourceName ?? player.dataSource}</div>
                  <div><span className="text-slate-500">Coverage:</span> {prov?.competitionCoverage ?? 'Official Auction List'}</div>
                  <div><span className="text-slate-500">Season Cutoff:</span> {prov?.seasonCutoff ?? player.season}</div>
                  <div><span className="text-slate-500">Last Verified:</span> {prov?.lastVerifiedDate ?? '2026-12-02'}</div>
                </div>
                {prov?.sourceUrl && (
                  <a
                    href={prov.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 pt-1"
                  >
                    Inspect primary verification source <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Award className="w-4 h-4" />
                  Recorded IPL Auction History
                </div>
                {player.auctionHistory.length === 0 ? (
                  <div className="text-xs text-slate-500">No prior auction sale entries linked in this archive.</div>
                ) : (
                  <div className="space-y-1.5">
                    {player.auctionHistory.map((h, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-white">IPL {h.season}</span>
                        <span className="text-slate-400">
                          Base {h.basePriceLakhs ? formatLakhs(h.basePriceLakhs) : 'N/A'}
                        </span>
                        <span className={h.status === 'SOLD' ? 'font-bold text-emerald-400' : 'text-slate-400'}>
                          {h.status}
                          {h.team ? ` → ${h.team}` : ''}
                          {h.soldPriceLakhs ? ` (${formatCroresFull(h.soldPriceLakhs)})` : ''}
                          {h.rtmUsed ? ' • RTM' : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
