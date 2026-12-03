import { useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { FRANCHISES, FRANCHISE_IDS } from '@shared/franchises';
import { formatCroresFull, formatLakhs } from '@shared/rules';
import type { FranchiseId } from '@shared/types';
import { useGameStore } from '../store/useGameStore';
import { FranchiseLogo } from './FranchiseLogo';

export function SquadDashboardModal() {
  const { room, user, squadModalOpen, setSquadModalOpen } = useGameStore();
  const myFranchiseId =
    room?.participants.find((p) => p.userId === user?.id)?.franchiseId ?? 'CSK';
  const [selectedId, setSelectedId] = useState<FranchiseId>(myFranchiseId);

  if (!squadModalOpen || !room) return null;

  const f = room.franchises[selectedId];
  const meta = FRANCHISES[selectedId];
  const cfg = room.config;

  // Rule-based & tactical composition warnings
  const warnings: string[] = [];
  if (f.squadCount < cfg.minSquadSize) {
    warnings.push(
      `Needs ${cfg.minSquadSize - f.squadCount} more player(s) to meet room minimum (${cfg.minSquadSize})`
    );
  }
  if (f.roleCounts.WICKETKEEPER === 0) {
    warnings.push('No Wicketkeeper signed yet');
  }
  if (f.roleCounts.BOWLER + f.roleCounts.ALL_ROUNDER < 5) {
    warnings.push('Thin bowling depth (fewer than 5 bowlers/all-rounders)');
  }
  if (f.overseasCount >= cfg.maxOverseas) {
    warnings.push(`Overseas limit reached (${cfg.maxOverseas}/${cfg.maxOverseas})`);
  }
  const minReserve = Math.max(0, cfg.minSquadSize - f.squadCount) * 30;
  if (f.remainingPurseLakhs - minReserve < 200 && f.squadCount < cfg.minSquadSize) {
    warnings.push('Low remaining discretionary budget after mandatory slot reserves');
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex h-[86vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#080d19] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-white">
              LIVE FRANCHISE SQUAD MANAGEMENT
            </h2>
            <p className="text-xs text-slate-400">
              Room Rules: {cfg.minSquadSize}–{cfg.maxSquadSize} Players • Max {cfg.maxOverseas} Overseas • Starting Purse {formatLakhs(cfg.startingPurseLakhs)}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close squads modal"
            onClick={() => setSquadModalOpen(false)}
            className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Franchise Selector Tabs */}
        <div className="grid grid-cols-5 lg:grid-cols-10 gap-1.5 border-b border-slate-800 px-6 py-3 shrink-0">
          {FRANCHISE_IDS.map((id) => {
            const fs = room.franchises[id];
            const active = selectedId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSelectedId(id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-500/15 text-white'
                    : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:text-white'
                }`}
              >
                <FranchiseLogo franchiseId={id} size="xs" />
                <span>{id}</span>
                <span className="font-mono-num text-[10px] text-amber-300">
                  ({fs.squadCount})
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Franchise Detail */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FranchiseLogo franchiseId={selectedId} size="lg" />
              <div>
                <h3 className="font-display text-3xl font-extrabold text-white">{meta.name}</h3>
                <div className="text-xs text-slate-400">
                  Controlled by {f.controllerName} {f.isAI ? `• AI Strategy: ${f.aiPersonality.replace(/_/g, ' ')}` : '• Human Manager'}
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5">
                <div className="text-[10px] uppercase text-slate-400">Remaining Purse</div>
                <div className="font-mono-num text-lg font-bold text-amber-400">
                  {formatCroresFull(f.remainingPurseLakhs)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5">
                <div className="text-[10px] uppercase text-slate-400">Spent</div>
                <div className="font-mono-num text-lg font-bold text-slate-200">
                  {formatCroresFull(f.spentLakhs)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5">
                <div className="text-[10px] uppercase text-slate-400">Squad Slots</div>
                <div className="font-mono-num text-lg font-bold text-white">
                  {f.squadCount} / {cfg.maxSquadSize}
                </div>
              </div>
            </div>
          </div>

          {/* Composition Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            {[
              ['Indian', f.indianCount],
              ['Overseas', `${f.overseasCount}/${cfg.maxOverseas}`],
              ['Batters', f.roleCounts.BATTER],
              ['Keepers', f.roleCounts.WICKETKEEPER],
              ['All-Rounders', f.roleCounts.ALL_ROUNDER],
              ['Bowlers', f.roleCounts.BOWLER],
              ['Pace Opts', f.paceCount],
              ['Spin Opts', f.spinCount],
            ].map(([label, val]) => (
              <div key={String(label)} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <div className="text-[10px] uppercase text-slate-400">{label}</div>
                <div className="font-mono-num text-lg font-bold text-white mt-0.5">{val}</div>
              </div>
            ))}
          </div>

          {/* Warnings */}
          {warnings.length > 0 ? (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                Squad Compliance & Balance Alerts
              </div>
              {warnings.map((w) => (
                <div key={w} className="text-xs text-amber-100/85 pl-5">
                  • {w}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 flex items-center gap-2 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              Squad meets minimum size and balanced role requirements.
            </div>
          )}

          {/* Signed Players List: Auction Purchases vs Retained / Traded */}
          {(() => {
            const auctionBought = f.players.filter((p) => p.acquisitionType === 'AUCTION_BOUGHT');
            const preAuction = f.players.filter((p) => p.acquisitionType !== 'AUCTION_BOUGHT');
            return (
              <div className="space-y-5">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 mb-2">
                    Auction Purchases ({auctionBought.length})
                  </h4>
                  {auctionBought.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 py-5 text-center text-xs text-slate-500">
                      No live auction purchases yet by {meta.name}.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {auctionBought.map((p) => (
                        <div
                          key={p.playerId}
                          className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-slate-900/75 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">{p.fullName}</div>
                            <div className="text-[10px] text-slate-400">
                              {p.role.replace('_', ' ')} • {p.isOverseas ? `Overseas (${p.nationality})` : 'India'}
                            </div>
                          </div>
                          <div className="font-mono-num text-xs font-bold text-amber-400 shrink-0 ml-2">
                            {formatLakhs(p.soldPriceLakhs)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                    Official Retained & Traded-In Core ({preAuction.length})
                  </h4>
                  {preAuction.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 py-5 text-center text-xs text-slate-500">
                      No pre-auction retained players in this mode.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {preAuction.map((p) => (
                        <div
                          key={p.playerId}
                          className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/55 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-white truncate">{p.fullName}</span>
                              <span
                                className={`rounded px-1.5 py-0.2 text-[9px] font-bold uppercase ${
                                  p.acquisitionType === 'TRADED_IN'
                                    ? 'bg-sky-500/20 text-sky-300'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {p.acquisitionType === 'TRADED_IN' ? 'TRADE' : 'RET'}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {p.role.replace('_', ' ')} • {p.isOverseas ? 'Overseas' : 'India'}
                            </div>
                          </div>
                          <div className="font-mono-num text-xs font-semibold text-slate-300 shrink-0 ml-2">
                            {formatLakhs(p.soldPriceLakhs)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
