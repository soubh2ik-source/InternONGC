import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_ALARMS,
  INITIAL_EQUIPMENT,
  INITIAL_HANDOVERS,
  INITIAL_INSTALLATIONS,
  INITIAL_TELEMETRY_SERIES,
  INITIAL_WELLS,
} from '@core/data/ongcSeed.ts';
import { computeClusterAnalytics, type ClusterAnalyticsResult } from '@core/engine/analytics.ts';
import type {
  AlarmEvent,
  EquipmentUnit,
  InstallationTarget,
  ShiftHandoverNote,
  ShiftName,
  TelemetryPoint,
  ThemeMode,
  UnitPreferences,
  UserRole,
  WellRecord,
  WhatIfParams,
} from '@core/types/monitoring.ts';

import {
  acknowledgeAlarmsDb,
  adjustWellChokeDb,
  createMaskedCredentialFingerprint,
  fetchInitialTelemetrySnapshot,
  isSupabaseConfigured,
  logWellTestDb,
  recordAuthLifecycleEvent,
  submitHandoverDb,
  subscribeToOperationsRealtime,
  triggerFaultScenarioDb,
  updateAlarmNoteOrClearDb,
  updateEquipmentStatusDb,
  updateThresholdsDb,
  type LoginHistoryRecord,
} from '@db/supabaseDatabase.ts';

export interface AuthUser {
  employeeId: string;
  email?: string;
  name: string;
  role: UserRole;
  shift: ShiftName;
  assetScope: string;
}

interface TelemetryContextValue {
  dbConnected: boolean;
  authEvents: LoginHistoryRecord[];
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  units: UnitPreferences;
  setUnits: (u: UnitPreferences) => void;
  user: AuthUser | null;
  login: (user: AuthUser, password?: string) => Promise<{ authNotice?: string; authError?: string }>;
  signUp: (user: AuthUser, password: string) => Promise<{ authNotice?: string; authError?: string }>;
  logout: () => void;
  selectedInstallation: string;
  setSelectedInstallation: (inst: string) => void;
  timeWindow: '15m' | '1H' | '24H' | '7D';
  setTimeWindow: (w: '15m' | '1H' | '24H' | '7D') => void;
  isLive: boolean;
  toggleLive: () => void;
  pollIntervalMs: number;
  setPollIntervalMs: (ms: number) => void;
  lastUpdated: string;
  manualRefresh: () => void;
  wells: WellRecord[];
  equipment: EquipmentUnit[];
  installations: InstallationTarget[];
  telemetrySeries: TelemetryPoint[];
  alarms: AlarmEvent[];
  handovers: ShiftHandoverNote[];
  whatIf: WhatIfParams;
  setWhatIf: React.Dispatch<React.SetStateAction<WhatIfParams>>;
  analytics: ClusterAnalyticsResult;
  totalOilBopd: number;
  totalGasMmscmd: number;
  avgManifoldBar: number;
  acknowledgeAlarm: (id: number) => void;
  acknowledgeAllAlarms: (ids: number[]) => void;
  addAlarmNote: (id: number, note: string) => void;
  clearAlarm: (id: number) => void;
  updateEquipmentStatus: (id: string, status: EquipmentUnit['status']) => void;
  updateEquipmentThresholds: (id: string, highTempC: number, tripTempC: number, highPBar: number, tripPBar: number) => void;
  adjustWellChoke: (id: string, chokePct: number) => void;
  logWellTest: (id: string, oilBopd: number, waterBwpd: number, gasMmscfd: number) => void;
  addHandoverNote: (entry: Omit<ShiftHandoverNote, 'id' | 'timestampIst'>) => void;
  injectPressureSpike: () => void;
  injectCompressorOverheat: () => void;
  injectWellShutIn: () => void;
  restoreNominal: () => void;
  simulatorMode: 'SIMULATED' | 'LIVE_API';
  setSimulatorMode: (m: 'SIMULATED' | 'LIVE_API') => void;
}

const TelemetryContext = createContext<TelemetryContextValue | null>(null);

function nowIstString(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function TelemetryProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('obsidian');
  const [units, setUnits] = useState<UnitPreferences>({ pressure: 'bar', temp: 'C', flow: 'BOPD' });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authEvents, setAuthEvents] = useState<LoginHistoryRecord[]>([
    {
      id: 'init-session-104892',
      auth_user_id: null,
      email: 's.dutta@ongc.co.in',
      employee_id: 'ONGC-104892',
      operator_name: 'S. Dutta',
      role: 'Production Engineer',
      shift: 'Shift B (14:00–22:00)',
      asset_scope: 'Mumbai Offshore & Mehsana',
      credential_mask: '************ · verified',
      auth_provider: 'EMPLOYEE_ID_SHIFT_SIGNIN',
      event_type: 'SIGN_IN',
      session_status: 'ACTIVE',
      created_at: new Date().toISOString(),
    },
  ]);
  const [selectedInstallation, setSelectedInstallation] = useState<string>('All Assets');
  const [timeWindow, setTimeWindow] = useState<'15m' | '1H' | '24H' | '7D'>('24H');
  const [isLive, setIsLive] = useState(true);
  const [pollIntervalMs, setPollIntervalMs] = useState(2000);
  const [lastUpdated, setLastUpdated] = useState<string>(() => nowIstString());
  const [simulatorMode, setSimulatorMode] = useState<'SIMULATED' | 'LIVE_API'>('SIMULATED');

  const [wells, setWells] = useState<WellRecord[]>(INITIAL_WELLS);
  const [equipment, setEquipment] = useState<EquipmentUnit[]>(INITIAL_EQUIPMENT);
  const [installations, setInstallations] = useState<InstallationTarget[]>(INITIAL_INSTALLATIONS);
  const [telemetrySeries, setTelemetrySeries] = useState<TelemetryPoint[]>(INITIAL_TELEMETRY_SERIES);
  const [alarms, setAlarms] = useState<AlarmEvent[]>(INITIAL_ALARMS);
  const [handovers, setHandovers] = useState<ShiftHandoverNote[]>(INITIAL_HANDOVERS);
  const [whatIf, setWhatIf] = useState<WhatIfParams>({
    recoverDowntimePct: 100,
    reduceWaterCutPp: 0,
    liftOptimizationPct: 0,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    let active = true;
    const syncSnapshot = async () => {
      const snap = await fetchInitialTelemetrySnapshot();
      if (!active || !snap) return;
      if (snap.wells.length > 0) setWells(snap.wells);
      if (snap.equipment.length > 0) setEquipment(snap.equipment);
      if (snap.installations.length > 0) setInstallations(snap.installations);
      if (snap.telemetrySeries.length > 0) setTelemetrySeries(snap.telemetrySeries);
      if (snap.alarms.length > 0) setAlarms(snap.alarms);
      if (snap.handovers.length > 0) setHandovers(snap.handovers);
    };

    void syncSnapshot();
    const unsub = subscribeToOperationsRealtime(() => {
      void syncSnapshot();
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const setTheme = (mode: ThemeMode) => setThemeState(mode);
  const toggleTheme = () => setThemeState((t) => (t === 'obsidian' ? 'light' : 'obsidian'));

  const tickTelemetry = () => {
    setLastUpdated(nowIstString());
    setTelemetrySeries((prev) => {
      const last = prev[prev.length - 1];
      // Mean-reverting walk keeps manifold telemetry realistic (~138.8 bar nominal) after transient spikes
      const pullP = (138.8 - last.pressureBar) * 0.14;
      const pullT = (68.2 - last.tempC) * 0.12;
      const deltaP = pullP + (Math.random() - 0.5) * 1.1;
      const deltaT = pullT + (Math.random() - 0.5) * 0.45;
      const nextP = Math.max(128, Math.min(166, +(last.pressureBar + deltaP).toFixed(1)));
      const nextT = Math.max(60, Math.min(92, +(last.tempC + deltaT).toFixed(1)));
      const nextOil = Math.max(39500, Math.min(43200, Math.round(last.oilBopd + (Math.random() - 0.48) * 70)));
      const nextGas = Math.max(13.8, Math.min(15.2, +(last.gasMmscmd + (Math.random() - 0.5) * 0.06).toFixed(2)));
      return [
        ...prev.slice(1),
        {
          time: nowIstString().slice(0, 5),
          pressureBar: nextP,
          tempC: nextT,
          oilBopd: nextOil,
          gasMmscmd: nextGas,
          isAnomaly: nextP >= 158,
        },
      ];
    });

    setEquipment((prev) =>
      prev.map((eq) => {
        if (eq.status === 'STANDBY' || eq.status === 'CRITICAL') return eq;
        const jitterT = +(eq.tempC + (Math.random() - 0.5) * 0.3).toFixed(1);
        const jitterP = +(eq.dischargePBar + (Math.random() - 0.5) * 0.4).toFixed(1);
        return { ...eq, tempC: jitterT, dischargePBar: jitterP };
      })
    );
  };

  useEffect(() => {
    if (!isLive || simulatorMode !== 'SIMULATED') return;
    const id = window.setInterval(tickTelemetry, pollIntervalMs);
    return () => window.clearInterval(id);
  }, [isLive, pollIntervalMs, simulatorMode]);

  const filteredWells = useMemo(
    () =>
      selectedInstallation === 'All Assets'
        ? wells
        : wells.filter((w) => w.installation === selectedInstallation),
    [wells, selectedInstallation]
  );

  const filteredEq = useMemo(
    () =>
      selectedInstallation === 'All Assets'
        ? equipment
        : equipment.filter((e) => e.installation === selectedInstallation),
    [equipment, selectedInstallation]
  );

  const clusterTarget = useMemo(() => {
    if (selectedInstallation === 'Platform BH-N4') return 4100;
    if (selectedInstallation === 'Platform BH-S2') return 2200;
    if (selectedInstallation === 'GGS Mehsana-02') return 1450;
    return 7750;
  }, [selectedInstallation]);

  const analytics = useMemo(
    () => computeClusterAnalytics(filteredWells, clusterTarget, filteredEq, whatIf),
    [filteredWells, clusterTarget, filteredEq, whatIf]
  );

  const totalOilBopd = useMemo(() => {
    const instTotal = installations.reduce((s, x) => s + x.actualKbopd * 1000, 0);
    return selectedInstallation === 'All Assets'
      ? Math.round(instTotal)
      : Math.round(filteredWells.reduce((s, w) => s + w.oilBopd, 0));
  }, [installations, selectedInstallation, filteredWells]);

  const totalGasMmscmd = useMemo(() => {
    if (selectedInstallation === 'All Assets') {
      return +installations.reduce((s, x) => s + x.gasMmscmd, 0).toFixed(2);
    }
    return +(filteredWells.reduce((s, w) => s + w.gasMmscfd, 0) / 35.3147).toFixed(2);
  }, [installations, selectedInstallation, filteredWells]);

  const avgManifoldBar = useMemo(() => {
    const last = telemetrySeries[telemetrySeries.length - 1];
    return last ? last.pressureBar : 138.4;
  }, [telemetrySeries]);

  const acknowledgeAlarm = (id: number) => {
    const ackBy = `${user?.name ?? 'Operator'} (${user?.role ?? 'Ops'})`;
    setAlarms((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ack: true, ackBy } : a))
    );
    void acknowledgeAlarmsDb([id], ackBy);
  };

  const acknowledgeAllAlarms = (ids: number[]) => {
    const ackBy = `${user?.name ?? 'Operator'} (${user?.role ?? 'Ops'})`;
    setAlarms((prev) =>
      prev.map((a) => (ids.includes(a.id) ? { ...a, ack: true, ackBy } : a))
    );
    void acknowledgeAlarmsDb(ids, ackBy);
  };

  const addAlarmNote = (id: number, note: string) => {
    setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, operatorNote: note } : a)));
    void updateAlarmNoteOrClearDb(id, note, false, user?.name ?? 'S. Dutta');
  };

  const clearAlarm = (id: number) => {
    setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, severity: 'NORMAL', ack: true } : a)));
    void updateAlarmNoteOrClearDb(id, null, true, user?.name ?? 'S. Dutta');
  };

  const updateEquipmentStatus = (id: string, status: EquipmentUnit['status']) => {
    setEquipment((prev) =>
      prev.map((eq) =>
        eq.id === id
          ? {
              ...eq,
              status,
              rpm: status === 'RUNNING' ? Math.max(eq.rpm, 3200) : status === 'STANDBY' || status === 'CRITICAL' ? 0 : eq.rpm,
              loadPct: status === 'RUNNING' ? Math.max(eq.loadPct, 65) : status === 'STANDBY' || status === 'CRITICAL' ? 0 : eq.loadPct,
              valveState: status === 'CRITICAL' ? 'ESD CLOSED' : status === 'STANDBY' ? 'MOV CLOSED' : 'OPEN / ACTIVE',
            }
          : eq
      )
    );
    void updateEquipmentStatusDb(id, status, user?.name ?? 'S. Dutta');
  };

  const updateEquipmentThresholds = (
    id: string,
    highTempC: number,
    tripTempC: number,
    highPBar: number,
    tripPBar: number
  ) => {
    setEquipment((prev) =>
      prev.map((eq) => (eq.id === id ? { ...eq, highTempC, tripTempC, highPBar, tripPBar } : eq))
    );
    void updateThresholdsDb(id, highTempC, tripTempC, highPBar, tripPBar, user?.name ?? 'S. Dutta');
  };

  const adjustWellChoke = (id: string, chokePct: number) => {
    setWells((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const ratio = chokePct === 0 ? 0 : Math.max(0.2, chokePct / Math.max(w.chokePct || 50, 1));
        return {
          ...w,
          chokePct,
          status: chokePct === 0 ? 'Shut-In' : 'Flowing',
          oilBopd: chokePct === 0 ? 0 : Math.round(w.oilBopd * (0.7 + 0.3 * ratio)),
          whpBar: chokePct === 0 ? +(w.whpBar * 1.12).toFixed(1) : w.whpBar,
        };
      })
    );
    void adjustWellChokeDb(id, chokePct, user?.name ?? 'S. Dutta');
  };

  const logWellTest = (id: string, oilBopd: number, waterBwpd: number, gasMmscfd: number) => {
    setWells((prev) => prev.map((w) => (w.id === id ? { ...w, oilBopd, waterBwpd, gasMmscfd } : w)));
    void logWellTestDb(id, oilBopd, waterBwpd, gasMmscfd, user?.name ?? 'S. Dutta');
  };

  const addHandoverNote = (entry: Omit<ShiftHandoverNote, 'id' | 'timestampIst'>) => {
    setHandovers((prev) => [
      { ...entry, id: `ho-${Date.now()}`, timestampIst: `${nowIstString().slice(0, 5)} IST` },
      ...prev,
    ]);
    void submitHandoverDb(entry);
  };

  const injectPressureSpike = () => {
    const t = nowIstString();
    setTelemetrySeries((prev) => [
      ...prev.slice(1),
      { time: t.slice(0, 5), pressureBar: 166.2, tempC: 77.8, oilBopd: 40650, gasMmscmd: 14.05, isAnomaly: true },
    ]);
    setEquipment((prev) =>
      prev.map((eq) =>
        eq.id === 'p304' ? { ...eq, status: 'CRITICAL', dischargePBar: 166.2, rpm: 0, loadPct: 0, valveState: 'ESD-304 CLOSED' } : eq
      )
    );
    setAlarms((prev) => [
      {
        id: Date.now(),
        timestampIst: t,
        tag: 'GGS2-PUMP-P304',
        asset: 'Crude Pump P-304',
        parameter: 'Simulated HH Discharge Surge',
        readingDisplay: '166.2 bar',
        limitDisplay: '162.0 bar HH',
        severity: 'CRITICAL',
        ack: false,
      },
      ...prev,
    ]);
    void triggerFaultScenarioDb('PRESSURE_SPIKE', user?.name ?? 'S. Dutta');
  };

  const injectCompressorOverheat = () => {
    const t = nowIstString();
    setEquipment((prev) =>
      prev.map((eq) =>
        eq.id === 'k201'
          ? { ...eq, status: 'CRITICAL', tempC: 94.2, note: 'Simulated bearing thermal excursion near 95 °C HH trip!' }
          : eq
      )
    );
    setAlarms((prev) => [
      {
        id: Date.now(),
        timestampIst: t,
        tag: 'BHN4-COMP-K201',
        asset: 'Compressor K-201',
        parameter: 'Simulated Bearing Overheat',
        readingDisplay: '94.2 °C',
        limitDisplay: '95.0 °C HH',
        severity: 'CRITICAL',
        ack: false,
      },
      ...prev,
    ]);
    void triggerFaultScenarioDb('COMPRESSOR_OVERHEAT', user?.name ?? 'S. Dutta');
  };

  const injectWellShutIn = () => {
    const t = nowIstString();
    setWells((prev) =>
      prev.map((w) => (w.id === 'MH-22' ? { ...w, status: 'Shut-In', chokePct: 0, downHrs: 6.0, oilBopd: 420 } : w))
    );
    setAlarms((prev) => [
      {
        id: Date.now(),
        timestampIst: t,
        tag: 'MH-WELL-22',
        asset: 'Well MH-22',
        parameter: 'Simulated Wellhead Shut-In',
        readingDisplay: '0% Choke',
        limitDisplay: 'Planned >40%',
        severity: 'WARNING',
        ack: false,
      },
      ...prev,
    ]);
    void triggerFaultScenarioDb('WELL_SHUT_IN', user?.name ?? 'S. Dutta');
  };

  const restoreNominal = () => {
    setWells(INITIAL_WELLS);
    setEquipment(INITIAL_EQUIPMENT);
    setTelemetrySeries(INITIAL_TELEMETRY_SERIES);
    setAlarms(INITIAL_ALARMS);
    setLastUpdated(nowIstString());
    void triggerFaultScenarioDb('RESTORE_NOMINAL', user?.name ?? 'S. Dutta');
  };

  const login = async (nextUser: AuthUser, password?: string) => {
    setUser(nextUser);
    const optimisticMask = await createMaskedCredentialFingerprint(password ?? '');
    const optimisticId = `local-${Date.now()}`;
    setAuthEvents((prev) => [
      {
        id: optimisticId,
        auth_user_id: null,
        email: nextUser.email ?? null,
        employee_id: nextUser.employeeId,
        operator_name: nextUser.name,
        role: nextUser.role,
        shift: nextUser.shift,
        asset_scope: nextUser.assetScope,
        credential_mask: optimisticMask,
        auth_provider: nextUser.email?.includes('@')
          ? 'SUPABASE_AUTH_PASSWORD'
          : 'EMPLOYEE_ID_SHIFT_SIGNIN',
        event_type: 'SIGN_IN',
        session_status: 'ACTIVE',
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);

    const res = await recordAuthLifecycleEvent({
      eventType: 'SIGN_IN',
      email: nextUser.email,
      employeeId: nextUser.employeeId,
      operatorName: nextUser.name,
      role: nextUser.role,
      shift: nextUser.shift,
      assetScope: nextUser.assetScope,
      password,
    });
    setAuthEvents((prev) => [res.record, ...prev.filter((r) => r.id !== optimisticId && r.id !== res.record.id)]);
    return { authNotice: res.authNotice, authError: res.authError };
  };

  const signUp = async (nextUser: AuthUser, password: string) => {
    setUser(nextUser);
    const res = await recordAuthLifecycleEvent({
      eventType: 'SIGN_UP',
      email: nextUser.email,
      employeeId: nextUser.employeeId,
      operatorName: nextUser.name,
      role: nextUser.role,
      shift: nextUser.shift,
      assetScope: nextUser.assetScope,
      password,
    });
    setAuthEvents((prev) => [res.record, ...prev.filter((r) => r.id !== res.record.id)]);
    return { authNotice: res.authNotice, authError: res.authError };
  };

  const logout = () => {
    const current = user;
    setUser(null);
    if (!current) return;
    void recordAuthLifecycleEvent({
      eventType: 'LOG_OUT',
      email: current.email,
      employeeId: current.employeeId,
      operatorName: current.name,
      role: current.role,
      shift: current.shift,
      assetScope: current.assetScope,
    }).then((res) => {
      setAuthEvents((prev) => [res.record, ...prev.filter((r) => r.id !== res.record.id)]);
    });
  };

  return (
    <TelemetryContext.Provider
      value={{
        dbConnected: isSupabaseConfigured,
        authEvents,
        theme,
        toggleTheme,
        setTheme,
        units,
        setUnits,
        user,
        login,
        signUp,
        logout,
        selectedInstallation,
        setSelectedInstallation,
        timeWindow,
        setTimeWindow,
        isLive,
        toggleLive: () => setIsLive((v) => !v),
        pollIntervalMs,
        setPollIntervalMs,
        lastUpdated,
        manualRefresh: tickTelemetry,
        wells,
        equipment,
        installations,
        telemetrySeries,
        alarms,
        handovers,
        whatIf,
        setWhatIf,
        analytics,
        totalOilBopd,
        totalGasMmscmd,
        avgManifoldBar,
        acknowledgeAlarm,
        acknowledgeAllAlarms,
        addAlarmNote,
        clearAlarm,
        updateEquipmentStatus,
        updateEquipmentThresholds,
        adjustWellChoke,
        logWellTest,
        addHandoverNote,
        injectPressureSpike,
        injectCompressorOverheat,
        injectWellShutIn,
        restoreNominal,
        simulatorMode,
        setSimulatorMode,
      }}
    >
      {children}
    </TelemetryContext.Provider>
  );
}

export function useTelemetry(): TelemetryContextValue {
  const ctx = useContext(TelemetryContext);
  if (!ctx) throw new Error('useTelemetry must be used inside TelemetryProvider');
  return ctx;
}
