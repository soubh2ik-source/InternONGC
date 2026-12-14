import React, { useMemo, useRef, useState } from 'react';
import { Download, FlaskConical, SlidersHorizontal } from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { formatFlow, formatPressure, formatTemp } from '@core/engine/analytics.ts';

export function WellsPage() {
  const { wells, selectedInstallation, units, adjustWellChoke, logWellTest } = useTelemetry();

  const [search, setSearch] = useState('');
  const [liftFilter, setLiftFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedId, setSelectedId] = useState<string>(wells[0]?.id ?? 'MH-14');
  const [testOil, setTestOil] = useState<string>('1840');
  const [testWater, setTestWater] = useState<string>('300');
  const [testGas, setTestGas] = useState<string>('1.56');
  const [chokeDraft, setChokeDraft] = useState<number>(64);
  const [feedback, setFeedback] = useState<string>('');

  const testDialogRef = useRef<HTMLDialogElement>(null);

  const filtered = useMemo(() => {
    return wells.filter((w) => {
      if (selectedInstallation !== 'All Assets' && w.installation !== selectedInstallation) return false;
      if (liftFilter !== 'All' && w.liftType !== liftFilter) return false;
      if (statusFilter !== 'All' && w.status !== statusFilter) return false;
      if (
        search.trim() &&
        !w.id.toLowerCase().includes(search.toLowerCase()) &&
        !w.name.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [wells, selectedInstallation, liftFilter, statusFilter, search]);

  const activeWell = wells.find((w) => w.id === selectedId) ?? filtered[0] ?? wells[0];

  const openWellTest = () => {
    if (!activeWell) return;
    setTestOil(String(activeWell.oilBopd));
    setTestWater(String(activeWell.waterBwpd));
    setTestGas(String(activeWell.gasMmscfd));
    testDialogRef.current?.showModal();
  };

  const submitWellTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWell) return;
    logWellTest(activeWell.id, Number(testOil) || 0, Number(testWater) || 0, Number(testGas) || 0);
    setFeedback(`Logged separator test for ${activeWell.id}: ${testOil} BOPD, ${testWater} BWPD.`);
    testDialogRef.current?.close();
  };

  const exportCsv = () => {
    const header = 'Well_ID,Installation,Lift_Type,Status,WHP_bar,CHP_bar,Temp_C,Oil_BOPD,Water_BWPD,Gas_MMSCFD,Choke_Pct,Down_Hrs\n';
    const rows = filtered
      .map(
        (w) =>
          `${w.id},${w.installation},${w.liftType},${w.status},${w.whpBar},${w.chpBar},${w.tempC},${w.oilBopd},${w.waterBwpd},${w.gasMmscfd},${w.chokePct},${w.downHrs}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ongc-wells-production.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ConsoleLayout
      eyebrow="WELLHEAD & RESERVOIR MONITORING"
      title="Wells & Field Production Analytics"
      subtitle="Track wellhead tubing/casing pressures, artificial lift states, water cut, and choke settings across active wells."
      actions={
        <>
          <button
            type="button"
            onClick={openWellTest}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)] cursor-pointer"
          >
            <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
            Log Well Test
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Well CSV
          </button>
        </>
      }
    >
      {/* Filters */}
      <RevealBlock dir="up" delayMs={0}>
        <search className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="well-search" className="sr-only">
              Search Well ID or Name
            </label>
            <input
              id="well-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Well ID (e.g. MH-14)..."
              className="px-3.5 py-2 text-xs w-56 ongc-field"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <label htmlFor="lift-filter" className="text-[var(--ongc-muted)]">
              Lift:
            </label>
            <select
              id="lift-filter"
              value={liftFilter}
              onChange={(e) => setLiftFilter(e.target.value)}
              className="px-3 py-2 text-xs ongc-field"
            >
              {['All', 'ESP', 'Gas Lift', 'SRP', 'Natural Flow'].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <label htmlFor="well-status-filter" className="text-[var(--ongc-muted)]">
              Status:
            </label>
            <select
              id="well-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs ongc-field"
            >
              {['All', 'Flowing', 'Warning', 'Shut-In'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {feedback && (
          <div role="status" className="text-xs font-mono" style={{ color: 'var(--ongc-status-ok)' }}>
            {feedback}
          </div>
        )}
        </search>
      </RevealBlock>

      {/* Main Split: Well Ledger Table + Well Choke & Detail Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <RevealBlock dir="left" delayMs={60} className="lg:col-span-8 p-5 ongc-panel">
          <div tabIndex={0} role="region" aria-labelledby="wells-table-caption" className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[740px]">
              <caption id="wells-table-caption" className="sr-only">
                Active ONGC wells production, wellhead pressure, temperature, water cut, and status
              </caption>
              <thead>
                <tr className="border-b border-[var(--ongc-border)] font-mono text-[var(--ongc-muted)]">
                  <th scope="col" className="py-2.5 px-3">WELL</th>
                  <th scope="col" className="py-2.5 px-3">LIFT</th>
                  <th scope="col" className="py-2.5 px-3">WHP</th>
                  <th scope="col" className="py-2.5 px-3">TEMP</th>
                  <th scope="col" className="py-2.5 px-3">OIL</th>
                  <th scope="col" className="py-2.5 px-3">GAS (MMSCFD)</th>
                  <th scope="col" className="py-2.5 px-3">WATER CUT</th>
                  <th scope="col" className="py-2.5 px-3">CHOKE</th>
                  <th scope="col" className="py-2.5 px-3">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ongc-border)]">
                {filtered.map((w) => {
                  const wc = (((w.waterBwpd) / Math.max(w.oilBopd + w.waterBwpd, 1)) * 100).toFixed(1);
                  const selected = activeWell?.id === w.id;
                  return (
                    <tr
                      key={w.id}
                      onClick={() => {
                        setSelectedId(w.id);
                        setChokeDraft(w.chokePct);
                      }}
                      className={`cursor-pointer transition-colors ${
                        selected ? 'bg-[var(--ongc-coral-soft)]' : 'hover:bg-[var(--ongc-bg)]/60'
                      }`}
                    >
                      <th scope="row" className="py-3 px-3 text-left font-mono font-semibold">
                        <div>{w.id}</div>
                        <div className="font-sans font-normal text-[var(--ongc-dim)]">{w.installation}</div>
                      </th>
                      <td className="py-3 px-3">{w.liftType}</td>
                      <td className="py-3 px-3 font-mono tabular-nums">{formatPressure(w.whpBar, units.pressure)}</td>
                      <td className="py-3 px-3 font-mono tabular-nums">{formatTemp(w.tempC, units.temp)}</td>
                      <td className="py-3 px-3 font-mono tabular-nums font-semibold">{formatFlow(w.oilBopd, units.flow)}</td>
                      <td className="py-3 px-3 font-mono tabular-nums">{w.gasMmscfd}</td>
                      <td className="py-3 px-3 font-mono tabular-nums">{wc}%</td>
                      <td className="py-3 px-3 font-mono tabular-nums">{w.chokePct}%</td>
                      <td className="py-3 px-3">
                        <StatusBadge status={w.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </RevealBlock>

        {/* Selected Well Detail & Choke Control */}
        {activeWell && (
          <RevealBlock dir="right" delayMs={120} className="lg:col-span-4 self-start">
            <aside className="p-6 ongc-panel space-y-5">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--ongc-border)] pb-4">
              <div>
                <div className="text-xs font-mono text-[var(--ongc-coral)]">{activeWell.id} · {activeWell.liftType}</div>
                <h2 className="text-lg font-semibold tracking-tight mt-0.5">{activeWell.name}</h2>
              </div>
              <StatusBadge status={activeWell.status} />
            </div>

            <div className="grid grid-cols-2 gap-y-4 gap-x-4 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[var(--ongc-dim)]">TUBING WHP</div>
                <div className="text-sm font-semibold mt-0.5">{formatPressure(activeWell.whpBar, units.pressure)}</div>
              </div>
              <div>
                <div className="text-[var(--ongc-dim)]">CASING CHP</div>
                <div className="text-sm font-semibold mt-0.5">{formatPressure(activeWell.chpBar, units.pressure)}</div>
              </div>
              <div>
                <div className="text-[var(--ongc-dim)]">WATER RATE</div>
                <div className="text-sm font-semibold mt-0.5">{activeWell.waterBwpd} BWPD</div>
              </div>
              <div>
                <div className="text-[var(--ongc-dim)]">DOWNTIME (24H)</div>
                <div className="text-sm font-semibold mt-0.5">{activeWell.downHrs} hrs</div>
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--ongc-border)] space-y-3">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
                  <label htmlFor="choke-slider">Choke Opening</label>
                </span>
                <span className="tabular-nums font-semibold">{chokeDraft}%</span>
              </div>
              <input
                id="choke-slider"
                type="range"
                min={0}
                max={100}
                step={2}
                value={chokeDraft}
                onChange={(e) => setChokeDraft(Number(e.target.value))}
                className="w-full accent-[var(--ongc-coral)]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    adjustWellChoke(activeWell.id, chokeDraft);
                    setFeedback(`Updated choke on ${activeWell.id} to ${chokeDraft}%.`);
                  }}
                  className="flex-1 py-2 rounded-full text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                >
                  Apply Choke Setting
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChokeDraft(0);
                    adjustWellChoke(activeWell.id, 0);
                    setFeedback(`Well ${activeWell.id} placed in Shut-In state.`);
                  }}
                  className="px-3.5 py-2 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-status-crit)] cursor-pointer"
                >
                  Shut-In
                </button>
              </div>
            </div>
            </aside>
          </RevealBlock>
        )}
      </div>

      {/* Log Well Test Modal */}
      <dialog
        ref={testDialogRef}
        aria-labelledby="well-test-title"
        className="m-auto p-6 ongc-panel text-[var(--ongc-ink)] max-w-md w-[92%] backdrop:bg-black/70"
      >
        <form onSubmit={submitWellTest} className="space-y-4">
          <h3 id="well-test-title" className="text-base font-semibold">
            Log Separator Well Test — {activeWell?.id}
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="wt-oil" className="block mb-1 font-medium">Measured Oil Rate (BOPD)</label>
              <input
                id="wt-oil"
                type="number"
                required
                value={testOil}
                onChange={(e) => setTestOil(e.target.value)}
                className="w-full px-3 py-2 font-mono ongc-field"
              />
            </div>
            <div>
              <label htmlFor="wt-water" className="block mb-1 font-medium">Measured Water Rate (BWPD)</label>
              <input
                id="wt-water"
                type="number"
                required
                value={testWater}
                onChange={(e) => setTestWater(e.target.value)}
                className="w-full px-3 py-2 font-mono ongc-field"
              />
            </div>
            <div>
              <label htmlFor="wt-gas" className="block mb-1 font-medium">Measured Gas Rate (MMSCFD)</label>
              <input
                id="wt-gas"
                type="number"
                step="0.01"
                required
                value={testGas}
                onChange={(e) => setTestGas(e.target.value)}
                className="w-full px-3 py-2 font-mono ongc-field"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => testDialogRef.current?.close()}
              className="px-4 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
            >
              Save Test
            </button>
          </div>
        </form>
      </dialog>
    </ConsoleLayout>
  );
}
