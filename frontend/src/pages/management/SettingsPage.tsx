import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertOctagon, Flame, History, Moon, RotateCcw, Save, Sliders, Sun, Wrench } from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { saveUnitPreferencesDb } from '@db/supabaseDatabase.ts';
import type { EquipmentUnit, UnitPreferences } from '@core/types/monitoring.ts';

interface ThresholdDraft {
  highTempC: number;
  tripTempC: number;
  highPBar: number;
  tripPBar: number;
}

const ROLE_MATRIX = [
  {
    role: 'Operator',
    scope: 'Assigned Platform / GGS',
    rights: 'Acknowledge alarms, log well tests, submit shift handovers, trigger standby start.',
  },
  {
    role: 'Production Engineer',
    scope: 'Cluster-Wide (Mumbai + Mehsana)',
    rights: 'Adjust well chokes, run What-If analytics optimization, export DPRs & datasets.',
  },
  {
    role: 'Plant Manager',
    scope: 'Asset & Export Pipelines',
    rights: 'Full visibility on KPIs, target variance approval, turnaround work orders.',
  },
  {
    role: 'Admin',
    scope: 'SCADA System Configuration',
    rights: 'Edit H/HH alarm & trip limits, manage telemetry feed mode & operator access.',
  },
];

export function SettingsPage() {
  const {
    theme,
    setTheme,
    units,
    setUnits,
    pollIntervalMs,
    setPollIntervalMs,
    isLive,
    toggleLive,
    simulatorMode,
    setSimulatorMode,
    equipment,
    updateEquipmentThresholds,
    injectPressureSpike,
    injectCompressorOverheat,
    injectWellShutIn,
    restoreNominal,
    user,
  } = useTelemetry();

  const [drafts, setDrafts] = useState<Record<string, ThresholdDraft>>(() => {
    const initial: Record<string, ThresholdDraft> = {};
    for (const u of equipment) {
      initial[u.id] = {
        highTempC: u.highTempC,
        tripTempC: u.tripTempC,
        highPBar: u.highPBar,
        tripPBar: u.tripPBar,
      };
    }
    return initial;
  });

  const [feedback, setFeedback] = useState('');

  const handleFieldChange = (id: string, key: keyof ThresholdDraft, val: string) => {
    const parsed = Number(val);
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] ?? { highTempC: 80, tripTempC: 90, highPBar: 150, tripPBar: 160 }),
        [key]: Number.isFinite(parsed) ? parsed : 0,
      },
    }));
  };

  const handleSaveThreshold = (unit: EquipmentUnit) => {
    const d = drafts[unit.id];
    if (!d) return;
    if (d.tripTempC <= d.highTempC || d.tripPBar <= d.highPBar) {
      setFeedback(`Validation error for ${unit.tag}: Trip (HH) limit must be strictly greater than High (H) limit.`);
      return;
    }
    updateEquipmentThresholds(unit.id, d.highTempC, d.tripTempC, d.highPBar, d.tripPBar);
    setFeedback(`Saved H/HH alarm thresholds for ${unit.tag}.`);
  };

  const runSimulationAction = (label: string, fn: () => void) => {
    fn();
    setFeedback(`Telemetry simulator executed: ${label}. Check Dashboard, Alarms, and Equipment screens.`);
  };

  return (
    <ConsoleLayout
      eyebrow="SYSTEM CONFIGURATION & SIMULATOR"
      title="Thresholds, Display Units & Fault Simulator"
      subtitle="Calibrate H/HH equipment trip boundaries, switch engineering units, control polling cadence, and test incident scenarios."
      actions={
        <>
          <button
            type="button"
            onClick={() => setTheme(theme === 'obsidian' ? 'light' : 'obsidian')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)] cursor-pointer"
          >
            {theme === 'obsidian' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            Theme: {theme === 'obsidian' ? 'Obsidian' : 'Light'}
          </button>
          <button
            type="button"
            onClick={() => runSimulationAction('Restore Nominal Baseline', restoreNominal)}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Restore Nominal Baseline
          </button>
        </>
      }
    >
      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] px-4 py-3 text-sm"
        >
          {feedback}
        </div>
      )}

      {/* Telemetry Mode, Polling & Fault Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <RevealBlock dir="left" delayMs={60} className="lg:col-span-6">
          <section className="ongc-panel p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-[var(--ongc-coral)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Telemetry Feed &amp; Test Scenarios</h2>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-mono uppercase tracking-wider text-[var(--ongc-muted)]">
              Data Source Mode
            </span>
            <div className="flex flex-wrap gap-2">
              {(['SIMULATED', 'LIVE_API'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setSimulatorMode(mode);
                    setFeedback(
                      mode === 'LIVE_API'
                        ? 'Switched to LIVE_API mode (awaiting external SCADA OPC-UA/REST bridge; retaining cached live buffer).'
                        : 'Switched to deterministic Telemetry Simulator mode.'
                    );
                  }}
                  className="px-4 py-2 rounded-full text-xs font-mono border cursor-pointer"
                  style={{
                    backgroundColor: simulatorMode === mode ? 'var(--ongc-cream)' : 'transparent',
                    color: simulatorMode === mode ? 'var(--ongc-cream-ink)' : 'var(--ongc-ink)',
                    borderColor: simulatorMode === mode ? 'var(--ongc-cream)' : 'var(--ongc-border-strong)',
                  }}
                >
                  {mode === 'SIMULATED' ? 'Telemetry Simulator (Local)' : 'Live SCADA REST Bridge'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-[var(--ongc-border)] py-4">
            <div>
              <span className="block text-xs font-mono uppercase tracking-wider text-[var(--ongc-muted)]">
                Polling Cadence
              </span>
              <div className="flex gap-2 mt-2">
                {[1000, 2000, 5000].map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => setPollIntervalMs(ms)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-mono border cursor-pointer"
                    style={{
                      backgroundColor: pollIntervalMs === ms ? 'var(--ongc-coral-soft)' : 'transparent',
                      borderColor: pollIntervalMs === ms ? 'var(--ongc-coral)' : 'var(--ongc-border)',
                      color: pollIntervalMs === ms ? 'var(--ongc-coral)' : 'var(--ongc-ink)',
                    }}
                  >
                    {ms / 1000}s
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-mono uppercase tracking-wider text-[var(--ongc-muted)]">
                Live Stream State
              </span>
              <button
                type="button"
                onClick={toggleLive}
                className="mt-2 px-4 py-1.5 rounded-full text-xs font-mono border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-bg-soft)] cursor-pointer"
              >
                {isLive ? 'Stream Active (Pause)' : 'Stream Paused (Resume)'}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-mono uppercase tracking-wider text-[var(--ongc-muted)]">
              Scenario & Fault Test Triggers
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => runSimulationAction('Manifold & P-304 Pressure Spike', injectPressureSpike)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--ongc-status-crit)] text-xs font-medium hover:bg-[var(--ongc-coral-soft)] cursor-pointer text-left"
              >
                <AlertOctagon className="w-4 h-4 text-[var(--ongc-status-crit)] shrink-0" aria-hidden="true" />
                Inject Pressure Spike (P-304)
              </button>
              <button
                type="button"
                onClick={() => runSimulationAction('K-201 Compressor Overheat', injectCompressorOverheat)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--ongc-status-warn)] text-xs font-medium hover:bg-[var(--ongc-coral-soft)] cursor-pointer text-left"
              >
                <Flame className="w-4 h-4 text-[var(--ongc-status-warn)] shrink-0" aria-hidden="true" />
                Inject Overheat (K-201)
              </button>
              <button
                type="button"
                onClick={() => runSimulationAction('Well MH-22 Emergency Shut-In', injectWellShutIn)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--ongc-border-strong)] text-xs font-medium hover:bg-[var(--ongc-bg-soft)] cursor-pointer text-left"
              >
                <Wrench className="w-4 h-4 text-[var(--ongc-coral)] shrink-0" aria-hidden="true" />
                Simulate Well Shut-In (MH-22)
              </button>
              <button
                type="button"
                onClick={() => runSimulationAction('Restore Nominal Cluster State', restoreNominal)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--ongc-status-ok)] text-xs font-medium hover:bg-[var(--ongc-bg-soft)] cursor-pointer text-left"
              >
                <RotateCcw className="w-4 h-4 text-[var(--ongc-status-ok)] shrink-0" aria-hidden="true" />
                Restore All Nominal Values
              </button>
            </div>
          </div>
          </section>
        </RevealBlock>

        {/* Engineering Units & Theme */}
        <RevealBlock dir="right" delayMs={120} className="lg:col-span-6">
          <section className="ongc-panel p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-[var(--ongc-coral)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Engineering Units &amp; Appearance</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="unit-pressure" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
                Pressure Unit
              </label>
              <select
                id="unit-pressure"
                value={units.pressure}
                onChange={(e) =>
                  setUnits({ ...units, pressure: e.target.value as UnitPreferences['pressure'] })
                }
                className="w-full px-3 py-2 text-sm ongc-field"
              >
                <option value="bar">bar</option>
                <option value="psi">psi</option>
                <option value="kgcm2">kg/cm²</option>
              </select>
            </div>

            <div>
              <label htmlFor="unit-temp" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
                Temperature Unit
              </label>
              <select
                id="unit-temp"
                value={units.temp}
                onChange={(e) => setUnits({ ...units, temp: e.target.value as UnitPreferences['temp'] })}
                className="w-full px-3 py-2 text-sm ongc-field"
              >
                <option value="C">°C (Celsius)</option>
                <option value="F">°F (Fahrenheit)</option>
              </select>
            </div>

            <div>
              <label htmlFor="unit-flow" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
                Liquid Flow Unit
              </label>
              <select
                id="unit-flow"
                value={units.flow}
                onChange={(e) => setUnits({ ...units, flow: e.target.value as UnitPreferences['flow'] })}
                className="w-full px-3 py-2 text-sm ongc-field"
              >
                <option value="BOPD">BOPD (bbl/d)</option>
                <option value="M3D">m³/d (Cubic Meters)</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--ongc-border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Console Color Theme</div>
              <div className="text-xs text-[var(--ongc-muted)] mt-0.5">
                Switch between Obsidian Dark and Daylight Light.
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTheme('obsidian')}
                className="px-4 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
                style={{
                  backgroundColor: theme === 'obsidian' ? 'var(--ongc-cream)' : 'transparent',
                  color: theme === 'obsidian' ? 'var(--ongc-cream-ink)' : 'var(--ongc-ink)',
                  borderColor: 'var(--ongc-border-strong)',
                }}
              >
                Obsidian Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme('light')}
                className="px-4 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
                style={{
                  backgroundColor: theme === 'light' ? 'var(--ongc-cream)' : 'transparent',
                  color: theme === 'light' ? 'var(--ongc-cream-ink)' : 'var(--ongc-ink)',
                  borderColor: 'var(--ongc-border-strong)',
                }}
              >
                Daylight Light
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--ongc-border)] text-xs space-y-1">
            <div className="font-mono text-[var(--ongc-coral)]">Active Operator Session</div>
            <div className="text-sm font-semibold">
              {user ? `${user.name} (${user.employeeId})` : 'Unauthenticated Preview'}
            </div>
            <div className="text-[var(--ongc-muted)]">
              Role: {user?.role ?? 'Guest'} · Shift: {user?.shift ?? 'N/A'} · Scope: {user?.assetScope ?? 'All Assets'}
            </div>
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  void saveUnitPreferencesDb({
                    employeeId: user?.employeeId ?? 'ONGC-104892',
                    theme,
                    units,
                    pollIntervalMs,
                    isLive,
                    simulatorMode,
                  });
                  setFeedback('Saved console units, polling cadence, and theme preferences to Supabase.');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-bg-soft)] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
                Save Console Preferences
              </button>
              <Link
                to="/login-history"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-bg-soft)]"
              >
                <History className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
                Open Live Login History
              </Link>
            </div>
          </div>
          </section>
        </RevealBlock>
      </div>

      {/* Equipment H / HH Threshold Calibration Table */}
      <RevealBlock dir="up" delayMs={60}>
        <section className="ongc-panel p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Equipment High (H) & Trip (HH) Alarm Thresholds</h2>
            <p className="text-xs text-[var(--ongc-muted)] mt-0.5">
              Thresholds are evaluated natively in °C and bar across live equipment diagnostics and margin analytics.
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--ongc-muted)]">{equipment.length} Units Configured</span>
        </div>

        <div
          role="region"
          tabIndex={0}
          aria-label="Editable equipment pressure and temperature alarm thresholds"
          className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ongc-coral)]"
        >
          <table className="w-full text-left border-collapse text-sm min-w-[760px]">
            <caption className="sr-only">
              Editable high and trip thresholds for temperature and discharge pressure per unit
            </caption>
            <thead>
              <tr className="border-b border-[var(--ongc-border)] text-xs font-mono uppercase tracking-wider text-[var(--ongc-muted)]">
                <th scope="col" className="py-3 pr-3">Asset Tag</th>
                <th scope="col" className="py-3 px-3">State</th>
                <th scope="col" className="py-3 px-3">High Temp (°C)</th>
                <th scope="col" className="py-3 px-3">Trip Temp (°C)</th>
                <th scope="col" className="py-3 px-3">High Press (bar)</th>
                <th scope="col" className="py-3 px-3">Trip Press (bar)</th>
                <th scope="col" className="py-3 pl-3 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ongc-border)]">
              {equipment.map((u) => {
                const draft = drafts[u.id] ?? {
                  highTempC: u.highTempC,
                  tripTempC: u.tripTempC,
                  highPBar: u.highPBar,
                  tripPBar: u.tripPBar,
                };
                return (
                  <tr key={u.id}>
                    <td className="py-3 pr-3">
                      <div className="font-mono font-semibold">{u.tag}</div>
                      <div className="text-xs text-[var(--ongc-muted)]">{u.name}</div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="0.5"
                        aria-label={`${u.tag} High Temperature limit`}
                        value={draft.highTempC}
                        onChange={(e) => handleFieldChange(u.id, 'highTempC', e.target.value)}
                        className="w-24 px-2.5 py-1.5 font-mono text-xs ongc-field"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="0.5"
                        aria-label={`${u.tag} Trip Temperature limit`}
                        value={draft.tripTempC}
                        onChange={(e) => handleFieldChange(u.id, 'tripTempC', e.target.value)}
                        className="w-24 px-2.5 py-1.5 font-mono text-xs ongc-field"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="1"
                        aria-label={`${u.tag} High Pressure limit`}
                        value={draft.highPBar}
                        onChange={(e) => handleFieldChange(u.id, 'highPBar', e.target.value)}
                        className="w-24 px-2.5 py-1.5 font-mono text-xs ongc-field"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="number"
                        step="1"
                        aria-label={`${u.tag} Trip Pressure limit`}
                        value={draft.tripPBar}
                        onChange={(e) => handleFieldChange(u.id, 'tripPBar', e.target.value)}
                        className="w-24 px-2.5 py-1.5 font-mono text-xs ongc-field"
                      />
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSaveThreshold(u)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                      >
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </section>
      </RevealBlock>

      {/* Role Access Summary Table */}
      <RevealBlock dir="up" delayMs={80}>
        <section className="ongc-panel p-6 space-y-4">
        <h2 className="text-lg font-semibold">Role-Based Access Governance</h2>
        <div
          role="region"
          tabIndex={0}
          aria-label="ONGC role-based permissions table"
          className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ongc-coral)]"
        >
          <table className="w-full text-left border-collapse text-sm min-w-[540px]">
            <caption className="sr-only">ONGC Monitoring Console role permissions summary</caption>
            <thead>
              <tr className="border-b border-[var(--ongc-border)] text-xs font-mono uppercase tracking-wider text-[var(--ongc-muted)]">
                <th scope="col" className="py-3 pr-4">Role</th>
                <th scope="col" className="py-3 px-4">Operational Scope</th>
                <th scope="col" className="py-3 pl-4">Authorized Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ongc-border)]">
              {ROLE_MATRIX.map((r) => (
                <tr key={r.role}>
                  <td className="py-3 pr-4 font-mono font-semibold text-[var(--ongc-coral)]">{r.role}</td>
                  <td className="py-3 px-4">{r.scope}</td>
                  <td className="py-3 pl-4 text-[var(--ongc-muted)]">{r.rights}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </section>
      </RevealBlock>
    </ConsoleLayout>
  );
}
