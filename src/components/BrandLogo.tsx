import { useId } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'w-6 h-6', text: 'text-sm' },
  md: { box: 'w-8 h-8', text: 'text-xl' },
  lg: { box: 'w-10 h-10', text: 'text-2xl' },
};

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  const uid = useId();
  const bgId = `ce-bg-${uid}`;
  const accentId = `ce-accent-${uid}`;
  const { box, text } = SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={`${box} shrink-0 rounded-lg shadow-xs`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E3A5F" />
            <stop offset="100%" stopColor="#152B47" />
          </linearGradient>
          <linearGradient id={accentId} x1="16" y1="46" x2="48" y2="14" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill={`url(#${bgId})`} />
        <path
          d="M16 47V30C16 21.163 23.163 14 32 14C40.837 14 48 21.163 48 30V47"
          stroke="#FFFFFF"
          strokeOpacity="0.24"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M18 47H46"
          stroke="#FFFFFF"
          strokeOpacity="0.85"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M21 37L32 23L43 37"
          stroke={`url(#${accentId})`}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M32 24V42"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="32" cy="18" r="2.6" fill="#F59E0B" />
      </svg>
      {showWordmark && (
        <span className={`font-display ${text} font-semibold tracking-tight leading-none whitespace-nowrap`}>
          <span className="text-[#1E3A5F]">Craft</span>
          <span className="text-[#B45309]">Elevate</span>
        </span>
      )}
    </span>
  );
}
