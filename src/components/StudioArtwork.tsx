import React, { useState } from 'react';

interface StudioArtworkProps {
  src?: string | null;
  title: string;
  subtitle?: string;
  accentColor?: string;
  className?: string;
  compact?: boolean;
}

/**
 * Resilient media cover component:
 * Displays generated studio photography when available and seamlessly falls back
 * to an architectural acoustic hardware plate with unique geometric frequency rings.
 */
export const StudioArtwork: React.FC<StudioArtworkProps> = ({
  src,
  title,
  subtitle,
  accentColor = '#3B82F6',
  className = 'aspect-square w-full',
  compact = false,
}) => {
  const [failed, setFailed] = useState(false);

  const initials = title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) % 360;
  }
  const ringCount = 3 + (hash % 3);

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#0A0E17] ${className}`}>
        <img
          src={src}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.08)',
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-[#0A0E17] select-none ${className}`}
      style={{
        backgroundImage: `radial-gradient(circle at 80% 20%, ${accentColor}33 0%, rgba(10,14,23,0.96) 62%)`,
        boxShadow: 'inset 0 0 0 1px rgba(148,163,184,0.16)',
      }}
    >
      <svg
        viewBox="0 0 200 200"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`grad-${hash}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.65" />
            <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        {Array.from({ length: ringCount }).map((_, idx) => (
          <circle
            key={idx}
            cx="132"
            cy="68"
            r={28 + idx * 24}
            fill="none"
            stroke={`url(#grad-${hash})`}
            strokeWidth="1"
          />
        ))}
        <line x1="16" y1="160" x2="184" y2="160" stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
        <line x1="16" y1="168" x2="112" y2="168" stroke={accentColor} strokeWidth="2" />
      </svg>

      <div className={`relative z-10 flex items-center justify-between ${compact ? 'p-2' : 'p-3.5'}`}>
        <span
          className="h-2 w-2 rounded-xs"
          style={{ backgroundColor: accentColor }}
          aria-hidden="true"
        />
        {!compact && (
          <span className="font-mono text-[10px] tracking-widest text-slate-400">
            POLO ENERGY
          </span>
        )}
      </div>

      <div className={`relative z-10 ${compact ? 'p-2' : 'p-3.5'}`}>
        <div
          className={`font-display font-bold tracking-tight text-white/95 leading-none ${
            compact ? 'text-base' : 'text-2xl'
          }`}
        >
          {initials}
        </div>
        {!compact && subtitle && (
          <div className="mt-1 truncate text-[11px] text-slate-300/80">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};
