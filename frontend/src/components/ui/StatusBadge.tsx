import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  PauseCircle,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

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

interface StatusVisualSpec {
  color: string;
  Icon: LucideIcon;
}

const STATUS_VISUALS: Record<string, StatusVisualSpec> = {
  CRITICAL: { color: 'var(--ongc-status-crit)', Icon: AlertOctagon },
  WARNING: { color: 'var(--ongc-status-warn)', Icon: AlertTriangle },
  STANDBY: { color: 'var(--ongc-muted)', Icon: PauseCircle },
  'SHUT-IN': { color: 'var(--ongc-muted)', Icon: PauseCircle },
  WORKOVER: { color: 'var(--ongc-status-info)', Icon: Wrench },
};

const DEFAULT_STATUS_VISUAL: StatusVisualSpec = {
  color: 'var(--ongc-status-ok)',
  Icon: CheckCircle2,
};

/**
 * Pure Swiss hairline status lockup (icon · 1px vertical separator · label)
 * rendered across equipment cards, alarm ledgers, well tables, and topology drawers.
 */
export function StatusBadge({ status }: { status: UnifiedStatus }) {
  const upper = status.toUpperCase();
  const { color, Icon } = STATUS_VISUALS[upper] ?? DEFAULT_STATUS_VISUAL;

  return (
    <span
      className="inline-flex items-center gap-[7px] py-0.5 whitespace-nowrap"
      style={{ color }}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="ongc-status-sep" aria-hidden="true" />
      <span className="font-sans text-[11px] leading-[14px] font-semibold tracking-[0.08em]">
        {upper}
      </span>
    </span>
  );
}
