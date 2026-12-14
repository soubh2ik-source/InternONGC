export type ThemeMode = 'obsidian' | 'light';
export type UserRole = 'Operator' | 'Production Engineer' | 'Plant Manager' | 'Admin';
export type ShiftName = 'Shift A (06:00–14:00)' | 'Shift B (14:00–22:00)' | 'Shift C (22:00–06:00)';

export interface UnitPreferences {
  pressure: 'bar' | 'psi' | 'kgcm2';
  temp: 'C' | 'F';
  flow: 'BOPD' | 'M3D';
}

export interface WellRecord {
  id: string;
  name: string;
  installation: string;
  liftType: 'ESP' | 'Gas Lift' | 'SRP' | 'Natural Flow';
  status: 'Flowing' | 'Warning' | 'Shut-In' | 'Workover';
  priorOilBopd: number;
  oilBopd: number;
  priorWaterBwpd: number;
  waterBwpd: number;
  priorGasMmscfd: number;
  gasMmscfd: number;
  whpBar: number;
  chpBar: number;
  tempC: number;
  chokePct: number;
  priorDownHrs: number;
  downHrs: number;
}

export interface EquipmentUnit {
  id: string;
  tag: string;
  name: string;
  installation: string;
  type: string;
  status: 'RUNNING' | 'WARNING' | 'CRITICAL' | 'STANDBY';
  suctionPBar: number;
  dischargePBar: number;
  tempC: number;
  baselineTempC: number;
  highTempC: number;
  tripTempC: number;
  highPBar: number;
  tripPBar: number;
  vibrationMmS: number;
  loadPct: number;
  rpm: number;
  valveState: string;
  runtimeHrs: number;
  nextPmHrs: number;
  note: string;
}

export interface AlarmEvent {
  id: number;
  timestampIst: string;
  tag: string;
  asset: string;
  parameter: string;
  readingDisplay: string;
  limitDisplay: string;
  severity: 'CRITICAL' | 'WARNING' | 'NORMAL';
  ack: boolean;
  ackBy?: string;
  operatorNote?: string;
}

export interface TelemetryPoint {
  time: string;
  pressureBar: number;
  tempC: number;
  oilBopd: number;
  gasMmscmd: number;
  isAnomaly?: boolean;
}

export interface InstallationTarget {
  id: string;
  name: string;
  actualKbopd: number;
  targetKbopd: number;
  maxKbopd: number;
  gasMmscmd: number;
}

export interface ShiftHandoverNote {
  id: string;
  timestampIst: string;
  shift: ShiftName;
  outgoingLead: string;
  incomingLead: string;
  observations: string;
  pendingActions: string;
  signedOff: boolean;
}

export interface AnalyticsInputRow {
  id: string;
  name?: string;
  priorOilBopd: number;
  oilBopd: number;
  priorWaterBwpd: number;
  waterBwpd: number;
  priorGasMmscfd: number;
  gasMmscfd: number;
  whpBar: number;
  tempC: number;
  priorDownHrs: number;
  downHrs: number;
}

export interface WhatIfParams {
  recoverDowntimePct: number;
  reduceWaterCutPp: number;
  liftOptimizationPct: number;
}
