import React, { useMemo, useRef, useState } from 'react';
import { CheckCheck, Download, MessageSquarePlus, Volume2, VolumeX } from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { StatusBadge } from '@/components/ui/StatusBadge.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';

export function AlarmsPage() {
  const { alarms, acknowledgeAlarm, acknowledgeAllAlarms, addAlarmNote, clearAlarm } = useTelemetry();

  const [filter, setFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'NORMAL' | 'UNACK'>('ALL');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [muted, setMuted] = useState(false);
  const [noteAlarmId, setNoteAlarmId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const noteDialogRef = useRef<HTMLDialogElement>(null);

  const filtered = useMemo(() => {
    return alarms.filter((a) => {
      if (filter === 'UNACK' && a.ack) return false;
      if ((filter === 'CRITICAL' || filter === 'WARNING' || filter === 'NORMAL') && a.severity !== filter) {
        return false;
      }
      if (
        search.trim() &&
        !a.tag.toLowerCase().includes(search.toLowerCase()) &&
        !a.asset.toLowerCase().includes(search.toLowerCase()) &&
        !a.parameter.toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [alarms, filter, search]);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openNoteModal = (id: number, existing?: string) => {
    setNoteAlarmId(id);
    setNoteDraft(existing ?? '');
    noteDialogRef.current?.showModal();
  };

  const saveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (noteAlarmId !== null) {
      addAlarmNote(noteAlarmId, noteDraft.trim());
    }
    noteDialogRef.current?.close();
  };

  const exportAuditCsv = () => {
    const header = 'Time_IST,Tag,Asset,Parameter,Reading,Limit,Severity,Acknowledged,Ack_By,Note\n';
    const rows = filtered
      .map(
        (a) =>
          `${a.timestampIst},${a.tag},"${a.asset}","${a.parameter}",${a.readingDisplay},${a.limitDisplay},${a.severity},${a.ack},${a.ackBy ?? ''},"${a.operatorNote ?? ''}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ongc-alarm-audit-log.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <ConsoleLayout
      eyebrow="SAFETY & TRIP TRIAGE"
      title="Alarms & Operational Event Log"
      subtitle="Auditable severity log pairing non-color icons with pressure, temperature, and valve state excursions."
      actions={
        <>
          <button
            type="button"
            onClick={() => setMuted((v) => !v)}
            aria-pressed={muted}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)] cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" aria-hidden="true" /> : <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />}
            {muted ? 'Horn Silenced' : 'Audible Active'}
          </button>
          <button
            type="button"
            onClick={exportAuditCsv}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export Audit CSV
          </button>
        </>
      }
    >
      {/* Filter & Bulk Action Bar */}
      <RevealBlock dir="up" delayMs={0}>
        <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'CRITICAL', 'WARNING', 'UNACK', 'NORMAL'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              aria-pressed={filter === tab}
              className={`px-3.5 py-1.5 rounded-full text-xs font-mono border cursor-pointer transition-colors ${
                filter === tab
                  ? 'bg-[var(--ongc-coral)] text-white border-[var(--ongc-coral)]'
                  : 'border-[var(--ongc-border)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="alarm-search" className="sr-only">
            Filter alarms by tag or parameter
          </label>
          <input
            id="alarm-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tag or asset..."
            className="px-3.5 py-2 text-xs ongc-field"
          />

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                acknowledgeAllAlarms(selectedIds);
                setSelectedIds([]);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
            >
              <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Acknowledge Selected ({selectedIds.length})
            </button>
          )}
        </div>
        </div>
      </RevealBlock>

      {/* Alarm Table */}
      <RevealBlock dir="up" delayMs={80}>
        <div className="p-5 ongc-panel">
        <div tabIndex={0} role="region" aria-labelledby="alarms-table-caption" className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[820px]">
            <caption id="alarms-table-caption" className="sr-only">
              Active and historical facility alarms with severity, readings, acknowledgement, and notes
            </caption>
            <thead>
              <tr className="border-b border-[var(--ongc-border)] font-mono text-[var(--ongc-muted)]">
                <th scope="col" className="py-2.5 px-2 w-8">SEL</th>
                <th scope="col" className="py-2.5 px-3">TIME (IST)</th>
                <th scope="col" className="py-2.5 px-3">TAG ID</th>
                <th scope="col" className="py-2.5 px-3">ASSET &amp; EVENT</th>
                <th scope="col" className="py-2.5 px-3">READING / LIMIT</th>
                <th scope="col" className="py-2.5 px-3">SEVERITY</th>
                <th scope="col" className="py-2.5 px-3">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ongc-border)]">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-[var(--ongc-bg)]/60">
                  <td className="py-3 px-2">
                    <input
                      type="checkbox"
                      aria-label={`Select alarm ${a.tag}`}
                      checked={selectedIds.includes(a.id)}
                      onChange={() => toggleSelect(a.id)}
                      className="accent-[var(--ongc-coral)]"
                    />
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums">{a.timestampIst}</td>
                  <th scope="row" className="py-3 px-3 text-left font-mono font-semibold">
                    {a.tag}
                  </th>
                  <td className="py-3 px-3">
                    <div className="font-medium">{a.asset}</div>
                    <div className="text-[var(--ongc-muted)]">{a.parameter}</div>
                    {a.operatorNote && (
                      <div className="mt-1 font-mono text-[var(--ongc-coral)]">Note: {a.operatorNote}</div>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums">
                    <div>{a.readingDisplay}</div>
                    <div className="text-[var(--ongc-dim)]">Limit: {a.limitDisplay}</div>
                  </td>
                  <td className="py-3 px-3">
                    <StatusBadge status={a.severity} />
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {!a.ack ? (
                        <button
                          type="button"
                          onClick={() => acknowledgeAlarm(a.id)}
                          className="px-3 py-1 rounded-full border border-[var(--ongc-coral)] text-[var(--ongc-coral)] font-semibold hover:bg-[var(--ongc-coral-soft)] cursor-pointer"
                        >
                          Acknowledge
                        </button>
                      ) : (
                        <span className="font-mono text-[var(--ongc-muted)]">Ack: {a.ackBy ?? 'Operator'}</span>
                      )}
                      {a.severity !== 'NORMAL' && (
                        <button
                          type="button"
                          onClick={() => clearAlarm(a.id)}
                          className="px-2.5 py-1 rounded-full border border-[var(--ongc-border-strong)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openNoteModal(a.id, a.operatorNote)}
                        aria-label={`Add note for ${a.tag}`}
                        className="p-1.5 rounded-full border border-[var(--ongc-border)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      </RevealBlock>

      {/* Operator Note Modal */}
      <dialog
        ref={noteDialogRef}
        aria-labelledby="alarm-note-title"
        className="m-auto p-6 ongc-panel text-[var(--ongc-ink)] max-w-md w-[92%] backdrop:bg-black/70"
      >
        <form onSubmit={saveNote} className="space-y-4">
          <h3 id="alarm-note-title" className="text-base font-semibold">
            Log Operator Note
          </h3>
          <div className="space-y-1.5 text-xs">
            <label htmlFor="alarm-note-input" className="block font-medium">
              Root Cause / Corrective Action
            </label>
            <textarea
              id="alarm-note-input"
              rows={3}
              required
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              className="w-full p-3 ongc-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => noteDialogRef.current?.close()}
              className="px-4 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
            >
              Save Note
            </button>
          </div>
        </form>
      </dialog>
    </ConsoleLayout>
  );
}
