import type {
  AnalyticsInputRow,
  EquipmentUnit,
  UnitPreferences,
  WhatIfParams,
} from '../types/monitoring.ts';

export interface PerWellAnalytics {
  id: string;
  name: string;
  priorOilBopd: number;
  oilBopd: number;
  oilDeltaBopd: number;
  oilChangePct: number;
  priorWaterCutPct: number;
  waterCutPct: number;
  waterCutShiftPp: number;
  grossBlpd: number;
  gorScfBbl: number;
  availabilityPct: number;
  deferredBbl: number;
  whpBar: number;
  tempC: number;
  downHrs: number;
}

export interface EquipmentMarginAnalytics {
  id: string;
  tag: string;
  name: string;
  status: EquipmentUnit['status'];
  tempC: number;
  baselineTempC: number;
  highTempC: number;
  tripTempC: number;
  tempRisePct: number;
  tempMarginRemainingPct: number;
  tempHeadroomC: number;
  dischargePBar: number;
  tripPBar: number;
  pressureHeadroomBar: number;
  isAboveHighTemp: boolean;
  isAboveTripTemp: boolean;
}

export interface RecommendationItem {
  id: string;
  priority: 'HIGH' | 'MEDIUM' | 'INFO';
  asset: string;
  title: string;
  rationale: string;
  projectedImpact: string;
  targetRoute: '/equipment' | '/wells' | '/alarms' | '/analytics';
}

export interface ClusterAnalyticsResult {
  assetCount: number;
  targetOilBopd: number;
  priorOilBopd: number;
  currentOilBopd: number;
  oilDeltaBopd: number;
  oilImprovementPct: number;
  targetAttainmentPct: number;
  targetVariancePct: number;
  priorGasMmscfd: number;
  currentGasMmscfd: number;
  gasDeltaMmscfd: number;
  gasImprovementPct: number;
  priorGrossBlpd: number;
  currentGrossBlpd: number;
  priorWaterCutPct: number;
  currentWaterCutPct: number;
  waterCutShiftPp: number;
  waterCutRelativeReductionPct: number;
  priorGorScfBbl: number;
  currentGorScfBbl: number;
  priorDownHrs: number;
  currentDownHrs: number;
  priorAvailabilityPct: number;
  currentAvailabilityPct: number;
  availabilityDiffPp: number;
  totalDeferredBbl: number;
  theoreticalPotentialBbl: number;
  deferralRatePct: number;
  perWell: PerWellAnalytics[];
  equipmentMargins: EquipmentMarginAnalytics[];
  whatIf: {
    recoveredDowntimeBbl: number;
    waterCutGainBbl: number;
    liftGainBbl: number;
    totalProjectedGainBbl: number;
    projectedOilBopd: number;
    projectedGainPct: number;
    projectedTargetVariancePct: number;
    projectedAvailabilityPct: number;
    projectedWaterCutPct: number;
  };
  recommendations: RecommendationItem[];
}

function round(val: number, decimals = 2): number {
  if (!Number.isFinite(val)) return 0;
  const factor = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function safeDiv(num: number, den: number, fallback = 0): number {
  return den === 0 ? fallback : num / den;
}

/**
 * Computes deterministic ONGC production, fluid-mix, deferral, equipment margin,
 * and what-if optimization calculations from operational rows and unit telemetry.
 */
export function computeClusterAnalytics(
  rows: AnalyticsInputRow[],
  targetOilBopd: number,
  equipment: EquipmentUnit[] = [],
  whatIfInput: WhatIfParams = {
    recoverDowntimePct: 100,
    reduceWaterCutPp: 0,
    liftOptimizationPct: 0,
  }
): ClusterAnalyticsResult {
  const priorOil = rows.reduce((s, r) => s + r.priorOilBopd, 0);
  const currentOil = rows.reduce((s, r) => s + r.oilBopd, 0);
  const priorWater = rows.reduce((s, r) => s + r.priorWaterBwpd, 0);
  const currentWater = rows.reduce((s, r) => s + r.waterBwpd, 0);
  const priorGas = rows.reduce((s, r) => s + r.priorGasMmscfd, 0);
  const currentGas = rows.reduce((s, r) => s + r.gasMmscfd, 0);
  const priorDownHrs = rows.reduce((s, r) => s + r.priorDownHrs, 0);
  const currentDownHrs = rows.reduce((s, r) => s + r.downHrs, 0);

  const priorGross = priorOil + priorWater;
  const currentGross = currentOil + currentWater;

  const priorWC = safeDiv(priorWater, priorGross) * 100;
  const currentWC = safeDiv(currentWater, currentGross) * 100;
  const wcShiftPp = currentWC - priorWC;
  const wcRelativeReductionPct = safeDiv(priorWC - currentWC, priorWC) * 100;

  const priorGor = safeDiv(priorGas * 1_000_000, priorOil);
  const currentGor = safeDiv(currentGas * 1_000_000, currentOil);

  const scheduledHrs = Math.max(rows.length * 24, 1);
  const priorAvail = safeDiv(scheduledHrs - priorDownHrs, scheduledHrs) * 100;
  const currentAvail = safeDiv(scheduledHrs - currentDownHrs, scheduledHrs) * 100;

  const perWell: PerWellAnalytics[] = rows.map((r) => {
    const pGross = r.priorOilBopd + r.priorWaterBwpd;
    const cGross = r.oilBopd + r.waterBwpd;
    const pwc = safeDiv(r.priorWaterBwpd, pGross) * 100;
    const wc = safeDiv(r.waterBwpd, cGross) * 100;
    const runHrs = Math.max(24 - r.downHrs, 0);
    const hourlyRate = runHrs > 0 ? r.oilBopd / runHrs : 0;
    const deferredBbl = r.downHrs > 0 && runHrs > 0 ? hourlyRate * r.downHrs : 0;

    return {
      id: r.id,
      name: r.name ?? r.id,
      priorOilBopd: round(r.priorOilBopd, 2),
      oilBopd: round(r.oilBopd, 2),
      oilDeltaBopd: round(r.oilBopd - r.priorOilBopd, 2),
      oilChangePct: round(safeDiv(r.oilBopd - r.priorOilBopd, r.priorOilBopd) * 100, 2),
      priorWaterCutPct: round(pwc, 2),
      waterCutPct: round(wc, 2),
      waterCutShiftPp: round(wc - pwc, 2),
      grossBlpd: round(cGross, 2),
      gorScfBbl: round(safeDiv(r.gasMmscfd * 1_000_000, r.oilBopd), 1),
      availabilityPct: round(safeDiv(runHrs, 24) * 100, 2),
      deferredBbl: round(deferredBbl, 2),
      whpBar: round(r.whpBar, 2),
      tempC: round(r.tempC, 2),
      downHrs: round(r.downHrs, 2),
    };
  });

  const totalDeferredRaw = perWell.reduce((s, w) => s + w.deferredBbl, 0);
  const potentialOilRaw = currentOil + totalDeferredRaw;
  const deferralRatePct = safeDiv(totalDeferredRaw, potentialOilRaw) * 100;

  const equipmentMargins: EquipmentMarginAnalytics[] = equipment.map((eq) => {
    const tempRisePct = safeDiv(eq.tempC - eq.baselineTempC, eq.baselineTempC) * 100;
    const span = eq.tripTempC - eq.baselineTempC;
    const remainingMargin =
      span > 0 ? Math.max(0, Math.min(100, safeDiv(eq.tripTempC - eq.tempC, span) * 100)) : 0;

    return {
      id: eq.id,
      tag: eq.tag,
      name: eq.name,
      status: eq.status,
      tempC: round(eq.tempC, 1),
      baselineTempC: round(eq.baselineTempC, 1),
      highTempC: round(eq.highTempC, 1),
      tripTempC: round(eq.tripTempC, 1),
      tempRisePct: round(tempRisePct, 2),
      tempMarginRemainingPct: round(remainingMargin, 2),
      tempHeadroomC: round(eq.tripTempC - eq.tempC, 1),
      dischargePBar: round(eq.dischargePBar, 1),
      tripPBar: round(eq.tripPBar, 1),
      pressureHeadroomBar: round(eq.tripPBar - eq.dischargePBar, 1),
      isAboveHighTemp: eq.tempC >= eq.highTempC,
      isAboveTripTemp: eq.tempC >= eq.tripTempC,
    };
  });

  // What-If Optimization Math
  const recDownFrac = Math.max(0, Math.min(1, whatIfInput.recoverDowntimePct / 100));
  const recoveredDowntimeBbl = totalDeferredRaw * recDownFrac;

  const targetWcDrop = Math.max(0, Math.min(currentWC, whatIfInput.reduceWaterCutPp));
  const waterCutGainBbl = (targetWcDrop / 100) * currentGross;

  const liftPct = Math.max(0, Math.min(30, whatIfInput.liftOptimizationPct));
  const liftGainBbl = currentOil * (liftPct / 100);

  const totalProjectedGain = recoveredDowntimeBbl + waterCutGainBbl + liftGainBbl;
  const projectedOil = currentOil + totalProjectedGain;
  const projectedAvail = safeDiv(scheduledHrs - currentDownHrs * (1 - recDownFrac), scheduledHrs) * 100;
  const projectedWC = Math.max(0, currentWC - targetWcDrop);

  // Actionable Engineering Recommendations
  const recommendations: RecommendationItem[] = [];
  const worstDeferral = [...perWell].sort((a, b) => b.deferredBbl - a.deferredBbl)[0];
  if (worstDeferral && worstDeferral.deferredBbl > 0) {
    const pctClusterGain = safeDiv(totalDeferredRaw, currentOil) * 100;
    recommendations.push({
      id: 'rec-downtime',
      priority: 'HIGH',
      asset: worstDeferral.id,
      title: `Eliminate ${round(currentDownHrs, 1)}h downtime across affected wells (led by ${worstDeferral.id})`,
      rationale: `${worstDeferral.id} accounts for ${round(worstDeferral.deferredBbl, 1)} bbl of ${round(totalDeferredRaw, 1)} bbl total deferred oil (${round(deferralRatePct, 2)}% loss rate).`,
      projectedImpact: `+${round(totalDeferredRaw, 2)} BOPD (+${round(pctClusterGain, 2)}% net oil output)`,
      targetRoute: '/wells',
    });
  }

  const wcRiser = [...perWell].sort((a, b) => b.waterCutShiftPp - a.waterCutShiftPp)[0];
  if (wcRiser && wcRiser.waterCutShiftPp > 1) {
    const reclaimBbl = (wcRiser.waterCutShiftPp / 100) * wcRiser.grossBlpd;
    recommendations.push({
      id: 'rec-watercut',
      priority: 'HIGH',
      asset: wcRiser.id,
      title: `Investigate water breakthrough on ${wcRiser.id} (+${wcRiser.waterCutShiftPp} pp water cut)`,
      rationale: `Water cut rose from ${wcRiser.priorWaterCutPct}% to ${wcRiser.waterCutPct}% on ${wcRiser.grossBlpd} BLPD gross liquid.`,
      projectedImpact: `Reclaiming prior cut adds ~${round(reclaimBbl, 1)} BOPD (+${round(safeDiv(reclaimBbl, wcRiser.oilBopd) * 100, 2)}% on ${wcRiser.id})`,
      targetRoute: '/wells',
    });
  }

  const hotEq = [...equipmentMargins].sort((a, b) => a.tempMarginRemainingPct - b.tempMarginRemainingPct)[0];
  if (hotEq && (hotEq.isAboveHighTemp || hotEq.tempMarginRemainingPct < 55)) {
    recommendations.push({
      id: 'rec-thermal',
      priority: hotEq.isAboveTripTemp ? 'HIGH' : 'MEDIUM',
      asset: hotEq.tag,
      title: `Inspect lubrication & cooling on ${hotEq.name} (${hotEq.tempC} °C)`,
      rationale: `Operating +${hotEq.tempRisePct}% above ${hotEq.baselineTempC} °C baseline; only ${hotEq.tempMarginRemainingPct}% (${hotEq.tempHeadroomC} °C) headroom remains before ${hotEq.tripTempC} °C HH trip.`,
      projectedImpact: 'Prevents unplanned shutdown & downstream deferral',
      targetRoute: '/equipment',
    });
  }

  const topGainer = [...perWell].sort((a, b) => b.oilChangePct - a.oilChangePct)[0];
  if (topGainer && topGainer.oilChangePct > 0) {
    recommendations.push({
      id: 'rec-benchmark',
      priority: 'INFO',
      asset: topGainer.id,
      title: `Replicate ${topGainer.id} operating envelope (+${topGainer.oilChangePct}% gain, ${topGainer.availabilityPct}% uptime)`,
      rationale: `Water cut dropped ${Math.abs(topGainer.waterCutShiftPp)} pp while lifting oil output to ${topGainer.oilBopd} BOPD.`,
      projectedImpact: `Benchmark lift stability for peer wells`,
      targetRoute: '/analytics',
    });
  }

  return {
    assetCount: rows.length,
    targetOilBopd: round(targetOilBopd, 2),
    priorOilBopd: round(priorOil, 2),
    currentOilBopd: round(currentOil, 2),
    oilDeltaBopd: round(currentOil - priorOil, 2),
    oilImprovementPct: round(safeDiv(currentOil - priorOil, priorOil) * 100, 2),
    targetAttainmentPct: round(safeDiv(currentOil, targetOilBopd) * 100, 2),
    targetVariancePct: round(safeDiv(currentOil - targetOilBopd, targetOilBopd) * 100, 2),
    priorGasMmscfd: round(priorGas, 2),
    currentGasMmscfd: round(currentGas, 2),
    gasDeltaMmscfd: round(currentGas - priorGas, 2),
    gasImprovementPct: round(safeDiv(currentGas - priorGas, priorGas) * 100, 2),
    priorGrossBlpd: round(priorGross, 2),
    currentGrossBlpd: round(currentGross, 2),
    priorWaterCutPct: round(priorWC, 2),
    currentWaterCutPct: round(currentWC, 2),
    waterCutShiftPp: round(wcShiftPp, 2),
    waterCutRelativeReductionPct: round(wcRelativeReductionPct, 2),
    priorGorScfBbl: round(priorGor, 1),
    currentGorScfBbl: round(currentGor, 1),
    priorDownHrs: round(priorDownHrs, 2),
    currentDownHrs: round(currentDownHrs, 2),
    priorAvailabilityPct: round(priorAvail, 2),
    currentAvailabilityPct: round(currentAvail, 2),
    availabilityDiffPp: round(currentAvail - priorAvail, 2),
    totalDeferredBbl: round(totalDeferredRaw, 2),
    theoreticalPotentialBbl: round(potentialOilRaw, 2),
    deferralRatePct: round(deferralRatePct, 2),
    perWell,
    equipmentMargins,
    whatIf: {
      recoveredDowntimeBbl: round(recoveredDowntimeBbl, 2),
      waterCutGainBbl: round(waterCutGainBbl, 2),
      liftGainBbl: round(liftGainBbl, 2),
      totalProjectedGainBbl: round(totalProjectedGain, 2),
      projectedOilBopd: round(projectedOil, 2),
      projectedGainPct: round(safeDiv(totalProjectedGain, currentOil) * 100, 2),
      projectedTargetVariancePct: round(safeDiv(projectedOil - targetOilBopd, targetOilBopd) * 100, 2),
      projectedAvailabilityPct: round(projectedAvail, 2),
      projectedWaterCutPct: round(projectedWC, 2),
    },
    recommendations,
  };
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

function numVal(v: unknown, fallback = 0): number {
  const n = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parses uploaded CSV text into AnalyticsInputRow[] with flexible column matching.
 */
export function parseCsvDataset(csvText: string): { rows: AnalyticsInputRow[]; error?: string } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { rows: [], error: 'CSV must contain a header row and at least one data row.' };
  }

  const headers = lines[0].split(',').map(normalizeHeader);
  const idx = (candidates: string[]) => headers.findIndex((h) => candidates.includes(h));

  const idIdx = idx(['id', 'well_id', 'well', 'asset', 'unit', 'tag']);
  const oilIdx = idx(['oil_bopd', 'oil', 'current_oil', 'actual_oil', 'bopd']);
  const priorOilIdx = idx(['prior_oil_bopd', 'prior_oil', 'baseline_oil', 'prev_oil']);
  const waterIdx = idx(['water_bwpd', 'water', 'current_water', 'bwpd']);
  const priorWaterIdx = idx(['prior_water_bwpd', 'prior_water', 'baseline_water', 'prev_water']);
  const gasIdx = idx(['gas_mmscfd', 'gas', 'current_gas', 'mmscfd']);
  const priorGasIdx = idx(['prior_gas_mmscfd', 'prior_gas', 'baseline_gas', 'prev_gas']);
  const whpIdx = idx(['whp_bar', 'whp', 'pressure_bar', 'pressure']);
  const tempIdx = idx(['temp_c', 'temp', 'temperature']);
  const downIdx = idx(['down_hrs', 'downtime', 'downtime_hrs', 'down_hours']);
  const priorDownIdx = idx(['prior_down_hrs', 'prior_downtime', 'prev_down_hrs']);

  if (idIdx === -1 || oilIdx === -1) {
    return {
      rows: [],
      error: 'CSV requires at least an identifier column (id / well_id / asset) and oil output column (oil_bopd / oil).',
    };
  }

  const rows: AnalyticsInputRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const id = cols[idIdx];
    if (!id) continue;
    const oil = numVal(cols[oilIdx]);
    const water = waterIdx >= 0 ? numVal(cols[waterIdx]) : 0;
    const gas = gasIdx >= 0 ? numVal(cols[gasIdx]) : 0;
    const down = downIdx >= 0 ? numVal(cols[downIdx]) : 0;

    rows.push({
      id,
      name: id,
      oilBopd: oil,
      priorOilBopd: priorOilIdx >= 0 ? numVal(cols[priorOilIdx], oil) : oil,
      waterBwpd: water,
      priorWaterBwpd: priorWaterIdx >= 0 ? numVal(cols[priorWaterIdx], water) : water,
      gasMmscfd: gas,
      priorGasMmscfd: priorGasIdx >= 0 ? numVal(cols[priorGasIdx], gas) : gas,
      whpBar: whpIdx >= 0 ? numVal(cols[whpIdx], 125) : 125,
      tempC: tempIdx >= 0 ? numVal(cols[tempIdx], 65) : 65,
      downHrs: down,
      priorDownHrs: priorDownIdx >= 0 ? numVal(cols[priorDownIdx], down) : down,
    });
  }

  if (rows.length === 0) {
    return { rows: [], error: 'No valid data rows found in CSV.' };
  }
  return { rows };
}

export function formatPressure(bar: number, unit: UnitPreferences['pressure']): string {
  if (unit === 'psi') return `${round(bar * 14.5038, 1)} psi`;
  if (unit === 'kgcm2') return `${round(bar * 1.01972, 1)} kg/cm²`;
  return `${round(bar, 1)} bar`;
}

export function formatTemp(c: number, unit: UnitPreferences['temp']): string {
  if (unit === 'F') return `${round((c * 9) / 5 + 32, 1)} °F`;
  return `${round(c, 1)} °C`;
}

export function formatFlow(bopd: number, unit: UnitPreferences['flow']): string {
  if (unit === 'M3D') return `${round(bopd * 0.158987, 1).toLocaleString()} m³/d`;
  return `${Math.round(bopd).toLocaleString()} BOPD`;
}

export type SemanticPolarity = 'positive' | 'neutral' | 'negative';

/**
 * Classifies KPI percentage/delta polarity (positive=green, neutral=yellow, negative=red).
 */
export function classifyKpiPolarity(value: number, deadband = 0.05): SemanticPolarity {
  if (value > deadband) return 'positive';
  if (value < -deadband) return 'negative';
  return 'neutral';
}

/**
 * Classifies deferred barrel loss into zero-loss (positive), moderate (neutral), or severe (negative).
 */
export function classifyDeferredLossTone(totalDeferredBbl: number, deferralRatePct: number): SemanticPolarity {
  if (totalDeferredBbl <= 0.01) return 'positive';
  if (deferralRatePct > 5) return 'negative';
  return 'neutral';
}
