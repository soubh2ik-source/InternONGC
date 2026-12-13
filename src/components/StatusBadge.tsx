import { AlertOctagon, AlertTriangle, CheckCircle2, PauseCircle, Wrench } from 'lucide-react';

export type UnifiedStatus =
  | 'RUNNING'
  | 'NORMAL'
  | 'Flowing'
  | 'WARNING'
  | 'Warning'
  | 'CRITICAL'
  | 'STANDBY'
  | 'Shut-In'
  | 'Workover';

export function StatusBadge({ status }: { status: UnifiedStatus }) {
  const upper = status.toUpperCase();

  if (upper === 'CRITICAL') {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium border whitespace-nowrap"
        style={{
          color: 'var(--ongc-status-crit)',
          borderColor: 'rgba(248, 113, 113, 0.35)',
          backgroundColor: 'rgba(248, 113, 113, 0.10)',
        }}
      >
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        CRITICAL
      </span>
    );
  }

  if (upper === 'WARNING') {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium border whitespace-nowrap"
        style={{
          color: 'var(--ongc-status-warn)',
          borderColor: 'rgba(251, 191, 36, 0.35)',
          backgroundColor: 'rgba(251, 191, 36, 0.10)',
        }}
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        WARNING
      </span>
    );
  }

  if (upper === 'STANDBY' || upper === 'SHUT-IN') {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium border whitespace-nowrap"
        style={{
          color: 'var(--ongc-muted)',
          borderColor: 'var(--ongc-border-strong)',
          backgroundColor: 'rgba(176, 161, 159, 0.08)',
        }}
      >
        <PauseCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {upper}
      </span>
    );
  }

  if (upper === 'WORKOVER') {
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium border whitespace-nowrap"
        style={{
          color: 'var(--ongc-status-info)',
          borderColor: 'rgba(96, 165, 250, 0.35)',
          backgroundColor: 'rgba(96, 165, 250, 0.10)',
        }}
      >
        <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        WORKOVER
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium border whitespace-nowrap"
      style={{
        color: 'var(--ongc-status-ok)',
        borderColor: 'rgba(52, 211, 153, 0.35)',
        backgroundColor: 'rgba(52, 211, 153, 0.10)',
      }}
    >
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {upper}
    </span>
  );
}
