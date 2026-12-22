import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Play, PowerOff, Wrench } from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { createWorkOrderDb } from '@db/supabaseDatabase.ts';
import { formatPressure, formatTemp } from '@core/engine/analytics.ts';

export function EquipmentPage() {
  const { equipment, units, updateEquipmentStatus, selectedInstallation, user } = useTelemetry();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialId = searchParams.get('unit') ?? equipment[0]?.id ?? 'k201';
  const [selectedId, setSelectedId] = useState(initialId);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [woNote, setWoNote] = useState('');
  const [notice, setNotice] = useState('');
  const woDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const paramId = searchParams.get('unit');
    if (paramId && equipment.some((e) => e.id === paramId)) {
      setSelectedId(paramId);
    }
  }, [searchParams, equipment]);

  const visibleList = equipment.filter((e) => {
    if (selectedInstallation !== 'All Assets' && e.installation !== selectedInstallation) return false;
    if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
    return true;
  });

  const active = equipment.find((e) => e.id === selectedId) ?? visibleList[0] ?? equipment[0];

  const selectUnit = (id: string) => {
    setSelectedId(id);
    setSearchParams({ unit: id });
  };

  const tempRatio = active ? Math.min(100, Math.max(0, (active.tempC / active.tripTempC) * 100)) : 0;
  const pressRatio = active ? Math.min(100, Math.max(0, (active.dischargePBar / active.tripPBar) * 100)) : 0;

  const exportUnitCsv = () => {
    if (!active) return;
    const csv = `Tag,Name,Status,Suction_bar,Discharge_bar,Temp_C,High_Temp_C,Trip_Temp_C,Vibration_mm_s,Load_Pct,RPM,Valve\n${active.tag},"${active.name}",${active.status},${active.suctionPBar},${active.dischargePBar},${active.tempC},${active.highTempC},${active.tripTempC},${active.vibrationMmS},${active.loadPct},${active.rpm},${active.valveState}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.tag.toLowerCase()}-telemetry.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const submitWorkOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const noteText = woNote || 'Preventive thermal & vibration inspection';
    void createWorkOrderDb(active.id, noteText, user?.name ?? 'S. Dutta');
    setNotice(`Work order created for ${active.tag}: "${noteText}"`);
    setWoNote('');
    woDialogRef.current?.close();
  };

  return (
    <ConsoleLayout
      eyebrow="MACHINE & PROCESS UNIT DIAGNOSTICS"
      title="Equipment Health, Schematics & Envelopes"
      subtitle="Inspect suction/discharge pressures, bearing temperatures, vibration, valve states, and operating safety envelopes per unit."
      actions={
        <>
          <button
            type="button"
            onClick={() => woDialogRef.current?.showModal()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)] cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            Create Work Order
          </button>
          <button
            type="button"
            onClick={exportUnitCsv}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download Unit CSV
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Asset Selector (Minimal clean list) */}
        <RevealBlock dir="left" delayMs={60} className="lg:col-span-4 self-start">
          <div className="ongc-strip">
          <div className="p-3.5 border-b border-[var(--ongc-border)] flex flex-wrap gap-1.5 text-xs">
            {['ALL', 'CRITICAL', 'WARNING', 'RUNNING', 'STANDBY'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-full font-mono cursor-pointer transition-colors ${
                  statusFilter === st
                    ? 'bg-[var(--ongc-coral)] text-white'
                    : 'text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[var(--ongc-border)]">
            {visibleList.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => selectUnit(u.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  active?.id === u.id
                    ? 'bg-[var(--ongc-coral-soft)]'
                    : 'hover:bg-[var(--ongc-card-elevated)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-[var(--ongc-muted)]">{u.tag}</span>
                  <StatusBadge status={u.status} />
                </div>
                <div className="text-sm font-semibold mt-1">{u.name}</div>
                <div className="text-xs font-mono text-[var(--ongc-dim)] mt-1">
                  {formatPressure(u.dischargePBar, units.pressure)} · {formatTemp(u.tempC, units.temp)}
                </div>
              </button>
            ))}
          </div>
          </div>
        </RevealBlock>

        {/* Right Diagnostic Workspace */}
        {active && (
          <RevealBlock dir="right" delayMs={120} className="lg:col-span-8">
            <div className="p-6 ongc-panel space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--ongc-border)]">
                <div>
                  <div className="text-xs font-mono text-[var(--ongc-coral)]">
                    {active.tag} · {active.type.toUpperCase()} · {active.installation}
                  </div>
                  <h2 className="text-xl font-bold mt-0.5">{active.name}</h2>
                  <p className="text-xs text-[var(--ongc-muted)] mt-1">{active.note}</p>
                </div>
                <StatusBadge status={active.status} />
              </div>

              {notice && (
                <div role="status" className="text-xs font-mono text-[var(--ongc-status-ok)]">
                  {notice}
                </div>
              )}

              {/* Process Schematic SVG */}
              <div className="p-4 rounded-lg bg-[var(--ongc-bg-soft)]/60">
                <div className="text-xs font-mono text-[var(--ongc-muted)] mb-2">
                  Live Unit Schematic &amp; Sensors
                </div>
                <div tabIndex={0} role="region" aria-label="Unit schematic diagram" className="w-full overflow-x-auto">
                  <svg viewBox="0 0 640 165" className="w-full min-w-[460px] h-44">
                    <line x1="25" y1="82" x2="210" y2="82" stroke="var(--ongc-status-info)" strokeWidth="5" />
                    <line x1="430" y1="82" x2="615" y2="82" stroke="var(--ongc-coral)" strokeWidth="5" />
                    <rect
                      x="210"
                      y="32"
                      width="220"
                      height="100"
                      rx="10"
                      fill="var(--ongc-card)"
                      stroke={active.status === 'CRITICAL' ? 'var(--ongc-status-crit)' : active.status === 'WARNING' ? 'var(--ongc-status-warn)' : 'var(--ongc-coral)'}
                      strokeWidth="2"
                    />
                    <text x="320" y="72" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ongc-ink)">
                      {active.tag}
                    </text>
                    <text x="320" y="94" textAnchor="middle" fontSize="12" fontFamily="monospace" fill="var(--ongc-muted)">
                      {active.valveState} · {active.rpm > 0 ? `${active.rpm} RPM` : `${active.loadPct}% LOAD`}
                    </text>
                    <text x="45" y="64" fontSize="12" fontFamily="monospace" fill="var(--ongc-status-info)">
                      SUCTION: {formatPressure(active.suctionPBar, units.pressure)}
                    </text>
                    <text x="450" y="64" fontSize="12" fontFamily="monospace" fill="var(--ongc-coral)">
                      DISCH: {formatPressure(active.dischargePBar, units.pressure)}
                    </text>
                    <text x="320" y="154" textAnchor="middle" fontSize="12" fontFamily="monospace" fill="var(--ongc-muted)">
                      ΔP: {formatPressure(+(active.dischargePBar - active.suctionPBar).toFixed(1), units.pressure)} · VIBRATION: {active.vibrationMmS} mm/s
                    </text>
                  </svg>
                </div>
              </div>

              {/* Envelope Bars (Flat clean comparison, zero inner card clutter) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs font-mono pt-1">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[var(--ongc-muted)]">THERMAL ENVELOPE</span>
                    <span className="tabular-nums">
                      {formatTemp(active.tempC, units.temp)} / {formatTemp(active.tripTempC, units.temp)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--ongc-bg-soft)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${tempRatio}%`,
                        backgroundColor:
                          active.tempC >= active.tripTempC
                            ? 'var(--ongc-status-crit)'
                            : active.tempC >= active.highTempC
                            ? 'var(--ongc-status-warn)'
                            : 'var(--ongc-status-ok)',
                      }}
                    />
                  </div>
                  <div className="text-[var(--ongc-dim)]">
                    Baseline: {formatTemp(active.baselineTempC, units.temp)} · High: {formatTemp(active.highTempC, units.temp)}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[var(--ongc-muted)]">PRESSURE ENVELOPE</span>
                    <span className="tabular-nums">
                      {formatPressure(active.dischargePBar, units.pressure)} / {formatPressure(active.tripPBar, units.pressure)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--ongc-bg-soft)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pressRatio}%`,
                        backgroundColor:
                          active.dischargePBar >= active.tripPBar
                            ? 'var(--ongc-status-crit)'
                            : active.dischargePBar >= active.highPBar
                            ? 'var(--ongc-status-warn)'
                            : 'var(--ongc-status-info)',
                      }}
                    />
                  </div>
                  <div className="text-[var(--ongc-dim)]">
                    High Limit: {formatPressure(active.highPBar, units.pressure)} · Runtime: {active.runtimeHrs.toLocaleString()}h
                  </div>
                </div>
              </div>

              {/* Operator Command Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--ongc-border)]">
                <div className="text-xs text-[var(--ongc-muted)]">Unit Control Simulation</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      updateEquipmentStatus(active.id, 'RUNNING');
                      setNotice(`${active.tag} switched to RUNNING state.`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:border-[var(--ongc-status-ok)] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    Set Running
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateEquipmentStatus(active.id, 'STANDBY');
                      setNotice(`${active.tag} placed on STANDBY.`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:border-[var(--ongc-status-warn)] cursor-pointer"
                  >
                    <PowerOff className="w-3.5 h-3.5" aria-hidden="true" />
                    Set Standby
                  </button>
                </div>
              </div>
            </div>
          </RevealBlock>
        )}
      </div>

      {/* Create Work Order Dialog */}
      <dialog
        ref={woDialogRef}
        aria-labelledby="wo-title"
        className="m-auto p-6 ongc-panel text-[var(--ongc-ink)] max-w-md w-[92%] backdrop:bg-black/70"
      >
        <form onSubmit={submitWorkOrder} className="space-y-4">
          <h3 id="wo-title" className="text-base font-semibold">
            Flag Maintenance Work Order — {active?.tag}
          </h3>
          <div className="space-y-2 text-xs">
            <label htmlFor="wo-notes" className="block font-medium">
              Fault Observation / Recommended Action
            </label>
            <textarea
              id="wo-notes"
              rows={3}
              required
              value={woNote}
              onChange={(e) => setWoNote(e.target.value)}
              placeholder="e.g., Inspect outboard bearing lubrication & cooling loop..."
              className="w-full p-3 ongc-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => woDialogRef.current?.close()}
              className="px-4 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
            >
              Submit Work Order
            </button>
          </div>
        </form>
      </dialog>
    </ConsoleLayout>
  );
}
