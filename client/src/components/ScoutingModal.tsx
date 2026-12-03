import { useEffect, useState } from 'react';
import { CheckCircle2, Database, Search, ShieldAlert, Star, X } from 'lucide-react';
import { formatCroresFull, formatLakhs } from '@shared/rules';
import { FRANCHISE_IDS } from '@shared/franchises';
import type {
  PlayerCategory,
  PlayerRecord,
  PlayerRole,
  SeasonValidationReport,
} from '@shared/types';
import { api } from '../network/api';
import { useGameStore } from '../store/useGameStore';
import { FranchiseLogo } from './FranchiseLogo';
import { PlayerPortrait } from './PlayerPortrait';
import { PlayerRatingBadge } from './PlayerRatingBadge';
import { PlayerProfileModal } from './PlayerProfileModal';

type ModalTab = 'POOL' | 'RETENTIONS' | 'RESULTS' | 'VALIDATION';

export function ScoutingModal() {
  const {
    room,
    scoutingOpen,
    scoutingPlayerId,
    allPlayers,
    watchlistIds,
    setScoutingOpen,
    toggleWatchlist,
  } = useGameStore();

  const defaultSeason =
    room?.config.seasonMode === 'IPL_2025_MEGA' ? 'IPL_2025_MEGA' : 'IPL_2026_MINI';

  const [tab, setTab] = useState<ModalTab>('POOL');
  const [seasonId, setSeasonId] = useState<'IPL_2026_MINI' | 'IPL_2025_MEGA'>(defaultSeason);

  // Server-paginated search state
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [catFilter, setCatFilter] = useState<'ALL' | PlayerCategory>('ALL');
  const [franchiseFilter, setFranchiseFilter] = useState('ALL');
  const [cappedFilter, setCappedFilter] = useState<'ALL' | 'true' | 'false'>('ALL');
  const [overseasFilter, setOverseasFilter] = useState<'ALL' | 'true' | 'false'>('ALL');
  const [battingFilter, setBattingFilter] = useState<'ALL' | 'RHB' | 'LHB'>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'SOLD' | 'UNSOLD'>('ALL');
  const [onlyWatchlist, setOnlyWatchlist] = useState(false);
  const [page, setPage] = useState(1);

  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingPool, setLoadingPool] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerRecord | null>(null);
  const [inspectFullProfile, setInspectFullProfile] = useState(false);

  // Secondary tab states
  const [retentionsData, setRetentionsData] = useState<Awaited<
    ReturnType<typeof api.getSeasonRetentions>
  > | null>(null);
  const [resultsData, setResultsData] = useState<Awaited<
    ReturnType<typeof api.getSeasonResults>
  > | null>(null);
  const [validationReport, setValidationReport] = useState<SeasonValidationReport | null>(null);

  useEffect(() => {
    if (!scoutingOpen) return;
    if (scoutingPlayerId) {
      const fromCache = allPlayers.find((p) => p.id === scoutingPlayerId);
      if (fromCache) setSelectedPlayer(fromCache);
      else if (room?.currentPlayer?.id === scoutingPlayerId) {
        setSelectedPlayer(room.currentPlayer);
      }
    }
  }, [scoutingOpen, scoutingPlayerId, allPlayers, room?.currentPlayer]);

  useEffect(() => {
    if (!scoutingOpen || tab !== 'POOL') return;
    let cancelled = false;
    setLoadingPool(true);
    api
      .listPlayers({
        season: seasonId,
        q: query,
        role: roleFilter === 'ALL' ? '' : roleFilter,
        category: catFilter === 'ALL' ? '' : catFilter,
        franchise: franchiseFilter === 'ALL' ? '' : franchiseFilter,
        capped: cappedFilter === 'ALL' ? '' : cappedFilter,
        overseas: overseasFilter === 'ALL' ? '' : overseasFilter,
        battingHand: battingFilter === 'ALL' ? '' : battingFilter,
        outcome: outcomeFilter === 'ALL' ? '' : outcomeFilter,
        page,
        limit: 40,
      })
      .then((res) => {
        if (cancelled) return;
        const list = onlyWatchlist
          ? res.players.filter((p) => watchlistIds.includes(p.id))
          : res.players;
        setPlayers(list);
        setTotalPlayers(onlyWatchlist ? list.length : res.total);
        setTotalPages(onlyWatchlist ? 1 : res.totalPages);
        if (!selectedPlayer && list[0]) setSelectedPlayer(list[0]);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingPool(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    scoutingOpen,
    tab,
    seasonId,
    query,
    roleFilter,
    catFilter,
    franchiseFilter,
    cappedFilter,
    overseasFilter,
    battingFilter,
    outcomeFilter,
    onlyWatchlist,
    page,
    watchlistIds,
  ]);

  useEffect(() => {
    if (!scoutingOpen) return;
    if (tab === 'RETENTIONS') {
      api.getSeasonRetentions(seasonId).then(setRetentionsData).catch(() => {});
    } else if (tab === 'RESULTS') {
      api.getSeasonResults(seasonId).then(setResultsData).catch(() => {});
    } else if (tab === 'VALIDATION') {
      api
        .getSeasonValidation(seasonId)
        .then((r) => setValidationReport(r.report))
        .catch(() => {});
    }
  }, [scoutingOpen, tab, seasonId]);

  if (!scoutingOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[88vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#080d19] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-white">
              OFFICIAL IPL DATABASE & SCOUTING CENTER
            </h2>
            <p className="text-xs text-slate-400">
              Complete BCCI/IPL 2026 & 2025 official auction pools, retentions, trades, and historical outcomes
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={seasonId}
              onChange={(e) => {
                setSeasonId(e.target.value as 'IPL_2026_MINI' | 'IPL_2025_MEGA');
                setPage(1);
                setSelectedPlayer(null);
              }}
              className="rounded-lg border border-amber-500/40 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-amber-300"
            >
              <option value="IPL_2026_MINI">IPL 2026 Mini (369 Pool • 173 Ret)</option>
              <option value="IPL_2025_MEGA">IPL 2025 Mega (577 Pool • 46 Ret)</option>
            </select>
            <button
              type="button"
              aria-label="Close scouting modal"
              onClick={() => setScoutingOpen(false)}
              className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-800 bg-slate-950/60 px-6 py-2.5">
          {[
            ['POOL', 'Shortlisted Auction Pool'],
            ['RETENTIONS', 'Official Retained & Traded Squads'],
            ['RESULTS', 'Historical Auction Ledger'],
            ['VALIDATION', 'Database Validation Report'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as ModalTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                tab === key
                  ? 'bg-amber-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: AUCTION POOL SEARCH & PROFILE */}
        {tab === 'POOL' && (
          <div className="grid flex-1 grid-cols-1 md:grid-cols-12 min-h-0 overflow-y-auto md:overflow-hidden">
            {/* Left Filters + Paginated List */}
            <div className="md:col-span-5 flex flex-col border-b md:border-b-0 md:border-r border-slate-800 min-h-[260px] max-h-[45vh] md:max-h-none md:min-h-0">
              <div className="p-3 space-y-2 border-b border-slate-800">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search name, nationality, state, set..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={roleFilter}
                    onChange={(e) => {
                      setRoleFilter(e.target.value as 'ALL' | PlayerRole);
                      setPage(1);
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  >
                    <option value="ALL">All Roles</option>
                    <option value="BATTER">Batters</option>
                    <option value="WICKETKEEPER">Keepers</option>
                    <option value="ALL_ROUNDER">All-Rounders</option>
                    <option value="BOWLER">Bowlers</option>
                  </select>
                  <select
                    value={catFilter}
                    onChange={(e) => {
                      setCatFilter(e.target.value as 'ALL' | PlayerCategory);
                      setPage(1);
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  >
                    <option value="ALL">All Sets</option>
                    <option value="MARQUEE">Marquee</option>
                    <option value="BATTERS">Batters</option>
                    <option value="WICKETKEEPERS">Keepers</option>
                    <option value="ALL_ROUNDERS">All-Rounders</option>
                    <option value="FAST_BOWLERS">Fast Bowlers</option>
                    <option value="SPIN_BOWLERS">Spin Bowlers</option>
                    <option value="UNCAPPED">Uncapped</option>
                  </select>
                  <select
                    value={franchiseFilter}
                    onChange={(e) => {
                      setFranchiseFilter(e.target.value);
                      setPage(1);
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  >
                    <option value="ALL">Any Team</option>
                    {FRANCHISE_IDS.map((fid) => (
                      <option key={fid} value={fid}>
                        {fid}
                      </option>
                    ))}
                  </select>
                  <select
                    value={cappedFilter}
                    onChange={(e) => {
                      setCappedFilter(e.target.value as 'ALL' | 'true' | 'false');
                      setPage(1);
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  >
                    <option value="ALL">Cap: All</option>
                    <option value="true">Capped</option>
                    <option value="false">Uncapped</option>
                  </select>
                  <select
                    value={overseasFilter}
                    onChange={(e) => {
                      setOverseasFilter(e.target.value as 'ALL' | 'true' | 'false');
                      setPage(1);
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  >
                    <option value="ALL">Origin: All</option>
                    <option value="false">Indian</option>
                    <option value="true">Overseas</option>
                  </select>
                  <select
                    value={outcomeFilter}
                    onChange={(e) => {
                      setOutcomeFilter(e.target.value as 'ALL' | 'SOLD' | 'UNSOLD');
                      setPage(1);
                    }}
                    className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                  >
                    <option value="ALL">Outcome: All</option>
                    <option value="SOLD">Real Sold</option>
                    <option value="UNSOLD">Real Unsold</option>
                  </select>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <select
                      value={battingFilter}
                      onChange={(e) => {
                        setBattingFilter(e.target.value as 'ALL' | 'RHB' | 'LHB');
                        setPage(1);
                      }}
                      className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                    >
                      <option value="ALL">Bat Hand: All</option>
                      <option value="RHB">RHB</option>
                      <option value="LHB">LHB</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setOnlyWatchlist(!onlyWatchlist)}
                      className={`rounded border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                        onlyWatchlist
                          ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      ★ Watchlist ({watchlistIds.length})
                    </button>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {loadingPool ? 'Loading...' : `${totalPlayers} players`}
                  </span>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
                {players.map((p) => {
                  const isSel = selectedPlayer?.id === p.id;
                  const watched = watchlistIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPlayer(p)}
                      className={`w-full flex items-center justify-between px-4 py-2 text-left transition cursor-pointer ${
                        isSel ? 'bg-amber-500/15' : 'hover:bg-slate-900/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white flex items-center gap-1.5 truncate">
                          <span className="font-mono-num text-[10px] text-slate-500">
                            #{p.serialNo ?? '-'}
                          </span>
                          <span className="truncate">{p.fullName}</span>
                          {watched && <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {p.setCode} • {p.nationality} • {p.role.replace('_', ' ')} •{' '}
                          {p.isCapped ? 'Capped' : 'Uncapped'}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        <div className="flex items-center justify-end gap-1.5">
                          {p.rating && (
                            <span className="rounded bg-sky-500/20 border border-sky-400/30 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-sky-300">
                              {p.rating.overallRating}
                            </span>
                          )}
                          <span className="font-mono-num text-xs font-bold text-amber-300">
                            {formatLakhs(p.basePriceLakhs)}
                          </span>
                        </div>
                        {p.historicalOutcome && (
                          <div
                            className={`text-[9px] font-bold ${
                              p.historicalOutcome.outcome === 'SOLD'
                                ? 'text-emerald-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {p.historicalOutcome.outcome === 'SOLD'
                              ? `${p.historicalOutcome.winningFranchiseId} ${formatLakhs(
                                  p.historicalOutcome.soldPriceLakhs ?? 0
                                )}`
                              : 'UNSOLD'}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pagination Controls */}
              <div className="flex items-center justify-between border-t border-slate-800 px-3 py-2 text-xs">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-700 px-2.5 py-1 text-slate-300 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="text-slate-400 font-mono-num">
                  Page {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-slate-700 px-2.5 py-1 text-slate-300 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>

            {/* Right Complete Player Profile */}
            <div className="md:col-span-7 overflow-y-auto p-6 space-y-5">
              {!selectedPlayer ? (
                <div className="text-center text-sm text-slate-500 py-20">
                  Select any player from the official list to inspect their complete profile
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <PlayerPortrait player={selectedPlayer} size="md" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-widest text-amber-400">
                          Sr. #{selectedPlayer.serialNo ?? 'N/A'} • Set {selectedPlayer.setCode ?? 'N/A'} (
                          {selectedPlayer.category.replace('_', ' ')})
                        </div>
                        <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white truncate">
                          {selectedPlayer.fullName}
                        </h3>
                        <div className="mt-1 text-xs text-slate-300">
                          {selectedPlayer.nationality}{' '}
                          {selectedPlayer.stateAssociation ? `(${selectedPlayer.stateAssociation})` : ''} •{' '}
                          {selectedPlayer.isOverseas ? 'Overseas' : 'Indian'} •{' '}
                          {selectedPlayer.isCapped ? 'Capped' : 'Uncapped'} • Age: {selectedPlayer.ageAtAuction ?? 'N/A'}
                        </div>
                        <div className="mt-1 text-xs text-slate-400">
                          {selectedPlayer.role.replace('_', ' ')} •{' '}
                          {selectedPlayer.battingStyle ?? 'Batting hand N/A'}
                          {selectedPlayer.bowlingStyle ? ` • ${selectedPlayer.bowlingStyle}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <PlayerRatingBadge
                        rating={selectedPlayer.rating}
                        size="md"
                        onClick={() => setInspectFullProfile(true)}
                      />
                      <button
                        type="button"
                        onClick={() => void toggleWatchlist(selectedPlayer.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          watchlistIds.includes(selectedPlayer.id)
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-slate-700 bg-slate-900 text-slate-300'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            watchlistIds.includes(selectedPlayer.id) ? 'fill-amber-400 text-amber-400' : ''
                          }`}
                        />
                        {watchlistIds.includes(selectedPlayer.id) ? 'Watchlisted' : 'Watchlist'}
                      </button>
                    </div>
                  </div>

                  {/* Reserve Price vs Game Valuation vs Real Historical Outcome */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                      <div className="text-[10px] uppercase text-slate-400">Official Reserve Price</div>
                      <div className="font-mono-num text-xl font-bold text-white mt-0.5">
                        {formatLakhs(selectedPlayer.basePriceLakhs)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
                      <div className="text-[10px] uppercase text-amber-300">
                        Game-Calculated Estimate
                      </div>
                      <div className="font-mono-num text-xl font-bold text-amber-400 mt-0.5">
                        {formatLakhs(selectedPlayer.estimatedValueLakhs)}
                      </div>
                    </div>
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                      <div className="text-[10px] uppercase text-emerald-300">
                        Official {selectedPlayer.season.includes('2026') ? '2026' : '2025'} Result
                      </div>
                      <div className="font-mono-num text-sm font-bold text-white mt-1">
                        {selectedPlayer.historicalOutcome?.outcome === 'SOLD'
                          ? `SOLD: ${selectedPlayer.historicalOutcome.winningFranchiseId} (${formatLakhs(
                              selectedPlayer.historicalOutcome.soldPriceLakhs ?? 0
                            )})`
                          : 'UNSOLD'}
                      </div>
                    </div>
                  </div>

                  {/* Official International & IPL Appearances (Separated by Competition) */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        Verified IPL Career & Caps (Competition-Isolated)
                      </h4>
                      <button
                        type="button"
                        onClick={() => setInspectFullProfile(true)}
                        className="text-[11px] font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        Full Stats, Recent Form & Rating Breakdown →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {[
                        ['Tests / ODIs', `${selectedPlayer.testCaps ?? '-'} / ${selectedPlayer.odiCaps ?? '-'}`],
                        ['T20Is', selectedPlayer.t20iCaps],
                        ['IPL Matches', selectedPlayer.careerStats.matches ?? selectedPlayer.iplCaps],
                        ['IPL Runs', selectedPlayer.careerStats.runs],
                        ['Bat Avg / SR', selectedPlayer.careerStats.runs !== null ? `${selectedPlayer.careerStats.battingAvg ?? '-'} / ${selectedPlayer.careerStats.strikeRate ?? '-'}` : null],
                        ['IPL Wickets', selectedPlayer.careerStats.wickets],
                        ['Economy', selectedPlayer.careerStats.economy],
                        ['Best Bowl', selectedPlayer.careerStats.bestBowling],
                        ['T20I Matches', selectedPlayer.t20iStats?.matches ?? null],
                        [selectedPlayer.domesticT20Stats?.competitionLabel ?? 'Domestic T20', selectedPlayer.domesticT20Stats?.matches ?? null],
                      ].map(([label, val]) => (
                        <div
                          key={String(label)}
                          className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5"
                        >
                          <div className="text-[10px] text-slate-400 truncate">{label}</div>
                          <div className="font-mono-num text-sm font-bold text-white mt-0.5">
                            {val !== null && val !== undefined ? String(val) : 'Unavailable'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="text-xs text-slate-300 space-y-1">
                    <div>
                      <span className="text-slate-400">Previous Team(s):</span>{' '}
                      {selectedPlayer.previousTeams.length > 0
                        ? selectedPlayer.previousTeams.join(', ')
                        : selectedPlayer.recentStats?.team ?? 'None / N/A'}
                    </div>
                    {selectedPlayer.rtmEligibleTeam && (
                      <div>
                        <span className="text-slate-400">2025 RTM Eligible Team:</span>{' '}
                        <span className="font-semibold text-amber-300">
                          {selectedPlayer.rtmEligibleTeam}
                        </span>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 pt-1">
                      Verification: {selectedPlayer.verificationStatus} • Source: {selectedPlayer.dataSource}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: OFFICIAL RETAINED & TRADED SQUADS */}
        {tab === 'RETENTIONS' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {!retentionsData ? (
              <div className="text-center text-xs text-slate-400 py-12">Loading retained squads...</div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-xs">
                  <span className="font-bold text-white">
                    {retentionsData.seasonName} — {retentionsData.totalRetained} Official Retained / Traded Players
                  </span>
                  <span className="text-amber-300 font-mono-num">
                    Salary Cap: {formatCroresFull(retentionsData.salaryCapLakhs)} per franchise
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {retentionsData.franchises.map((f) => (
                    <div
                      key={f.franchiseId}
                      className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <FranchiseLogo franchiseId={f.franchiseId as any} size="sm" />
                          <div>
                            <div className="font-bold text-sm text-white">{f.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {f.retainedCount} Retained ({f.overseasCount} OS) • {f.availableSlots} Slots ({f.availableOverseasSlots} OS) Left
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num text-sm font-bold text-amber-400">
                          {formatCroresFull(f.remainingPurseLakhs)}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                        {f.players.map((p) => (
                          <div
                            key={p.playerId}
                            className="flex items-center justify-between rounded bg-slate-950/70 px-2 py-1 border border-slate-800/80"
                          >
                            <span className="truncate text-slate-200">
                              {p.isOverseas ? '* ' : ''}
                              {p.fullName}
                              {p.retentionStatus === 'TRADED_IN' ? ' (T)' : ''}
                            </span>
                            <span className="font-mono-num text-amber-300 ml-1 shrink-0">
                              {formatLakhs(p.contractValueLakhs)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: HISTORICAL AUCTION RESULTS LEDGER */}
        {tab === 'RESULTS' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {!resultsData ? (
              <div className="text-center text-xs text-slate-400 py-12">Loading historical results...</div>
            ) : (
              <>
                <div className="text-xs text-slate-300">
                  Official Historical Results ({resultsData.results.filter((r) => r.outcome === 'SOLD').length} Sold /{' '}
                  {resultsData.results.filter((r) => r.outcome === 'UNSOLD').length} Unsold)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {resultsData.results.map((r) => (
                    <div
                      key={r.playerId}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          #{r.serialNo ?? '-'} {r.fullName}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {r.role.replace('_', ' ')} • Base {formatLakhs(r.basePriceLakhs)}
                        </div>
                      </div>
                      <div className="text-right shrink-0 ml-2">
                        {r.outcome === 'SOLD' ? (
                          <span className="font-mono-num font-bold text-emerald-400">
                            {r.winningFranchiseId} {formatLakhs(r.soldPriceLakhs ?? 0)}
                            {r.rtmUsed ? ' (RTM)' : ''}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-500">UNSOLD</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: DATABASE VALIDATION REPORT */}
        {tab === 'VALIDATION' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {!validationReport ? (
              <div className="text-center text-xs text-slate-400 py-12">Running SQLite validation...</div>
            ) : (
              <>
                <div
                  className={`flex items-center justify-between rounded-xl border p-4 ${
                    validationReport.passed
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-red-500/40 bg-red-500/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {validationReport.passed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <ShieldAlert className="w-5 h-5 text-red-400" />
                    )}
                    <div>
                      <div className="font-bold text-sm text-white">
                        {validationReport.seasonId} Integrity Validation:{' '}
                        {validationReport.passed ? 'PASSED' : 'FAILED'}
                      </div>
                      <div className="text-xs text-slate-300">
                        Verified directly against SQLite tables (AuctionPlayerPool, FranchiseRetention, AuctionResult)
                      </div>
                    </div>
                  </div>
                  <Database className="w-5 h-5 text-amber-400" />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {[
                    ['Auction Pool', `${validationReport.poolCount} (${validationReport.indianInPool} IND / ${validationReport.overseasInPool} OS)`],
                    ['Retained Squads', `${validationReport.retainedCount} (${validationReport.tradedInCount} Traded)`],
                    ['Sold / Unsold', `${validationReport.soldResultsCount} Sold / ${validationReport.unsoldResultsCount} Unsold`],
                    ['Total Remaining Purse', formatCroresFull(validationReport.totalRemainingPurseLakhs)],
                    ['Available Slots', `${validationReport.totalAvailableSlots} (${validationReport.totalAvailableOverseasSlots} OS)`],
                    ['Released Records', String(validationReport.releasedCount)],
                    ['Duplicate IDs', String(validationReport.duplicateIdsCount)],
                    ['Retained-in-Pool Overlap', String(validationReport.retainedInPoolOverlapCount)],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                      <div className="text-[10px] text-slate-400 uppercase">{k}</div>
                      <div className="font-mono-num text-sm font-bold text-white mt-0.5">{v}</div>
                    </div>
                  ))}
                </div>

                {validationReport.discrepancies.length > 0 && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100 space-y-1">
                    <div className="font-bold text-amber-300">Official Data Notes & Discrepancies</div>
                    {validationReport.discrepancies.map((d) => (
                      <div key={d}>• {d}</div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {validationReport.franchiseChecks.map((fc) => (
                    <div key={fc.franchiseId} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                      <div className="font-bold text-white">{fc.franchiseId}</div>
                      <div className="text-[11px] text-slate-400">
                        Ret: {fc.retainedCount} ({fc.overseasRetained} OS)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Open: {fc.availableSlots} ({fc.availableOverseasSlots} OS)
                      </div>
                      <div className="font-mono-num text-xs font-bold text-amber-300 mt-1">
                        {formatCroresFull(fc.remainingPurseLakhs)}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {inspectFullProfile && selectedPlayer && (
        <PlayerProfileModal
          player={selectedPlayer}
          onClose={() => setInspectFullProfile(false)}
        />
      )}
    </div>
  );
}
