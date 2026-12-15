import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Calculator,
  ChevronRight,
  Crosshair,
  Cylinder,
  Download,
  FileSpreadsheet,
  Gauge,
  Network,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import {
  AnalyticsKpiCard,
  AvailabilityBarGraphic,
  DeferredDrumGraphic,
  FluidWaveDropletIcon,
  GaugeArcGraphic,
  OffshoreHeaderSilhouette,
  RecoveryBarsGraphic,
  SparklineGraphic,
  WaterWaveGraphic,
} from '@/components/analytics/AnalyticsKpiCard.tsx';
import { RevealBlock, RevealGrid } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import {
  classifyDeferredLossTone,
  classifyKpiPolarity,
  computeClusterAnalytics,
  parseCsvDataset,
} from '@core/engine/analytics.ts';
import type { AnalyticsInputRow } from '@core/types/monitoring.ts';

const BENCHMARK_SAMPLE: AnalyticsInputRow[] = [
  {
    id: 'MH-14',
    name: 'Mumbai High Well MH-14',
    priorOilBopd: 1720,
    oilBopd: 1840,
    priorWaterBwpd: 380,
    waterBwpd: 300,
    priorGasMmscfd: 1.42,
    gasMmscfd: 1.56,
    whpBar: 142.4,
    tempC: 68.2,
    priorDownHrs: 1.5,
    downHrs: 0.0,
  },
  {
    id: 'MH-18',
    name: 'Mumbai High Well MH-18',
    priorOilBopd: 1350,
    oilBopd: 1420,
    priorWaterBwpd: 450,
    waterBwpd: 410,
    priorGasMmscfd: 2.1,
    gasMmscfd: 2.18,
    whpBar: 131.5,
    tempC: 65.4,
    priorDownHrs: 2.0,
    downHrs: 0.5,
  },
  {
    id: 'MH-22',
    name: 'Mumbai High Well MH-22',
    priorOilBopd: 980,
    oilBopd: 910,
    priorWaterBwpd: 220,
    waterBwpd: 290,
    priorGasMmscfd: 1.08,
    gasMmscfd: 1.01,
    whpBar: 114.2,
    tempC: 64.0,
    priorDownHrs: 0.5,
    downHrs: 2.5,
  },
];

const SAMPLE_CSV_TEMPLATE = `well_id,prior_oil_bopd,oil_bopd,prior_water_bwpd,water_bwpd,prior_gas_mmscfd,gas_mmscfd,whp_bar,temp_c,prior_down_hrs,down_hrs
MH-14,1720,1840,380,300,1.42,1.56,142.4,68.2,1.5,0.0
MH-18,1350,1420,450,410,2.10,2.18,131.5,65.4,2.0,0.5
MH-22,980,910,220,290,1.08,1.01,114.2,64.0,0.5,2.5`;

type SortKey = 'id' | 'oilBopd' | 'oilChangePct' | 'waterCutPct' | 'availabilityPct' | 'deferredBbl';

export function AnalyticsPage() {
  const { wells, equipment, whatIf, setWhatIf } = useTelemetry();

  const [sourceMode, setSourceMode] = useState<'sample' | 'live' | 'csv'>('sample');
  const [customRows, setCustomRows] = useState<AnalyticsInputRow[]>(BENCHMARK_SAMPLE);
  const [customTarget, setCustomTarget] = useState<number>(4100);
  const [csvText, setCsvText] = useState<string>(SAMPLE_CSV_TEMPLATE);
  const [csvError, setCsvError] = useState<string>('');
  const [showFormulas, setShowFormulas] = useState<boolean>(false);
  const [sortKey, setSortKey] = useState<SortKey>('deferredBbl');
  const [sortDir, setSortDir] = useState<'ascending' | 'descending'>('descending');

  const activeRows: AnalyticsInputRow[] = useMemo(() => {
    if (sourceMode === 'live') return wells;
    if (sourceMode === 'csv') return customRows;
    return BENCHMARK_SAMPLE;
  }, [sourceMode, wells, customRows]);

  const effectiveTarget = sourceMode === 'live' ? 7750 : customTarget;

  const result = useMemo(
    () => computeClusterAnalytics(activeRows, effectiveTarget, equipment, whatIf),
    [activeRows, effectiveTarget, equipment, whatIf]
  );

  const sortedWells = useMemo(() => {
    const factor = sortDir === 'ascending' ? 1 : -1;
    return [...result.perWell].sort((a, b) => {
      if (sortKey === 'id') return factor * a.id.localeCompare(b.id);
      return factor * (a[sortKey] - b[sortKey]);
    });
  }, [result.perWell, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'ascending' ? 'descending' : 'ascending'));
    } else {
      setSortKey(key);
      setSortDir('descending');
    }
  };

  const handleCsvApply = (text: string) => {
    const parsed = parseCsvDataset(text);
    if (parsed.error) {
      setCsvError(parsed.error);
      return;
    }
    setCsvError('');
    setCustomRows(parsed.rows);
    setSourceMode('csv');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result ?? '');
      setCsvText(txt);
      handleCsvApply(txt);
    };
    reader.readAsText(file);
  };

  const exportCalculations = (format: 'json' | 'csv') => {
    if (format === 'json') {
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ongc-analytics-report.json';
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const header = 'Well_ID,Prior_Oil_BOPD,Current_Oil_BOPD,Oil_Change_Pct,Prior_WC_Pct,Current_WC_Pct,WC_Shift_pp,Availability_Pct,Deferred_Oil_bbl,GOR_scf_bbl\n';
    const body = result.perWell
      .map(
        (w) =>
          `${w.id},${w.priorOilBopd},${w.oilBopd},${w.oilChangePct},${w.priorWaterCutPct},${w.waterCutPct},${w.waterCutShiftPp},${w.availabilityPct},${w.deferredBbl},${w.gorScfBbl}`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ongc-analytics-calculations.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ConsoleLayout
      eyebrow="CORE ANALYTICS & CALCULATION ENGINE"
      title="Production Calculations, Percentages & Optimization"
      titleNode={
        <>
          Production Calculations, Percentages <span style={{ color: 'var(--ongc-coral)' }}>&amp;</span> Optimization
        </>
      }
      headerBackdrop={<OffshoreHeaderSilhouette />}
      subtitle="Ingests live telemetry or uploaded CSV production logs to calculate exact variances, water-cut shifts, deferred barrels, thermal headroom, and simulated improvement percentages."
      actions={
        <>
          <button
            type="button"
            onClick={() => setShowFormulas((v) => !v)}
            aria-pressed={showFormulas}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-[var(--ongc-border-strong)] bg-[var(--ongc-card)] hover:bg-[var(--ongc-card-elevated)] cursor-pointer transition-colors"
          >
            <Calculator className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
            {showFormulas ? 'Hide Formulas' : 'Show Formulas'}
          </button>
          <button
            type="button"
            onClick={() => exportCalculations('csv')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-[var(--ongc-border-strong)] bg-[var(--ongc-card)] hover:bg-[var(--ongc-card-elevated)] cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[var(--ongc-muted)]" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportCalculations('json')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] text-[var(--ongc-ink)] hover:brightness-110 cursor-pointer transition-all"
            style={{ boxShadow: '0 0 18px -6px var(--ongc-coral-soft)' }}
          >
            <Download className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
            Export JSON Report
          </button>
        </>
      }
    >
      {/* Dataset & Target Toolbar */}
      <RevealBlock dir="up" delayMs={0}>
        <section className="ongc-kpi-toolbar p-3.5 sm:p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="Analytics dataset source">
            <button
              type="button"
              onClick={() => setSourceMode('sample')}
              aria-pressed={sourceMode === 'sample'}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer transition-all ${
                sourceMode === 'sample'
                  ? 'ongc-active-pill'
                  : 'border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Benchmark Sample (3 Wells)
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('live')}
              aria-pressed={sourceMode === 'live'}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer transition-all ${
                sourceMode === 'live'
                  ? 'ongc-active-pill'
                  : 'border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
              }`}
            >
              <Network className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Live Cluster ({wells.length} Wells)
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('csv')}
              aria-pressed={sourceMode === 'csv'}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer transition-all ${
                sourceMode === 'csv'
                  ? 'ongc-active-pill'
                  : 'border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
              }`}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Upload / Paste CSV
            </button>
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <label htmlFor="daily-target-input" className="font-mono text-[var(--ongc-muted)]">
              Daily Target (BOPD)
            </label>
            <div className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-full border border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)]">
              <input
                id="daily-target-input"
                type="number"
                min={100}
                step={50}
                value={effectiveTarget}
                disabled={sourceMode === 'live'}
                onChange={(e) => setCustomTarget(Number(e.target.value) || 4100)}
                className="w-20 bg-transparent font-mono font-semibold tabular-nums text-[var(--ongc-ink)] focus:outline-none disabled:opacity-60"
              />
              <span
                className="w-6 h-6 rounded-full inline-flex items-center justify-center bg-[var(--ongc-coral-soft)] text-[var(--ongc-coral)]"
                aria-hidden="true"
              >
                <Target className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>

        {/* CSV Upload / Editor Panel when CSV mode active */}
        {sourceMode === 'csv' && (
          <div className="pt-4 border-t border-[var(--ongc-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[var(--ongc-muted)]">
                <FileSpreadsheet className="w-4 h-4 text-[var(--ongc-coral)]" aria-hidden="true" />
                Paste CSV rows or upload a `.csv` file to calculate exact percentages &amp; optimization impact.
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--ongc-border-strong)] text-xs font-medium cursor-pointer hover:bg-[var(--ongc-bg-soft)]">
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload CSV File
                <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="sr-only" />
              </label>
            </div>
            <label htmlFor="csv-paste-area" className="sr-only">
              CSV production dataset
            </label>
            <textarea
              id="csv-paste-area"
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full p-3 font-mono text-xs ongc-field"
            />
            {csvError && (
              <p role="alert" className="text-xs font-mono text-[var(--ongc-status-crit)]">
                {csvError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleCsvApply(csvText)}
                className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
              >
                Recalculate From CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setCsvText(SAMPLE_CSV_TEMPLATE);
                  handleCsvApply(SAMPLE_CSV_TEMPLATE);
                }}
                className="px-4 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] cursor-pointer"
              >
                Load Sample CSV
              </button>
            </div>
          </div>
        )}
        </section>
      </RevealBlock>

      {/* Calculated Summary Cards (Semantic Green=Positive, Yellow=Neutral, Red=Negative in Dark & Daylight) */}
      <RevealGrid
        as="section"
        ariaLabel="Calculated analytics summary"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
      >
        <AnalyticsKpiCard
          tone={classifyKpiPolarity(result.oilImprovementPct)}
          icon={<Cylinder className="w-[18px] h-[18px]" />}
          title="Oil Output & Period Gain"
          value={`${result.currentOilBopd.toLocaleString()} BOPD`}
          deltaText={`${result.oilImprovementPct >= 0 ? '+' : ''}${result.oilImprovementPct}%`}
          deltaTrend={result.oilImprovementPct > 0.05 ? 'up' : result.oilImprovementPct < -0.05 ? 'down' : 'neutral'}
          subtitle={`Prior: ${result.priorOilBopd.toLocaleString()} BOPD (${result.oilDeltaBopd >= 0 ? '+' : ''}${result.oilDeltaBopd} BOPD)`}
          formula={`(${result.currentOilBopd} − ${result.priorOilBopd}) / ${result.priorOilBopd} × 100`}
          showFormula={showFormulas}
          graphic={<SparklineGraphic priorValue={result.priorOilBopd} currentValue={result.currentOilBopd} />}
        />

        <AnalyticsKpiCard
          tone={classifyKpiPolarity(result.targetVariancePct)}
          icon={<Crosshair className="w-[18px] h-[18px]" />}
          title="Target Attainment & Variance"
          value={`${result.targetAttainmentPct}%`}
          deltaText={`${result.targetVariancePct >= 0 ? '+' : ''}${result.targetVariancePct}%`}
          deltaSubtext="vs plan"
          deltaTrend={result.targetVariancePct > 0.05 ? 'up' : result.targetVariancePct < -0.05 ? 'down' : 'neutral'}
          subtitle={`Plan: ${result.targetOilBopd.toLocaleString()} BOPD · Gas ${result.currentGasMmscfd} MMSCFD`}
          formula={`(${result.currentOilBopd} / ${result.targetOilBopd}) × 100 = ${result.targetAttainmentPct}%`}
          showFormula={showFormulas}
          graphic={<GaugeArcGraphic pct={result.targetAttainmentPct} />}
        />

        <AnalyticsKpiCard
          tone={classifyKpiPolarity(-result.waterCutShiftPp)}
          iconShape="circle"
          flushGraphic
          icon={<FluidWaveDropletIcon />}
          title="Fluid Mix & Water Cut"
          value={`${result.currentWaterCutPct}% WC`}
          deltaText={`${result.waterCutShiftPp > 0 ? '+' : ''}${result.waterCutShiftPp} pp`}
          deltaSubtext={`(${result.waterCutRelativeReductionPct}% rel.)`}
          deltaTrend={result.waterCutShiftPp < -0.05 ? 'down' : result.waterCutShiftPp > 0.05 ? 'up' : 'neutral'}
          subtitle={`Gross: ${result.currentGrossBlpd.toLocaleString()} BLPD · GOR: ${result.currentGorScfBbl.toLocaleString()} scf/bbl`}
          formula={`Water / (Oil + Water) × 100 · Prior WC: ${result.priorWaterCutPct}%`}
          showFormula={showFormulas}
          graphic={<WaterWaveGraphic waterCutPct={result.currentWaterCutPct} />}
        />

        <AnalyticsKpiCard
          tone={classifyKpiPolarity(result.availabilityDiffPp)}
          icon={<Gauge className="w-[18px] h-[18px]" />}
          title="Fleet Availability"
          value={`${result.currentAvailabilityPct}%`}
          deltaText={`${result.availabilityDiffPp >= 0 ? '+' : ''}${result.availabilityDiffPp} pp`}
          deltaTrend={result.availabilityDiffPp > 0.05 ? 'up' : result.availabilityDiffPp < -0.05 ? 'down' : 'neutral'}
          subtitle={`Downtime: ${result.currentDownHrs}h (prior ${result.priorDownHrs}h across ${result.assetCount} wells)`}
          formula={`(${result.assetCount * 24} − ${result.currentDownHrs}) / ${result.assetCount * 24} × 100`}
          showFormula={showFormulas}
          graphic={<AvailabilityBarGraphic pct={result.currentAvailabilityPct} />}
        />

        <AnalyticsKpiCard
          tone={classifyDeferredLossTone(result.totalDeferredBbl, result.deferralRatePct)}
          icon={<Cylinder className="w-[18px] h-[18px]" />}
          title="Deferred Production Loss"
          value={`${result.totalDeferredBbl} bbl`}
          valueColor="var(--kpi-hex)"
          deltaText={`${result.deferralRatePct}% loss`}
          subtitle={`Theoretical Potential: ${result.theoreticalPotentialBbl.toLocaleString()} BOPD`}
          formula="Σ (Oil / (24 − DownHrs) × DownHrs)"
          showFormula={showFormulas}
          graphic={<DeferredDrumGraphic />}
        />

        <AnalyticsKpiCard
          tone={classifyKpiPolarity(result.whatIf.projectedGainPct)}
          icon={<ShieldCheck className="w-[18px] h-[18px]" />}
          title="Simulated Recovery Potential"
          value={`${result.whatIf.projectedOilBopd.toLocaleString()} BOPD`}
          deltaText={`${result.whatIf.projectedGainPct >= 0 ? '+' : ''}${result.whatIf.projectedGainPct}%`}
          deltaTrend={result.whatIf.projectedGainPct > 0.05 ? 'up' : result.whatIf.projectedGainPct < -0.05 ? 'down' : 'neutral'}
          subtitle={`+${result.whatIf.totalProjectedGainBbl} BOPD uplift · Var: ${result.whatIf.projectedTargetVariancePct >= 0 ? '+' : ''}${result.whatIf.projectedTargetVariancePct}%`}
          formula={`Downtime +${result.whatIf.recoveredDowntimeBbl} + WC +${result.whatIf.waterCutGainBbl} + Lift +${result.whatIf.liftGainBbl}`}
          showFormula={showFormulas}
          graphic={
            <RecoveryBarsGraphic
              currentOil={result.currentOilBopd}
              projectedOil={result.whatIf.projectedOilBopd}
            />
          }
        />
      </RevealGrid>

      {/* What-If Optimization Sliders + Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <RevealBlock dir="left" delayMs={60} className="lg:col-span-5 p-6 ongc-kpi-card space-y-5">
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[var(--ongc-coral-soft)] text-[var(--ongc-coral)] inline-flex items-center justify-center" aria-hidden="true">
                <BarChart3 className="w-4 h-4" />
              </span>
              <h2 className="text-base font-semibold tracking-tight">What-If Improvement Simulator</h2>
            </div>
            <button
              type="button"
              onClick={() => setWhatIf({ recoverDowntimePct: 100, reduceWaterCutPp: 0, liftOptimizationPct: 0 })}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="relative z-10 space-y-4 text-xs">
            <div className="space-y-2">
              <div className="flex justify-between font-mono">
                <label htmlFor="sim-downtime" className="text-[var(--ongc-muted)]">Recover Well Downtime</label>
                <span className="tabular-nums font-semibold text-[var(--ongc-ink)]">
                  {whatIf.recoverDowntimePct}% (+{result.whatIf.recoveredDowntimeBbl} BOPD)
                </span>
              </div>
              <input
                id="sim-downtime"
                type="range"
                min={0}
                max={100}
                step={10}
                value={whatIf.recoverDowntimePct}
                onChange={(e) => setWhatIf((p) => ({ ...p, recoverDowntimePct: Number(e.target.value) }))}
                className="ongc-slider"
                style={{ '--slider-pct': `${whatIf.recoverDowntimePct}%` } as React.CSSProperties}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between font-mono">
                <label htmlFor="sim-watercut" className="text-[var(--ongc-muted)]">Reduce Water Cut (pp)</label>
                <span className="tabular-nums font-semibold text-[var(--ongc-ink)]">
                  -{whatIf.reduceWaterCutPp} pp (+{result.whatIf.waterCutGainBbl} BOPD)
                </span>
              </div>
              <input
                id="sim-watercut"
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={whatIf.reduceWaterCutPp}
                onChange={(e) => setWhatIf((p) => ({ ...p, reduceWaterCutPp: Number(e.target.value) }))}
                className="ongc-slider"
                style={{ '--slider-pct': `${(whatIf.reduceWaterCutPp / 8) * 100}%` } as React.CSSProperties}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between font-mono">
                <label htmlFor="sim-lift" className="text-[var(--ongc-muted)]">ESP / Gas-Lift Optimization</label>
                <span className="tabular-nums font-semibold text-[var(--ongc-ink)]">
                  +{whatIf.liftOptimizationPct}% (+{result.whatIf.liftGainBbl} BOPD)
                </span>
              </div>
              <input
                id="sim-lift"
                type="range"
                min={0}
                max={15}
                step={1}
                value={whatIf.liftOptimizationPct}
                onChange={(e) => setWhatIf((p) => ({ ...p, liftOptimizationPct: Number(e.target.value) }))}
                className="ongc-slider"
                style={{ '--slider-pct': `${(whatIf.liftOptimizationPct / 15) * 100}%` } as React.CSSProperties}
              />
            </div>
          </div>

          <div className="relative z-10 pt-4 border-t border-[var(--ongc-border)] grid grid-cols-3 gap-3 text-xs font-mono">
            <div>
              <div className="text-[var(--ongc-dim)]">PROJ. OIL</div>
              <div className="font-semibold tabular-nums mt-0.5">{result.whatIf.projectedOilBopd}</div>
            </div>
            <div>
              <div className="text-[var(--ongc-dim)]">AVAILABILITY</div>
              <div className="font-semibold tabular-nums mt-0.5">{result.whatIf.projectedAvailabilityPct}%</div>
            </div>
            <div>
              <div className="text-[var(--ongc-dim)]">WATER CUT</div>
              <div className="font-semibold tabular-nums mt-0.5">{result.whatIf.projectedWaterCutPct}%</div>
            </div>
          </div>
        </RevealBlock>

        {/* Actionable Recommendations */}
        <RevealBlock dir="right" delayMs={120} className="lg:col-span-7 ongc-kpi-card p-6 flex flex-col">
          <div className="relative z-10 flex items-center justify-between gap-2 pb-4 border-b border-[var(--ongc-border)]">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[var(--ongc-coral-soft)] text-[var(--ongc-coral)] inline-flex items-center justify-center" aria-hidden="true">
                <Sparkles className="w-4 h-4" />
              </span>
              <h2 className="text-base font-semibold tracking-tight">Calculated Improvement Actions</h2>
            </div>
            <Sliders className="w-3.5 h-3.5 text-[var(--ongc-dim)]" aria-hidden="true" />
          </div>

          <div className="relative z-10 divide-y divide-[var(--ongc-border)] flex-1">
            {result.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="py-4 first:pt-3.5 last:pb-1 flex items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span
                      className="font-semibold tracking-wider"
                      style={{
                        color: rec.priority === 'HIGH' ? 'var(--ongc-status-crit)' : rec.priority === 'MEDIUM' ? 'var(--ongc-status-warn)' : 'var(--ongc-status-ok)',
                      }}
                    >
                      {rec.priority}
                    </span>
                    <span className="text-[var(--ongc-dim)]">—</span>
                    <span className="font-semibold text-[var(--ongc-ink)]">{rec.asset}</span>
                    <span className="text-[var(--ongc-dim)]">·</span>
                    <span className="text-[var(--ongc-coral)]">{rec.projectedImpact}</span>
                  </div>
                  <div className="text-sm font-semibold">{rec.title}</div>
                  <p className="text-xs text-[var(--ongc-muted)]">{rec.rationale}</p>
                </div>
                <Link
                  to={rec.targetRoute}
                  aria-label={`Inspect ${rec.asset}: ${rec.title}`}
                  className="w-8 h-8 rounded-full border border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)] inline-flex items-center justify-center shrink-0 transition-colors"
                >
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </RevealBlock>
      </div>

      {/* Per-Well Analytical Breakdown Table (Accessible Sortable Table) */}
      <RevealBlock dir="up" delayMs={60}>
        <section className="p-6 ongc-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold tracking-tight">Per-Well Performance, Percentage Change &amp; Deferral Table</h2>
          <span className="text-xs font-mono text-[var(--ongc-muted)]">Click column headers to sort</span>
        </div>

        <div tabIndex={0} role="region" aria-labelledby="analytics-table-caption" className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[780px]">
            <caption id="analytics-table-caption" className="sr-only">
              Per-well oil production, percentage change, water cut shift, availability, and deferred oil calculations
            </caption>
            <thead>
              <tr className="border-b border-[var(--ongc-border)] font-mono text-[var(--ongc-muted)]">
                {[
                  { key: 'id' as const, label: 'WELL ID' },
                  { key: 'oilBopd' as const, label: 'CURRENT OIL (BOPD)' },
                  { key: 'oilChangePct' as const, label: 'OIL CHANGE (%)' },
                  { key: 'waterCutPct' as const, label: 'WATER CUT (% / PP)' },
                  { key: 'availabilityPct' as const, label: 'AVAILABILITY (%)' },
                  { key: 'deferredBbl' as const, label: 'DEFERRED OIL (BBL)' },
                ].map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={sortKey === col.key ? sortDir : undefined}
                    className="py-2.5 px-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      aria-description="Sortable"
                      className="inline-flex items-center gap-1 hover:text-[var(--ongc-ink)] cursor-pointer font-semibold"
                    >
                      {col.label}
                      {sortKey === col.key && <span aria-hidden="true">{sortDir === 'ascending' ? '↑' : '↓'}</span>}
                    </button>
                  </th>
                ))}
                <th scope="col" className="py-2.5 px-3">GOR (SCF/BBL)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ongc-border)]">
              {sortedWells.map((w) => (
                <tr key={w.id} className="hover:bg-[var(--ongc-bg)]/60">
                  <th scope="row" className="py-3 px-3 font-mono font-semibold text-left">
                    {w.id}
                  </th>
                  <td className="py-3 px-3 font-mono tabular-nums">
                    {w.oilBopd.toLocaleString()} <span className="text-[var(--ongc-dim)]">(was {w.priorOilBopd})</span>
                  </td>
                  <td
                    className="py-3 px-3 font-mono font-semibold tabular-nums"
                    style={{ color: w.oilChangePct >= 0 ? 'var(--ongc-status-ok)' : 'var(--ongc-status-crit)' }}
                  >
                    {w.oilChangePct >= 0 ? '+' : ''}{w.oilChangePct}%
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums">
                    {w.waterCutPct}%{' '}
                    <span style={{ color: w.waterCutShiftPp <= 0 ? 'var(--ongc-status-ok)' : 'var(--ongc-status-warn)' }}>
                      ({w.waterCutShiftPp > 0 ? '+' : ''}{w.waterCutShiftPp} pp)
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums">{w.availabilityPct}%</td>
                  <td
                    className="py-3 px-3 font-mono font-semibold tabular-nums"
                    style={{ color: w.deferredBbl > 0 ? 'var(--ongc-status-warn)' : 'var(--ongc-status-ok)' }}
                  >
                    {w.deferredBbl} bbl
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums">{w.gorScfBbl.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </section>
      </RevealBlock>

      {/* Equipment Thermal & Pressure Safety Margins */}
      <RevealBlock dir="up" delayMs={60}>
        <section className="ongc-strip">
          <div className="p-6 flex items-center justify-between border-b border-[var(--ongc-border)]">
            <h2 className="text-lg font-semibold tracking-tight">Equipment Thermal &amp; Pressure Margin Calculations</h2>
            <Link to="/equipment" className="text-xs font-medium text-[var(--ongc-coral)] hover:underline">
              Open Equipment Diagnostics →
            </Link>
          </div>

          <RevealGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--ongc-border)]">
            {result.equipmentMargins.map((em) => (
              <div key={em.id} className="p-5 border-b border-[var(--ongc-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[var(--ongc-muted)]">{em.tag}</span>
                  <StatusBadge status={em.status} />
                </div>
                <div className="text-sm font-semibold">{em.name}</div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-[var(--ongc-dim)]">TEMP RISE: </span>
                    <span style={{ color: em.tempRisePct > 5 ? 'var(--ongc-status-warn)' : 'var(--ongc-ink)' }}>
                      +{em.tempRisePct}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ongc-dim)]">MARGIN LEFT: </span>
                    <span style={{ color: em.tempMarginRemainingPct < 55 ? 'var(--ongc-status-warn)' : 'var(--ongc-status-ok)' }}>
                      {em.tempMarginRemainingPct}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--ongc-dim)]">HEADROOM T: </span>
                    {em.tempHeadroomC} °C
                  </div>
                  <div>
                    <span className="text-[var(--ongc-dim)]">HEADROOM P: </span>
                    {em.pressureHeadroomBar} bar
                  </div>
                </div>
                <div className="h-2 rounded-full bg-[var(--ongc-bg-soft)] overflow-hidden">
                  <div
                    className="h-full"
                    style={{
                      width: `${em.tempMarginRemainingPct}%`,
                      backgroundColor:
                        em.tempMarginRemainingPct < 30
                          ? 'var(--ongc-status-crit)'
                          : em.tempMarginRemainingPct < 55
                          ? 'var(--ongc-status-warn)'
                          : 'var(--ongc-status-ok)',
                    }}
                  />
                </div>
              </div>
            ))}
          </RevealGrid>
        </section>
      </RevealBlock>
    </ConsoleLayout>
  );
}
