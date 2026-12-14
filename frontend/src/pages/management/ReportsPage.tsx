import React, { useState } from 'react';
import { ClipboardCheck, Download, Printer } from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock, RevealGrid } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { formatFlow } from '@core/engine/analytics.ts';
import type { ShiftName } from '@core/types/monitoring.ts';

const SHIFTS: ShiftName[] = [
  'Shift A (06:00–14:00)',
  'Shift B (14:00–22:00)',
  'Shift C (22:00–06:00)',
];

export function ReportsPage() {
  const {
    user,
    wells,
    installations,
    alarms,
    handovers,
    analytics,
    totalGasMmscmd,
    units,
    addHandoverNote,
  } = useTelemetry();

  const [shift, setShift] = useState<ShiftName>(user?.shift ?? 'Shift B (14:00–22:00)');
  const [outgoingLead, setOutgoingLead] = useState(user?.name ?? 'S. Dutta');
  const [incomingLead, setIncomingLead] = useState('R. Verma');
  const [observations, setObservations] = useState('');
  const [pendingActions, setPendingActions] = useState('');
  const [signedOff, setSignedOff] = useState(true);
  const [notice, setNotice] = useState('');

  const handleSubmitHandover = (e: React.FormEvent) => {
    e.preventDefault();
    if (!observations.trim()) {
      setNotice('Please enter shift observations before logging the handover.');
      return;
    }
    addHandoverNote({
      shift,
      outgoingLead: outgoingLead.trim() || 'Shift Lead',
      incomingLead: incomingLead.trim() || 'Incoming Lead',
      observations: observations.trim(),
      pendingActions: pendingActions.trim() || 'Continue routine separator & pump monitoring.',
      signedOff,
    });
    setObservations('');
    setPendingActions('');
    setNotice(`Shift handover logged for ${shift}.`);
  };

  const exportDprJson = () => {
    const payload = {
      generatedAtIst: new Date().toLocaleString('en-IN'),
      preparedBy: user?.name ?? 'ONGC Operations',
      clusterSummary: {
        currentOilBopd: analytics.currentOilBopd,
        targetOilBopd: analytics.targetOilBopd,
        targetAttainmentPct: analytics.targetAttainmentPct,
        oilImprovementPct: analytics.oilImprovementPct,
        totalGasMmscmd,
        currentAvailabilityPct: analytics.currentAvailabilityPct,
        totalDeferredBbl: analytics.totalDeferredBbl,
        currentWaterCutPct: analytics.currentWaterCutPct,
      },
      installations,
      wellBreakdown: analytics.perWell,
      unacknowledgedAlarms: alarms.filter((a) => !a.ack),
      handoverLogbook: handovers,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ongc-dpr-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported Daily Production Report (JSON).');
  };

  return (
    <ConsoleLayout
      eyebrow="REPORTS & SHIFT HANDOVER"
      title="Daily Production Report (DPR) & Logbook"
      subtitle="Shiftwise oil/gas balances, installation targets, downtime deferrals, and verifiable operator handover sign-off records."
      actions={
        <>
          <button
            type="button"
            onClick={exportDprJson}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export DPR JSON
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            Print / Save PDF
          </button>
        </>
      }
    >
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] px-4 py-3 text-sm"
        >
          {notice}
        </div>
      )}

      {/* Summary KPI Bar */}
      <RevealGrid
        as="section"
        ariaLabel="DPR Executive Summary"
        className="ongc-strip grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--ongc-border)]"
      >
        <div className="p-5">
          <div className="text-xs text-[var(--ongc-muted)]">Net Cluster Oil Output</div>
          <div className="text-2xl font-bold font-display mt-1 tabular-nums">
            {formatFlow(analytics.currentOilBopd, units.flow)}
          </div>
          <div className="text-xs mt-1.5 font-mono text-[var(--ongc-status-ok)]">
            {analytics.targetAttainmentPct.toFixed(1)}% of {formatFlow(analytics.targetOilBopd, units.flow)} target
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-[var(--ongc-muted)]">Associated Gas Export</div>
          <div className="text-2xl font-bold font-display mt-1 tabular-nums">
            {totalGasMmscmd.toFixed(2)} MMSCMD
          </div>
          <div className="text-xs mt-1.5 font-mono text-[var(--ongc-dim)]">
            GOR {analytics.currentGorScfBbl.toFixed(1)} scf/bbl ({analytics.gasImprovementPct >= 0 ? '+' : ''}
            {analytics.gasImprovementPct.toFixed(2)}%)
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-[var(--ongc-muted)]">Operating Availability</div>
          <div className="text-2xl font-bold font-display mt-1 tabular-nums">
            {analytics.currentAvailabilityPct.toFixed(2)}%
          </div>
          <div className="text-xs mt-1.5 font-mono text-[var(--ongc-dim)]">
            {analytics.currentDownHrs.toFixed(1)} hrs downtime (vs {analytics.priorDownHrs.toFixed(1)}h)
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-[var(--ongc-muted)]">Deferred Crude Loss</div>
          <div className="text-2xl font-bold font-display mt-1 tabular-nums text-[var(--ongc-status-warn)]">
            {analytics.totalDeferredBbl.toFixed(1)} bbl
          </div>
          <div className="text-xs mt-1.5 font-mono text-[var(--ongc-dim)]">
            Deferral {analytics.deferralRatePct.toFixed(2)}% · WC {analytics.currentWaterCutPct.toFixed(2)}%
          </div>
        </div>
      </RevealGrid>

      {/* Installation Targets & Downtime Deferral Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <RevealBlock dir="left" delayMs={60} className="lg:col-span-4 ongc-panel p-6 space-y-4">
          <h2 className="text-lg font-semibold">Installation DPR Variance</h2>
          <div className="divide-y divide-[var(--ongc-border)]">
            {installations.map((inst) => {
              const variancePct = ((inst.actualKbopd - inst.targetKbopd) / inst.targetKbopd) * 100;
              return (
                <div key={inst.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-sm font-medium">
                    <span>{inst.name}</span>
                    <span
                      className="font-mono text-xs"
                      style={{
                        color: variancePct >= 0 ? 'var(--ongc-status-ok)' : 'var(--ongc-status-warn)',
                      }}
                    >
                      {variancePct >= 0 ? '+' : ''}
                      {variancePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs font-mono text-[var(--ongc-dim)]">
                    <span>Actual: {inst.actualKbopd.toFixed(2)}k</span>
                    <span>Target: {inst.targetKbopd.toFixed(2)}k</span>
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-[var(--ongc-bg-soft)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, (inst.actualKbopd / inst.maxKbopd) * 100)}%`,
                        backgroundColor: variancePct >= 0 ? 'var(--ongc-coral)' : 'var(--ongc-status-warn)',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </RevealBlock>

        <RevealBlock dir="right" delayMs={120} className="lg:col-span-8 ongc-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Wellwise Output & Deferral Ledger</h2>
            <span className="text-xs font-mono text-[var(--ongc-muted)]">
              24h Operating Window
            </span>
          </div>
          <div
            role="region"
            tabIndex={0}
            aria-label="Daily Production Report well breakdown table"
            className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ongc-coral)]"
          >
            <table className="w-full text-left border-collapse text-sm min-w-[660px]">
              <caption className="sr-only">
                Daily production, water cut, downtime hours, and deferred barrels per producing ONGC well
              </caption>
              <thead>
                <tr className="border-b border-[var(--ongc-border)] text-xs font-mono uppercase tracking-wider text-[var(--ongc-muted)]">
                  <th scope="col" className="py-3 pr-3">Well</th>
                  <th scope="col" className="py-3 px-3">Status</th>
                  <th scope="col" className="py-3 px-3 text-right">Oil Output</th>
                  <th scope="col" className="py-3 px-3 text-right">Shift Δ%</th>
                  <th scope="col" className="py-3 px-3 text-right">Water Cut</th>
                  <th scope="col" className="py-3 px-3 text-right">Downtime</th>
                  <th scope="col" className="py-3 pl-3 text-right">Deferred Loss</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ongc-border)]">
                {analytics.perWell.map((pw) => {
                  const meta = wells.find((w) => w.id === pw.id);
                  return (
                    <tr key={pw.id} className="hover:bg-[var(--ongc-bg-soft)]">
                      <td className="py-3 pr-3">
                        <div className="font-mono font-semibold">{pw.id}</div>
                        <div className="text-xs text-[var(--ongc-muted)]">{meta?.installation ?? 'Cluster'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={meta?.status ?? 'Flowing'} />
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatFlow(pw.oilBopd, units.flow)}
                      </td>
                      <td
                        className="py-3 px-3 text-right font-mono tabular-nums"
                        style={{
                          color: pw.oilChangePct >= 0 ? 'var(--ongc-status-ok)' : 'var(--ongc-status-crit)',
                        }}
                      >
                        {pw.oilChangePct >= 0 ? '+' : ''}
                        {pw.oilChangePct.toFixed(2)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {pw.waterCutPct.toFixed(2)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {pw.downHrs.toFixed(1)} h
                      </td>
                      <td className="py-3 pl-3 text-right font-mono tabular-nums text-[var(--ongc-status-warn)]">
                        {pw.deferredBbl.toFixed(1)} bbl
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </RevealBlock>
      </div>

      {/* Shift Handover Form & Logbook */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <RevealBlock dir="left" delayMs={60} className="lg:col-span-5">
          <form
            onSubmit={handleSubmitHandover}
            className="ongc-panel p-6 space-y-4"
          >
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[var(--ongc-coral)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold">Log Shift Handover Note</h2>
          </div>

          <div>
            <label htmlFor="handover-shift" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
              Shift Window
            </label>
            <select
              id="handover-shift"
              value={shift}
              onChange={(e) => setShift(e.target.value as ShiftName)}
              className="w-full px-3.5 py-2.5 text-sm ongc-field"
            >
              {SHIFTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="outgoing-lead" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
                Outgoing Lead
              </label>
              <input
                id="outgoing-lead"
                type="text"
                value={outgoingLead}
                onChange={(e) => setOutgoingLead(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm ongc-field"
              />
            </div>
            <div>
              <label htmlFor="incoming-lead" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
                Incoming Lead
              </label>
              <input
                id="incoming-lead"
                type="text"
                value={incomingLead}
                onChange={(e) => setIncomingLead(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm ongc-field"
              />
            </div>
          </div>

          <div>
            <label htmlFor="handover-obs" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
              Shift Observations &amp; Process Events
            </label>
            <textarea
              id="handover-obs"
              rows={3}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="e.g., GGS2-PUMP-P304 tripped on ESD-304 HH discharge pressure; MH-14 ESP steady at 64 Hz."
              required
              className="w-full px-3.5 py-2.5 text-sm ongc-field"
            />
          </div>

          <div>
            <label htmlFor="handover-pending" className="block text-xs font-medium text-[var(--ongc-muted)] mb-1.5">
              Pending Operator Actions
            </label>
            <textarea
              id="handover-pending"
              rows={2}
              value={pendingActions}
              onChange={(e) => setPendingActions(e.target.value)}
              placeholder="e.g., Inspect K-201 lube cooler differential; confirm MS-09 workover clearance."
              className="w-full px-3.5 py-2.5 text-sm ongc-field"
            />
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs text-[var(--ongc-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={signedOff}
              onChange={(e) => setSignedOff(e.target.checked)}
              className="w-4 h-4 accent-[var(--ongc-coral)]"
            />
            Digital sign-off confirmed by incoming shift engineer
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            Submit Handover Entry
          </button>
          </form>
        </RevealBlock>

        <RevealBlock dir="right" delayMs={120} className="lg:col-span-7">
          <section
            aria-label="Chronological shift handover logbook"
            className="ongc-panel p-6 space-y-4"
          >
          <div className="flex items-center justify-between pb-3 border-b border-[var(--ongc-border)]">
            <h2 className="text-lg font-semibold">Chronological Shift Logbook ({handovers.length})</h2>
            <span className="text-xs font-mono text-[var(--ongc-dim)]">IST Audit Trail</span>
          </div>
          <div className="divide-y divide-[var(--ongc-border)] max-h-[470px] overflow-y-auto pr-1">
            {handovers.map((note) => (
              <article key={note.id} className="py-4 first:pt-1 last:pb-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-[var(--ongc-coral)] font-semibold">{note.shift}</span>
                  <span className="text-[var(--ongc-dim)]">{note.timestampIst} IST</span>
                </div>
                <div className="text-xs font-mono text-[var(--ongc-muted)]">
                  Outgoing: <span className="text-[var(--ongc-ink)]">{note.outgoingLead}</span> → Incoming:{' '}
                  <span className="text-[var(--ongc-ink)]">{note.incomingLead}</span>
                </div>
                <p className="text-sm leading-relaxed">{note.observations}</p>
                <div className="text-xs text-[var(--ongc-muted)] pt-1 flex flex-wrap items-center justify-between gap-2">
                  <span>Pending: {note.pendingActions}</span>
                  <span
                    className="font-mono font-semibold"
                    style={{
                      color: note.signedOff ? 'var(--ongc-status-ok)' : 'var(--ongc-status-warn)',
                    }}
                  >
                    {note.signedOff ? 'SIGNED OFF' : 'PENDING SIGN-OFF'}
                  </span>
                </div>
              </article>
            ))}
          </div>
          </section>
        </RevealBlock>
      </div>
    </ConsoleLayout>
  );
}
