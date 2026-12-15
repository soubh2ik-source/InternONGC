import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyDeferredLossTone,
  classifyKpiPolarity,
  computeClusterAnalytics,
  parseCsvDataset,
} from '../core/engine/analytics.ts';
import type { EquipmentUnit } from '../core/types/monitoring.ts';

const sampleRows = [
  {
    id: 'MH-14',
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

const sampleEq: EquipmentUnit[] = [
  {
    id: 'k201',
    tag: 'BHN4-COMP-K201',
    name: 'Gas Export Compressor K-201',
    installation: 'Platform BH-N4',
    type: 'Centrifugal Compressor',
    status: 'WARNING',
    suctionPBar: 42.1,
    dischargePBar: 139.2,
    tempC: 88.6,
    baselineTempC: 82.0,
    highTempC: 85.0,
    tripTempC: 95.0,
    highPBar: 155.0,
    tripPBar: 165.0,
    vibrationMmS: 4.8,
    loadPct: 78,
    rpm: 9420,
    valveState: 'SDV-201 OPEN',
    runtimeHrs: 4120,
    nextPmHrs: 380,
    note: 'Bearing temp high',
  },
];

test('computeClusterAnalytics matches verified production, deferral, and thermal math', () => {
  const res = computeClusterAnalytics(sampleRows, 4100, sampleEq);

  assert.equal(res.priorOilBopd, 4050);
  assert.equal(res.currentOilBopd, 4170);
  assert.equal(res.oilImprovementPct, 2.96);
  assert.equal(res.targetAttainmentPct, 101.71);
  assert.equal(res.targetVariancePct, 1.71);
  assert.equal(res.currentGasMmscfd, 4.75);
  assert.equal(res.gasImprovementPct, 3.26);
  assert.equal(res.priorWaterCutPct, 20.59);
  assert.equal(res.currentWaterCutPct, 19.34);
  assert.equal(res.waterCutShiftPp, -1.25);
  assert.equal(res.currentAvailabilityPct, 95.83);
  assert.equal(res.totalDeferredBbl, 136.02);
  assert.equal(res.deferralRatePct, 3.16);
  assert.equal(res.whatIf.projectedOilBopd, 4306.02);
  assert.equal(res.whatIf.projectedGainPct, 3.26);
  assert.equal(res.whatIf.projectedTargetVariancePct, 5.02);

  assert.equal(res.equipmentMargins[0].tempRisePct, 8.05);
  assert.equal(res.equipmentMargins[0].tempMarginRemainingPct, 49.23);
});

test('parseCsvDataset parses flexible CSV headers and rejects invalid CSV', () => {
  const ok = parseCsvDataset(
    'well_id,prior_oil,oil_bopd,prior_water,water_bwpd,gas_mmscfd,whp,temp,down_hrs\nW-01,1000,1100,200,180,1.2,130,66,1'
  );
  assert.equal(ok.error, undefined);
  assert.equal(ok.rows.length, 1);
  assert.equal(ok.rows[0].oilBopd, 1100);

  const bad = parseCsvDataset('foo,bar\n1,2');
  assert.ok(bad.error);
  assert.equal(bad.rows.length, 0);
});

test('KPI card polarity turns green on gains, yellow on neutral/null, and red on losses', () => {
  // 1. Positive benchmark cluster
  const pos = computeClusterAnalytics(sampleRows, 4100, sampleEq);
  assert.equal(classifyKpiPolarity(pos.oilImprovementPct), 'positive');
  assert.equal(classifyKpiPolarity(pos.targetVariancePct), 'positive');
  assert.equal(classifyKpiPolarity(-pos.waterCutShiftPp), 'positive');
  assert.equal(classifyKpiPolarity(pos.availabilityDiffPp), 'positive');
  assert.equal(classifyDeferredLossTone(pos.totalDeferredBbl, pos.deferralRatePct), 'neutral');
  assert.equal(classifyKpiPolarity(pos.whatIf.projectedGainPct), 'positive');

  // 2. Null / Flat 0% state (neither profit nor loss) -> neutral (yellow)
  const neutralRows = [
    {
      id: 'W-FLAT',
      priorOilBopd: 2000,
      oilBopd: 2000,
      priorWaterBwpd: 500,
      waterBwpd: 500,
      priorGasMmscfd: 2.0,
      gasMmscfd: 2.0,
      whpBar: 130,
      tempC: 65,
      priorDownHrs: 1.0,
      downHrs: 1.0,
    },
  ];
  const neu = computeClusterAnalytics(neutralRows, 2000, sampleEq, {
    recoverDowntimePct: 0,
    reduceWaterCutPp: 0,
    liftOptimizationPct: 0,
  });
  assert.equal(classifyKpiPolarity(neu.oilImprovementPct), 'neutral');
  assert.equal(classifyKpiPolarity(neu.targetVariancePct), 'neutral');
  assert.equal(classifyKpiPolarity(-neu.waterCutShiftPp), 'neutral');
  assert.equal(classifyKpiPolarity(neu.availabilityDiffPp), 'neutral');
  assert.equal(classifyKpiPolarity(neu.whatIf.projectedGainPct), 'neutral');

  // 3. Zero downtime -> deferred loss becomes positive (green)
  const zeroDownRows = [{ ...neutralRows[0], priorDownHrs: 0, downHrs: 0 }];
  const zeroDown = computeClusterAnalytics(zeroDownRows, 2000, sampleEq);
  assert.equal(classifyDeferredLossTone(zeroDown.totalDeferredBbl, zeroDown.deferralRatePct), 'positive');

  // 4. Negative / loss state (output drop, missed target, rising WC, lower availability, >5% deferral) -> negative (red)
  const lossRows = [
    {
      id: 'W-LOSS',
      priorOilBopd: 2400,
      oilBopd: 1800,
      priorWaterBwpd: 400,
      waterBwpd: 700,
      priorGasMmscfd: 2.2,
      gasMmscfd: 1.7,
      whpBar: 110,
      tempC: 72,
      priorDownHrs: 0.5,
      downHrs: 4.0,
    },
  ];
  const neg = computeClusterAnalytics(lossRows, 2200, sampleEq);
  assert.equal(classifyKpiPolarity(neg.oilImprovementPct), 'negative');
  assert.equal(classifyKpiPolarity(neg.targetVariancePct), 'negative');
  assert.equal(classifyKpiPolarity(-neg.waterCutShiftPp), 'negative');
  assert.equal(classifyKpiPolarity(neg.availabilityDiffPp), 'negative');
  assert.equal(classifyDeferredLossTone(neg.totalDeferredBbl, neg.deferralRatePct), 'negative');
});
