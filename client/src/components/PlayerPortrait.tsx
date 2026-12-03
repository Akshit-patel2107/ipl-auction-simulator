import { useState } from 'react';
import type { PlayerRecord } from '@shared/types';

const COUNTRY_BADGES: Record<string, { flag: string; code: string }> = {
  India: { flag: '🇮🇳', code: 'IND' },
  Australia: { flag: '🇦🇺', code: 'AUS' },
  England: { flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', code: 'ENG' },
  'New Zealand': { flag: '🇳🇿', code: 'NZ' },
  'South Africa': { flag: '🇿🇦', code: 'SA' },
  'West Indies': { flag: '🌴', code: 'WI' },
  'Sri Lanka': { flag: '🇱🇰', code: 'SL' },
  Afghanistan: { flag: '🇦🇫', code: 'AFG' },
  Bangladesh: { flag: '🇧🇩', code: 'BAN' },
  Ireland: { flag: '🇮🇪', code: 'IRE' },
  Zimbabwe: { flag: '🇿🇼', code: 'ZIM' },
  Namibia: { flag: '🇳🇦', code: 'NAM' },
  Nepal: { flag: '🇳🇵', code: 'NEP' },
  USA: { flag: '🇺🇸', code: 'USA' },
  Scotland: { flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', code: 'SCO' },
  Singapore: { flag: '🇸🇬', code: 'SGP' },
  Netherlands: { flag: '🇳🇱', code: 'NED' },
};

export function getCountryMeta(nationality: string): { flag: string; code: string } {
  return COUNTRY_BADGES[nationality] ?? { flag: '🏏', code: nationality.slice(0, 3).toUpperCase() };
}

export function PlayerPortrait({
  player,
  size = 'md',
}: {
  player: PlayerRecord;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const initials = player.fullName
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const dims =
    size === 'xs'
      ? 'h-10 w-10 text-sm rounded-lg'
      : size === 'sm'
        ? 'h-14 w-14 text-lg rounded-xl'
        : size === 'md'
          ? 'h-20 w-20 text-2xl rounded-2xl'
          : 'h-24 w-24 sm:h-28 sm:w-28 text-3xl rounded-2xl';

  const country = getCountryMeta(player.nationality);
  const showImage = Boolean(player.imageUrl) && !imgFailed;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-sky-300/35 bg-gradient-to-br from-[#0b2459] to-[#081533] shadow-lg ${dims}`}
      title={showImage ? `${player.fullName} (Verified Wikipedia Portrait)` : `${player.fullName} (Photo unavailable)`}
    >
      {showImage ? (
        <img
          src={player.imageUrl!}
          alt={player.fullName}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-display font-extrabold tracking-wide text-white">
          {initials}
        </div>
      )}
      <span className="absolute bottom-0.5 right-0.5 rounded bg-slate-950/85 px-1 py-0.5 text-[9px] font-bold text-sky-200 border border-white/15 leading-none">
        {country.code}
      </span>
    </div>
  );
}
