import { useId } from 'react';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { HeroKineticText } from '@/components/effects/HeroKineticText.tsx';

export function OngcLogo({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  const { theme } = useTelemetry();
  const uid = useId().replace(/:/g, '');
  const useLightLogo = inverse || theme === 'obsidian';
  const inkColor = inverse ? '#F7F3F2' : 'var(--ongc-ink)';

  const toneId = `ongc-tone-${uid}`;
  const shadowId = `ongc-shadow-${uid}`;

  return (
    <div className="inline-flex items-center gap-3 select-none" style={{ color: inkColor }}>
      <svg
        width="38"
        height="38"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={toneId} x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
            {useLightLogo ? (
              <>
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="60%" stopColor="#F7F3F2" />
                <stop offset="100%" stopColor="#E6DAD8" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#2D2022" />
                <stop offset="55%" stopColor="#171011" />
                <stop offset="100%" stopColor="#0E0809" />
              </>
            )}
          </linearGradient>

          <filter id={shadowId} x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow
              dx="0"
              dy="1"
              stdDeviation="0.9"
              floodColor="#000000"
              floodOpacity={useLightLogo ? '0.45' : '0.12'}
            />
          </filter>
        </defs>

        <g filter={`url(#${shadowId})`}>
          {/* Left & Right Semi-Circular Outer Wings & Derrick Struts (transparent background) */}
          <path
            d="M 29.4 8.2 A 24 24 0 0 0 9.05 39 L 25.8 39 Z"
            stroke={`url(#${toneId})`}
            strokeWidth="2.4"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M 34.6 8.2 A 24 24 0 0 1 54.95 39 L 38.2 39 Z"
            stroke={`url(#${toneId})`}
            strokeWidth="2.4"
            strokeLinejoin="round"
            fill="none"
          />

          {/* Central Vertical Mast descending into Hub */}
          <path
            d="M 32 10.5 L 32 54"
            stroke={`url(#${toneId})`}
            strokeWidth="2.25"
            strokeLinecap="round"
          />

          {/* Slanted-Edge Lower Horizontal Shelf Bar */}
          <path
            d="M 10.8 42.1 L 53.2 42.1 L 52.1 44.4 L 11.9 44.4 Z"
            fill={`url(#${toneId})`}
          />

          {/* Symmetrical Concentric Ripple Arcs below Shelf */}
          <path
            d="M 29.6 44.0 A 9.8 13.2 0 0 0 22.3 53.8"
            stroke={`url(#${toneId})`}
            strokeWidth="2.35"
            strokeLinecap="butt"
            fill="none"
          />
          <path
            d="M 26.1 44.0 A 14.6 14.0 0 0 0 18.1 51.8"
            stroke={`url(#${toneId})`}
            strokeWidth="2.35"
            strokeLinecap="butt"
            fill="none"
          />
          <path
            d="M 34.4 44.0 A 9.8 13.2 0 0 1 41.7 53.8"
            stroke={`url(#${toneId})`}
            strokeWidth="2.35"
            strokeLinecap="butt"
            fill="none"
          />
          <path
            d="M 37.9 44.0 A 14.6 14.0 0 0 1 45.9 51.8"
            stroke={`url(#${toneId})`}
            strokeWidth="2.35"
            strokeLinecap="butt"
            fill="none"
          />

          {/* Bottom Solid Semicircular Base Hub */}
          <path
            d="M 27.3 56 A 4.7 4.7 0 0 1 36.7 56 Z"
            fill={`url(#${toneId})`}
          />
        </g>
      </svg>
      {!compact && (
        <span
          className="font-display text-base font-bold tracking-[0.14em] leading-none"
          style={{ color: inkColor }}
        >
          ONGC
        </span>
      )}
    </div>
  );
}

export function WaveContours() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 w-full h-full z-0 opacity-75"
      preserveAspectRatio="none"
      viewBox="0 0 1440 900"
      fill="none"
    >
      <path
        d="M-60 220 C 320 140, 640 310, 1020 180 C 1220 110, 1380 140, 1500 180"
        stroke="var(--ongc-wave)"
        strokeWidth="1"
      />
      <path
        d="M-60 470 C 280 540, 690 360, 1090 480 C 1280 535, 1400 490, 1500 450"
        stroke="var(--ongc-wave)"
        strokeWidth="1"
      />
      <path
        d="M-60 730 C 340 650, 740 820, 1180 710 C 1340 670, 1430 700, 1500 730"
        stroke="var(--ongc-wave)"
        strokeWidth="1"
      />
    </svg>
  );
}

export function Eyebrow({
  label,
  inverse = false,
  kinetic = false,
  replayTick = 0,
}: {
  label: string;
  inverse?: boolean;
  kinetic?: boolean;
  replayTick?: number;
}) {
  const animSuffix = replayTick % 2 === 0 ? 'A' : 'B';

  return (
    <div className="flex items-center gap-3">
      <span
        className="text-xs font-mono uppercase tracking-[0.18em] whitespace-nowrap"
        style={{ color: inverse ? '#CFC3C1' : 'var(--ongc-muted)' }}
      >
        {kinetic ? (
          <HeroKineticText
            text={label}
            mode="char"
            replayTick={replayTick}
            startDelayMs={30}
            stepDelayMs={11}
            durationMs={440}
          />
        ) : (
          label
        )}
      </span>
      <span
        className={kinetic ? 'h-px w-12 sm:w-16 ongc-hero-rule' : 'h-px w-12 sm:w-16'}
        style={{
          backgroundColor: inverse ? 'rgba(247, 243, 242, 0.30)' : 'var(--ongc-border-strong)',
          ...(kinetic
            ? {
                animationName: `ongcHeroRule${animSuffix}`,
                animationDuration: '540ms',
                animationDelay: '210ms',
              }
            : undefined),
        }}
      />
    </div>
  );
}
