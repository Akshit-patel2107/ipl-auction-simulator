import { Info } from 'lucide-react';
import type { PlayerRatingSummary } from '@shared/types';

export function PlayerRatingBadge({
  rating,
  size = 'md',
  onClick,
}: {
  rating?: PlayerRatingSummary | null;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}) {
  if (!rating) return null;

  const val = Math.max(0, Math.min(100, rating.overallRating));
  const strokeColor =
    val >= 85 ? '#f59e0b' : val >= 75 ? '#38bdf8' : val >= 65 ? '#34d399' : '#94a3b8';

  const dim = size === 'sm' ? 42 : size === 'lg' ? 76 : 56;
  const radius = size === 'sm' ? 16 : size === 'lg' ? 31 : 22;
  const strokeWidth = size === 'sm' ? 3.5 : size === 'lg' ? 5.5 : 4.5;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - val / 100);

  const confBadge =
    rating.confidence === 'HIGH'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
      : rating.confidence === 'MEDIUM'
        ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
        : 'bg-amber-500/15 text-amber-300 border-amber-500/35';

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      {...(onClick
        ? {
            type: 'button' as const,
            onClick,
            title: 'Click to view complete statistical rating breakdown',
          }
        : {})}
      className={`inline-flex items-center gap-2.5 text-left ${
        onClick
          ? 'group rounded-xl border border-white/15 bg-slate-900/70 hover:border-sky-400/60 hover:bg-slate-900 px-2.5 py-1.5 transition cursor-pointer'
          : ''
      }`}
    >
      <div className="relative shrink-0" style={{ width: dim, height: dim }}>
        <svg width={dim} height={dim} className="-rotate-90">
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            stroke="rgba(148,163,184,0.22)"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
            fill="none"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-mono-num font-black text-white leading-none ${
              size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-2xl' : 'text-base'
            }`}
          >
            {val}
          </span>
          {size !== 'sm' && <span className="text-[8px] font-semibold text-slate-400">/100</span>}
        </div>
      </div>

      {size !== 'sm' && (
        <div className="min-w-0">
          <div className="flex items-center gap-1 text-[11px] font-bold text-white">
            <span className="truncate">{rating.bandLabel}</span>
            {onClick && <Info className="w-3 h-3 text-sky-400 group-hover:text-sky-300 shrink-0" />}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold leading-none ${confBadge}`}>
              {rating.confidence === 'LIMITED' ? 'LIMITED DATA' : `${rating.confidence} CONF.`}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-slate-400 truncate max-w-[155px]">
            {rating.evaluatedCompetition}
          </div>
        </div>
      )}
    </Wrapper>
  );
}
