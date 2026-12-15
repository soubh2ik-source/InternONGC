import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Download, Gauge, TrendingUp } from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock, RevealGrid } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { formatFlow, formatPressure, formatTemp } from '@core/engine/analytics.ts';

export function DashboardPage() {
  const {
    totalOilBopd,
    totalGasMmscmd,
    avgManifoldBar,
    equipment,
    installations,
    telemetrySeries,
    analytics,
    units,
    selectedInstallation,
  } = useTelemetry();

  const navigate = useNavigate();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const visibleEquipment =
    selectedInstallation === 'All Assets'
      ? equipment
      : equipment.filter((e) => e.installation === selectedInstallation);

  const maxTempUnit = [...visibleEquipment].sort((a, b) => b.tempC - a.tempC)[0];
  const runningCount = visibleEquipment.filter((e) => e.status === 'RUNNING').length;
  const faultCount = visibleEquipment.filter((e) => e.status === 'CRITICAL' || e.status === 'WARNING').length;

  const exportDashboardCsv = () => {
    const header = 'Time,Pressure_bar,Temperature_C,Oil_BOPD,Gas_MMSCMD,Anomaly\n';
    const body = telemetrySeries
      .map((p) => `${p.time},${p.pressureBar},${p.tempC},${p.oilBopd},${p.gasMmscmd},${p.isAnomaly ? 'YES' : 'NO'}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ongc-telemetry-snapshot.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // SVG chart coordinate helpers (viewBox 720 x 240)
  const chartW = 720;
  const chartH = 240;
  const padL = 48;
  const padR = 24;
  const padT = 26;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const minP = 110;
  const maxP = 175;
  const minT = 50;
  const maxT = 95;

  const xPos = (i: number) => padL + (i / Math.max(telemetrySeries.length - 1, 1)) * plotW;
  const yP = (p: number) => padT + ((maxP - Math.min(maxP, Math.max(minP, p))) / (maxP - minP)) * plotH;
  const yT = (t: number) => padT + ((maxT - Math.min(maxT, Math.max(minT, t))) / (maxT - minT)) * plotH;

  const pressurePath = telemetrySeries.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xPos(i).toFixed(1)},${yP(pt.pressureBar).toFixed(1)}`).join(' ');
  const tempPath = telemetrySeries.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xPos(i).toFixed(1)},${yT(pt.tempC).toFixed(1)}`).join(' ');

  const hhBandTop = yP(168);
  const hhBandBottom = yP(155);

  const activePoint = hoveredIdx !== null ? telemetrySeries[hoveredIdx] : telemetrySeries[telemetrySeries.length - 1];

  // Label only the highest anomaly peak in view so adjacent spikes never overlap
  let peakAnomalyIdx = -1;
  let peakAnomalyP = -Infinity;
  telemetrySeries.forEach((pt, idx) => {
    if (pt.isAnomaly && pt.pressureBar >= peakAnomalyP) {
      peakAnomalyP = pt.pressureBar;
      peakAnomalyIdx = idx;
    }
  });

  return (
    <ConsoleLayout
      eyebrow="LIVE OPERATIONS COCKPIT"
      title="Production & Telemetry Dashboard"
      subtitle="Real-time oil & gas output, equipment status, manifold pressure, and thermal operating envelopes across ONGC installations."
      actions={
        <>
          <button
            type="button"
            onClick={exportDashboardCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Snapshot (CSV)
          </button>
          <Link
            to="/analytics"
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            Open Analytics Engine
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </>
      }
    >
      {/* Unified Minimal KPI Bar */}
      <RevealGrid
        as="section"
        ariaLabel="Key production metrics"
        className="ongc-strip grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--ongc-border)]"
      >
        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--ongc-muted)]">
            <span>Crude Oil Output</span>
            <span className="font-mono">{analytics.targetAttainmentPct}%</span>
          </div>
          <div className="text-2xl font-bold font-display tabular-nums">{formatFlow(totalOilBopd, units.flow)}</div>
          <div className="text-xs font-mono" style={{ color: 'var(--ongc-status-ok)' }}>
            +{analytics.oilImprovementPct}% vs prior
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--ongc-muted)]">
            <span>Gas Export</span>
            <span className="font-mono">WC {analytics.currentWaterCutPct}%</span>
          </div>
          <div className="text-2xl font-bold font-display tabular-nums">
            {totalGasMmscmd} <span className="text-xs font-normal text-[var(--ongc-muted)]">MMSCMD</span>
          </div>
          <div className="text-xs font-mono" style={{ color: 'var(--ongc-status-ok)' }}>
            +{analytics.gasImprovementPct}% vs prior
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--ongc-muted)]">
            <span>Manifold Pressure</span>
            <span className="font-mono">Max 162</span>
          </div>
          <div className="text-2xl font-bold font-display tabular-nums">{formatPressure(avgManifoldBar, units.pressure)}</div>
          <div className="text-xs font-mono text-[var(--ongc-dim)]">
            {formatPressure(162 - avgManifoldBar, units.pressure)} headroom
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--ongc-muted)]">
            <span>Peak Temperature</span>
            <span className="font-mono">{maxTempUnit?.tag.split('-').pop() ?? 'K201'}</span>
          </div>
          <div
            className="text-2xl font-bold font-display tabular-nums"
            style={{ color: (maxTempUnit?.tempC ?? 0) >= 85 ? 'var(--ongc-status-warn)' : 'var(--ongc-ink)' }}
          >
            {formatTemp(maxTempUnit?.tempC ?? 88.6, units.temp)}
          </div>
          <div className="text-xs font-mono text-[var(--ongc-dim)]">
            Trip {formatTemp(maxTempUnit?.tripTempC ?? 95, units.temp)}
          </div>
        </div>

        <div className="p-5 space-y-1">
          <div className="flex items-center justify-between text-xs text-[var(--ongc-muted)]">
            <span>Active Units</span>
            <span className="font-mono">{analytics.currentAvailabilityPct}% avail</span>
          </div>
          <div className="text-2xl font-bold font-display tabular-nums">
            {runningCount}/{visibleEquipment.length}
            <span className="text-xs font-normal text-[var(--ongc-muted)] ml-1.5">online</span>
          </div>
          <div className="text-xs font-mono" style={{ color: faultCount > 0 ? 'var(--ongc-status-crit)' : 'var(--ongc-status-ok)' }}>
            {faultCount > 0 ? `${faultCount} units need review` : 'All units nominal'}
          </div>
        </div>
      </RevealGrid>

      {/* Main Chart + Installation Target Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <RevealBlock dir="left" delayMs={60} className="lg:col-span-8 p-6 ongc-panel space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Pressure &amp; Temperature Telemetry Trend</h2>
              <p className="text-xs text-[var(--ongc-muted)] mt-0.5">
                Solid blue: Manifold Pressure · Dashed: Flowline Temp · Shaded band: H/HH Pressure Alert Zone
              </p>
            </div>
            {activePoint && (
              <div className="px-3 py-1.5 rounded-lg border border-[var(--ongc-border)] bg-[var(--ongc-bg)] text-xs font-mono tabular-nums">
                <span className="text-[var(--ongc-muted)] mr-2">{activePoint.time} IST</span>
                <span className="mr-3" style={{ color: 'var(--ongc-status-info)' }}>
                  {formatPressure(activePoint.pressureBar, units.pressure)}
                </span>
                <span style={{ color: 'var(--ongc-coral)' }}>{formatTemp(activePoint.tempC, units.temp)}</span>
              </div>
            )}
          </div>

          <div tabIndex={0} role="region" aria-label="Pressure and temperature telemetry line chart" className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full min-w-[480px] h-60">
              {/* HH Warning Band */}
              <rect
                x={padL}
                y={hhBandTop}
                width={plotW}
                height={Math.max(4, hhBandBottom - hhBandTop)}
                fill="var(--ongc-coral-soft)"
              />
              <text x={padL + 8} y={hhBandBottom - 6} fontSize="12" fill="var(--ongc-coral)" fontFamily="monospace">
                H / HH PRESSURE ZONE (155–168 bar)
              </text>

              {/* Gridlines */}
              {[120, 135, 150, 165].map((pVal) => {
                const yy = yP(pVal);
                return (
                  <g key={pVal}>
                    <line x1={padL} y1={yy} x2={chartW - padR} y2={yy} stroke="var(--ongc-border)" strokeWidth="1" />
                    <text x={6} y={yy + 4} fontSize="12" fill="var(--ongc-muted)" fontFamily="monospace">
                      {pVal}
                    </text>
                  </g>
                );
              })}

              <path d={pressurePath} fill="none" stroke="var(--ongc-status-info)" strokeWidth="2.5" />
              <path d={tempPath} fill="none" stroke="var(--ongc-coral)" strokeWidth="2" strokeDasharray="6 4" />

              {telemetrySeries.map((pt, i) => {
                const cx = xPos(i);
                const cyP = yP(pt.pressureBar);
                return (
                  <g key={`${pt.time}-${i}`}>
                    {pt.isAnomaly && (
                      <>
                        <polygon
                          points={`${cx},${cyP - 8} ${cx + 8},${cyP} ${cx},${cyP + 8} ${cx - 8},${cyP}`}
                          fill="var(--ongc-status-crit)"
                        />
                        {i === peakAnomalyIdx && (
                          <text
                            x={i <= 1 ? Math.max(padL + 4, cx) : i >= telemetrySeries.length - 2 ? Math.min(chartW - padR - 4, cx) : cx}
                            y={Math.max(14, cyP - 12)}
                            textAnchor={i <= 1 ? 'start' : i >= telemetrySeries.length - 2 ? 'end' : 'middle'}
                            fontSize="12"
                            fill="var(--ongc-status-crit)"
                            fontFamily="monospace"
                          >
                            HH SPIKE ({pt.pressureBar})
                          </text>
                        )}
                      </>
                    )}
                    <circle
                      cx={cx}
                      cy={cyP}
                      r={hoveredIdx === i ? 6 : 4}
                      fill={hoveredIdx === i ? 'var(--ongc-cream)' : 'var(--ongc-status-info)'}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                    {i % 3 === 0 && (
                      <text x={cx - 14} y={chartH - 10} fontSize="12" fill="var(--ongc-muted)" fontFamily="monospace">
                        {pt.time}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </RevealBlock>

        {/* Installation Target Progress + Inline Recovery Note */}
        <RevealBlock dir="right" delayMs={120} className="lg:col-span-4 p-6 ongc-panel flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Installation Output vs. Target</h2>
              <p className="text-xs text-[var(--ongc-muted)] mt-0.5">Actual k BOPD vs planned daily target</p>
            </div>
            <div className="space-y-4">
              {installations.map((inst) => {
                const pct = Math.min(100, (inst.actualKbopd / inst.maxKbopd) * 100);
                const tgtPct = Math.min(100, (inst.targetKbopd / inst.maxKbopd) * 100);
                const variance = (((inst.actualKbopd - inst.targetKbopd) / inst.targetKbopd) * 100).toFixed(1);
                const positive = inst.actualKbopd >= inst.targetKbopd;
                return (
                  <div key={inst.id} className="space-y-1.5 text-xs">
                    <div className="flex justify-between font-mono">
                      <span className="font-sans font-medium text-[var(--ongc-ink)]">{inst.name}</span>
                      <span className="tabular-nums">
                        {inst.actualKbopd}k / {inst.targetKbopd}k{' '}
                        <span style={{ color: positive ? 'var(--ongc-status-ok)' : 'var(--ongc-status-warn)' }}>
                          ({positive ? '+' : ''}{variance}%)
                        </span>
                      </span>
                    </div>
                    <div className="relative h-2.5 rounded-full bg-[var(--ongc-bg-soft)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: positive ? 'var(--ongc-coral)' : 'var(--ongc-status-warn)',
                        }}
                      />
                      <div
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 w-0.5 bg-[var(--ongc-cream)]"
                        style={{ left: `${tgtPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--ongc-border)] space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--ongc-ink)]">
              <TrendingUp className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
              <span>Recovery Opportunity (+{analytics.whatIf.projectedGainPct}%)</span>
            </div>
            <p className="text-xs text-[var(--ongc-muted)] leading-relaxed">
              Recovering {analytics.currentDownHrs}h of downtime adds{' '}
              <span className="font-mono text-[var(--ongc-status-ok)]">+{analytics.totalDeferredBbl} BOPD</span>.
            </p>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ongc-coral)] hover:underline"
            >
              Simulate in Analytics Engine
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </RevealBlock>
      </div>

      {/* Machine & Equipment Status Grid (Minimal hairline grid, zero nested card clutter) */}
      <RevealBlock dir="up" delayMs={60}>
        <section className="ongc-strip">
          <div className="p-6 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ongc-border)]">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Machine &amp; Process Equipment</h2>
              <p className="text-xs text-[var(--ongc-muted)] mt-0.5">Select any unit to inspect live schematic &amp; sensors</p>
            </div>
            <Link to="/equipment" className="text-xs font-medium text-[var(--ongc-coral)] hover:underline">
              View All Diagnostics →
            </Link>
          </div>

          <RevealGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--ongc-border)]">
            {visibleEquipment.map((unit) => (
              <button
                key={unit.id}
                type="button"
                data-status={unit.status}
                onClick={() => navigate(`/equipment?unit=${unit.id}`)}
                className="ongc-severity-card text-left p-5 border-b border-[var(--ongc-border)] hover:bg-[var(--ongc-card-elevated)] transition-colors cursor-pointer space-y-3 focus-visible:outline-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[var(--ongc-muted)]">{unit.tag}</span>
                  <StatusBadge status={unit.status} />
                </div>
                <div className="text-sm font-semibold">{unit.name}</div>
                <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-xs font-mono tabular-nums text-[var(--ongc-ink)]">
                  <div>
                    <span className="text-[var(--ongc-dim)]">DISCH: </span>
                    {formatPressure(unit.dischargePBar, units.pressure)}
                  </div>
                  <div>
                    <span className="text-[var(--ongc-dim)]">TEMP: </span>
                    {formatTemp(unit.tempC, units.temp)}
                  </div>
                  <div>
                    <span className="text-[var(--ongc-dim)]">LOAD: </span>
                    {unit.loadPct}%
                  </div>
                  <div>
                    <span className="text-[var(--ongc-dim)]">VALVE: </span>
                    {unit.valveState}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[var(--ongc-dim)]">
                  <Gauge className="w-3.5 h-3.5 text-[var(--ongc-coral)] shrink-0" aria-hidden="true" />
                  <span className="truncate">{unit.note}</span>
                </div>
              </button>
            ))}
          </RevealGrid>
        </section>
      </RevealBlock>
    </ConsoleLayout>
  );
}
