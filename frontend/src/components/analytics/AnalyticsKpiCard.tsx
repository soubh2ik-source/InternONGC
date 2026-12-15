import React, { useId } from 'react';

export type KpiTone = 'coral' | 'positive' | 'neutral' | 'negative';

export interface AnalyticsKpiCardProps {
  icon: React.ReactNode;
  title: string;
  value: string;
  valueColor?: string;
  deltaText: string;
  deltaSubtext?: string;
  deltaTrend?: 'up' | 'down' | 'neutral';
  deltaColor?: string;
  subtitle: string;
  formula?: string;
  showFormula?: boolean;
  tone?: KpiTone;
  iconShape?: 'square' | 'circle';
  flushGraphic?: boolean;
  graphic?: React.ReactNode;
}

/**
 * Elevated SCADA KPI card with polarity-driven semantic styling
 * (positive=green, neutral=yellow, negative=red) in both dark & daylight modes.
 */
export function AnalyticsKpiCard({
  icon,
  title,
  value,
  valueColor,
  deltaText,
  deltaSubtext,
  deltaTrend = 'neutral',
  deltaColor,
  subtitle,
  formula,
  showFormula = false,
  tone = 'coral',
  iconShape = 'square',
  flushGraphic = false,
  graphic,
}: AnalyticsKpiCardProps) {
  const arrow = deltaTrend === 'up' ? '▲' : deltaTrend === 'down' ? '▼' : '';
  const semanticDeltaColor = deltaColor ?? 'var(--kpi-hex)';

  return (
    <div
      data-tone={tone}
      className="ongc-kpi-card p-5 flex flex-col justify-between min-h-[196px]"
    >
      <div className="relative z-10 flex items-start gap-3.5">
        <div
          className={`ongc-kpi-icon ${iconShape === 'circle' ? '!rounded-full !w-[42px] !h-[42px]' : ''}`}
          aria-hidden="true"
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-xs font-medium text-[var(--ongc-muted)]">{title}</div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span
              className="text-2xl font-bold font-display tabular-nums tracking-tight"
              style={valueColor ? { color: valueColor } : undefined}
            >
              {value}
            </span>
            <span className="h-5 w-px bg-[var(--ongc-border-strong)]" aria-hidden="true" />
            <div className="leading-tight">
              <div
                className="text-sm font-mono font-semibold tabular-nums flex items-center gap-1"
                style={{ color: semanticDeltaColor }}
              >
                {arrow && <span className="text-[10px]" aria-hidden="true">{arrow}</span>}
                <span>{deltaText}</span>
              </div>
              {deltaSubtext && (
                <div className="text-[11px] font-mono" style={{ color: semanticDeltaColor }}>
                  {deltaSubtext}
                </div>
              )}
            </div>
          </div>
          <div className="text-xs text-[var(--ongc-dim)] tabular-nums pt-0.5">{subtitle}</div>
        </div>
      </div>

      {showFormula && formula && (
        <div className="relative z-10 mt-3 pt-2 border-t border-[var(--ongc-border)] text-[11px] font-mono text-[var(--ongc-dim)]">
          {formula}
        </div>
      )}

      {graphic && (
        <div
          className={flushGraphic ? 'relative z-10 mt-2 -mx-5 -mb-5 overflow-hidden' : 'relative z-10 mt-3 pt-1'}
          aria-hidden="true"
        >
          {graphic}
        </div>
      )}
    </div>
  );
}

/** Semantic ascending, level, or descending sparkline trend matching Card 1. */
export function SparklineGraphic({
  priorValue,
  currentValue,
}: {
  priorValue: number;
  currentValue: number;
}) {
  const uid = useId().replace(/:/g, '');
  const gradId = `spark-fill-${uid}`;
  const pct = priorValue > 0 ? Math.max(-0.2, Math.min(0.25, (currentValue - priorValue) / priorValue)) : 0;
  const isNeutral = Math.abs(pct) <= 0.0005;
  const startY = isNeutral ? 30 : pct > 0 ? 46 : 16;
  const endY = isNeutral ? 30 : pct > 0 ? Math.round(28 - pct * 68) : Math.round(30 + Math.abs(pct) * 68);
  const w1Y = isNeutral ? 28 : Math.round(startY + (endY - startY) * 0.35);
  const w2Y = isNeutral ? 32 : Math.round(startY + (endY - startY) * 0.65);
  const linePath = `M 4 ${startY} C 48 ${startY - 2}, 72 ${w1Y - 4}, 110 ${w1Y} C 148 ${w1Y + 4}, 168 ${w2Y + 3}, 206 ${w2Y} C 244 ${w2Y - 3}, 276 ${endY + (pct >= 0 ? 4 : -4)}, 312 ${endY}`;
  const areaPath = `${linePath} L 312 56 L 4 56 Z`;

  return (
    <svg viewBox="0 0 320 56" className="w-full h-12 overflow-visible block">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="var(--kpi-hex)" stopOpacity="0.34" />
          <stop offset="100%" stopColor="var(--kpi-hex)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="var(--kpi-hex)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="110" cy={w1Y} r="2.5" fill="var(--kpi-hex)" opacity="0.6" />
      <circle cx="206" cy={w2Y} r="2.5" fill="var(--kpi-hex)" opacity="0.78" />
      <circle cx="312" cy={endY} r="6.5" fill="var(--kpi-hex)" opacity="0.22" />
      <circle cx="312" cy={endY} r="3.2" fill="var(--kpi-hex)" stroke="#ffffff" strokeWidth="1.2" />
    </svg>
  );
}

/** Semi-circular attainment dial gauge matching Card 2. */
export function GaugeArcGraphic({ pct }: { pct: number }) {
  const uid = useId().replace(/:/g, '');
  const arcGradId = `gauge-arc-${uid}`;
  const clamped = Math.max(0, Math.min(125, pct));
  const ratio = clamped / 125;
  const r = 46;
  const cx = 110;
  const cy = 62;
  const arcLen = Math.PI * r;
  const dashOffset = arcLen * (1 - ratio);
  const angleRad = Math.PI - ratio * Math.PI;
  const nx = cx + (r - 12) * Math.cos(angleRad);
  const ny = cy - (r - 12) * Math.sin(angleRad);

  return (
    <svg viewBox="0 0 220 68" className="w-44 h-12 mx-auto block overflow-visible">
      <defs>
        <linearGradient id={arcGradId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="var(--kpi-hex)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--kpi-hex)" />
        </linearGradient>
      </defs>
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="var(--ongc-border-strong)"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke={`url(#${arcGradId})`}
        strokeWidth="9"
        strokeLinecap="round"
        strokeDasharray={arcLen}
        strokeDashoffset={dashOffset}
      />
      <line
        x1={cx}
        y1={cy}
        x2={nx}
        y2={ny}
        stroke="var(--ongc-ink)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx={cx} cy={cy} r="4.2" fill="var(--kpi-hex)" stroke="var(--ongc-ink)" strokeWidth="1.2" />
    </svg>
  );
}

/** Circular droplet-above-ripples vector glyph matching Fluid Mix & Water Cut reference. */
export function FluidWaveDropletIcon() {
  const uid = useId().replace(/:/g, '');
  const dropGradId = `fluid-drop-${uid}`;

  return (
    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px] block" fill="none">
      <defs>
        <linearGradient id={dropGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="45%" stopColor="var(--kpi-hex)" stopOpacity="0.98" />
          <stop offset="100%" stopColor="var(--kpi-hex)" stopOpacity="0.72" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.8C12 2.8 7.5 8.1 7.5 11.2a4.5 4.5 0 0 0 9 0C16.5 8.1 12 2.8 12 2.8Z"
        fill={`url(#${dropGradId})`}
        stroke="var(--kpi-hex)"
        strokeWidth="1.1"
      />
      <path
        d="M10.4 9.7c-.4.65-.6 1.25-.55 1.9"
        stroke="#ffffff"
        strokeOpacity="0.55"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M5.5 16.9c1.45 0.9 2.9 0.9 4.35 0 1.45-0.9 2.9-0.9 4.35 0 1.45 0.9 2.9 0.9 4.35 0"
        stroke="var(--kpi-hex)"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
      <path
        d="M6.8 20c1.15 0.72 2.3 0.72 3.45 0 1.15-0.72 2.3-0.72 3.45 0 1.15 0.72 2.3 0.72 3.45 0"
        stroke="var(--kpi-hex)"
        strokeOpacity="0.78"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Flush multi-layer edge-to-edge fluid meniscus wave with semantic glow & micro-bubbles. */
export function WaterWaveGraphic({ waterCutPct }: { waterCutPct: number }) {
  const uid = useId().replace(/:/g, '');
  const backGradId = `wave-back-${uid}`;
  const frontGradId = `wave-front-${uid}`;
  const crest = Math.max(18, Math.min(34, 29 - (waterCutPct - 15) * 0.25));

  return (
    <svg viewBox="0 0 360 72" preserveAspectRatio="none" className="w-full h-16 block">
      <defs>
        <linearGradient id={backGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="var(--kpi-hex)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--kpi-hex)" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={frontGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="var(--kpi-hex)" stopOpacity="0.46" />
          <stop offset="55%" stopColor="var(--kpi-hex)" stopOpacity="0.20" />
          <stop offset="100%" stopColor="var(--kpi-hex)" stopOpacity="0.10" />
        </linearGradient>
      </defs>

      {/* Deep rear wave swelling */}
      <path
        d={`M 0 ${crest + 4} C 55 ${crest - 14}, 125 ${crest + 12}, 190 ${crest - 2} C 250 ${crest - 14}, 305 ${crest + 10}, 360 ${crest - 4} L 360 72 L 0 72 Z`}
        fill={`url(#${backGradId})`}
      />

      {/* Primary foreground fluid body */}
      <path
        d={`M 0 ${crest + 9} C 52 ${crest - 10}, 115 ${crest - 8}, 182 ${crest + 10} C 242 ${crest + 24}, 300 ${crest - 4}, 360 ${crest + 5} L 360 72 L 0 72 Z`}
        fill={`url(#${frontGradId})`}
      />

      {/* Subsurface refractive highlight ribbon */}
      <path
        d={`M 0 ${crest + 20} C 70 ${crest + 10}, 145 ${crest + 28}, 225 ${crest + 16} C 280 ${crest + 8}, 322 ${crest + 22}, 360 ${crest + 15}`}
        fill="none"
        stroke="var(--kpi-hex)"
        strokeOpacity="0.34"
        strokeWidth="1.2"
      />

      {/* Luminous fluid crest rim */}
      <path
        d={`M 0 ${crest + 9} C 52 ${crest - 10}, 115 ${crest - 8}, 182 ${crest + 10} C 242 ${crest + 24}, 300 ${crest - 4}, 360 ${crest + 5}`}
        fill="none"
        stroke="var(--kpi-hex)"
        strokeWidth="2.1"
        strokeOpacity="0.92"
      />
      <path
        d={`M 0 ${crest + 9} C 52 ${crest - 10}, 115 ${crest - 8}, 182 ${crest + 10} C 242 ${crest + 24}, 300 ${crest - 4}, 360 ${crest + 5}`}
        fill="none"
        stroke="#ffffff"
        strokeWidth="0.7"
        strokeOpacity="0.42"
      />

      {/* Subtle surface bubbles / droplets */}
      <circle cx="88" cy={crest + 6} r="2.2" fill="var(--kpi-hex)" fillOpacity="0.65" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="0.6" />
      <circle cx="282" cy={crest + 8} r="3.4" fill="var(--kpi-hex)" fillOpacity="0.38" stroke="var(--kpi-hex)" strokeOpacity="0.85" strokeWidth="0.9" />
      <circle cx="290" cy={crest + 3} r="1.4" fill="#ffffff" fillOpacity="0.65" />
      <circle cx="318" cy={crest + 12} r="1.8" fill="var(--kpi-hex)" fillOpacity="0.55" />
    </svg>
  );
}

/** Glowing linear availability progress track matching Card 4. */
export function AvailabilityBarGraphic({ pct }: { pct: number }) {
  const clamped = Math.max(4, Math.min(100, pct));
  return (
    <div className="pt-3 pb-2">
      <div className="relative h-2.5 w-full rounded-full bg-[var(--ongc-border)] overflow-visible">
        <div
          className="h-full rounded-full relative transition-all duration-300"
          style={{
            width: `${clamped}%`,
            background: 'linear-gradient(90deg, rgba(var(--kpi-rgb), 0.65) 0%, var(--kpi-hex) 100%)',
            boxShadow: '0 0 12px rgba(var(--kpi-rgb), 0.38)',
          }}
        >
          <span
            className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 border-white/90"
            style={{
              backgroundColor: 'var(--kpi-hex)',
              boxShadow: '0 0 8px var(--kpi-hex)',
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** 2.5D steel oil drum + fluid drop matching Card 5 (Deferred Loss). */
export function DeferredDrumGraphic() {
  return (
    <div className="flex justify-end">
      <svg viewBox="0 0 120 56" className="w-28 h-12 block overflow-visible">
        <ellipse cx="60" cy="48" rx="44" ry="5.5" fill="none" stroke="var(--kpi-hex)" strokeOpacity="0.30" strokeWidth="1" />
        <ellipse cx="60" cy="48" rx="28" ry="3.5" fill="var(--kpi-hex)" fillOpacity="0.14" />
        {/* Oil Drum Body */}
        <rect x="40" y="10" width="32" height="36" rx="4" fill="var(--ongc-bg-soft)" stroke="var(--kpi-hex)" strokeOpacity="0.82" strokeWidth="1.2" />
        <ellipse cx="56" cy="10" rx="16" ry="3.2" fill="var(--ongc-card-elevated)" stroke="var(--kpi-hex)" strokeWidth="1.1" />
        <line x1="40" y1="21" x2="72" y2="21" stroke="var(--kpi-hex)" strokeOpacity="0.62" strokeWidth="1.2" />
        <line x1="40" y1="33" x2="72" y2="33" stroke="var(--kpi-hex)" strokeOpacity="0.62" strokeWidth="1.2" />
        {/* Fluid Drop */}
        <path
          d="M 83 22 C 83 22 91 31 91 36.5 A 8 8 0 1 1 75 36.5 C 75 31 83 22 83 22 Z"
          fill="var(--kpi-hex)"
          fillOpacity="0.88"
        />
      </svg>
    </div>
  );
}

/** Ascending step equalizer recovery chart matching Card 6. */
export function RecoveryBarsGraphic({
  currentOil,
  projectedOil,
}: {
  currentOil: number;
  projectedOil: number;
}) {
  const gainRatio = currentOil > 0 ? Math.max(0.03, Math.min(0.4, (projectedOil - currentOil) / currentOil)) : 0.05;
  const barCount = 9;

  return (
    <div className="flex justify-end">
      <svg viewBox="0 0 190 48" className="w-48 h-11 block overflow-visible">
        {Array.from({ length: barCount }).map((_, idx) => {
          const t = (idx + 1) / barCount;
          const height = Math.round(10 + Math.pow(t, 1.45) * (24 + gainRatio * 28));
          const x = idx * 20 + 6;
          const y = 46 - height;
          const opacity = 0.25 + t * 0.72;
          return (
            <rect
              key={idx}
              x={x}
              y={y}
              width="12"
              height={Math.min(44, height)}
              rx="2"
              fill="var(--kpi-hex)"
              fillOpacity={opacity.toFixed(2)}
            />
          );
        })}
      </svg>
    </div>
  );
}

/** Subtle architectural offshore platform & atmospheric silhouette for the Analytics header. */
export function OffshoreHeaderSilhouette() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none hidden lg:block absolute -top-8 right-0 w-[520px] h-[160px] overflow-hidden opacity-35"
    >
      <div
        className="w-full h-full"
        style={{
          background:
            'radial-gradient(ellipse 65% 75% at 74% 48%, var(--ongc-coral-soft), transparent 72%)',
        }}
      />
      <svg
        viewBox="0 0 420 130"
        className="absolute inset-0 w-full h-full"
        fill="none"
      >
        <path
          d="M 190 112 L 420 112 M 238 112 L 245 78 L 365 78 L 372 112 M 262 78 L 262 56 L 348 56 L 348 78 M 292 56 L 298 18 L 310 18 L 316 56 M 295 36 L 313 36 M 296 46 L 312 46 M 348 64 L 385 40 L 388 43 M 248 64 L 222 50"
          stroke="var(--ongc-coral)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
        <circle cx="388" cy="39" r="3.5" fill="var(--ongc-coral)" fillOpacity="0.55" />
      </svg>
    </div>
  );
}
