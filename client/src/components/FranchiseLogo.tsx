import { FRANCHISES } from '@shared/franchises';
import type { FranchiseId } from '@shared/types';

interface FranchiseLogoProps {
  franchiseId: FranchiseId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[9px]',
  sm: 'w-8 h-8 text-[10px]',
  md: 'w-11 h-11 text-xs',
  lg: 'w-16 h-16 text-base',
};

export function FranchiseLogo({ franchiseId, size = 'md', className = '' }: FranchiseLogoProps) {
  const meta = FRANCHISES[franchiseId];

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-lg font-display font-extrabold tracking-wider select-none shadow-md ${SIZE_MAP[size]} ${className}`}
      style={{
        background: `linear-gradient(135deg, ${meta.primaryColor} 0%, ${meta.secondaryColor} 100%)`,
        border: `1.5px solid ${meta.accentColor}88`,
        color: franchiseId === 'CSK' ? '#0f172a' : '#ffffff',
      }}
      title={meta.name}
    >
      <svg
        viewBox="0 0 40 40"
        className="absolute inset-0 h-full w-full opacity-20"
        aria-hidden="true"
      >
        <polygon points="20,2 37,11 37,29 20,38 3,29 3,11" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </svg>
      <span className="relative z-10 drop-shadow-sm">{meta.shortName}</span>
    </div>
  );
}
