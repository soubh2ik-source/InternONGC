import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Database,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { ConsoleLayout } from '@/components/layout/AppShell.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import {
  fetchLoginHistory,
  isSupabaseConfigured,
  subscribeToLoginHistory,
  type LoginHistoryEventType,
  type LoginHistoryRecord,
} from './supabaseDatabase.ts';

function formatIstTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    hour12: false,
  });
}

function getEventBadgeStyle(eventType: LoginHistoryEventType): {
  border: string;
  color: string;
  bg: string;
} {
  if (eventType === 'SIGN_UP') {
    return {
      border: 'rgba(56, 189, 248, 0.45)',
      color: 'var(--ongc-status-info)',
      bg: 'rgba(56, 189, 248, 0.12)',
    };
  }
  if (eventType === 'SIGN_IN' || eventType === 'LOG_IN') {
    return {
      border: 'rgba(52, 211, 153, 0.45)',
      color: 'var(--ongc-status-ok)',
      bg: 'rgba(52, 211, 153, 0.12)',
    };
  }
  if (eventType === 'PASSWORD_CHANGE') {
    return {
      border: 'rgba(251, 191, 36, 0.45)',
      color: 'var(--ongc-status-warn)',
      bg: 'rgba(251, 191, 36, 0.12)',
    };
  }
  return {
    border: 'var(--ongc-border-strong)',
    color: 'var(--ongc-muted)',
    bg: 'var(--ongc-bg-soft)',
  };
}

/**
 * Dedicated Real-Time Login & Sign-Up History Page stored in database/.
 * Streams live SIGN_UP, SIGN_IN, LOG_IN, and LOG_OUT events from Supabase Realtime
 * alongside local BroadcastChannel events. Displays masked + SHA-256 credential
 * verification digests (never storing raw plaintext passwords).
 */
export function LoginHistoryPage() {
  const { authEvents } = useTelemetry();
  const [remoteRecords, setRemoteRecords] = useState<LoginHistoryRecord[]>([]);
  const [source, setSource] = useState<'login_history' | 'login_credentials' | 'offline'>(
    isSupabaseConfigured ? 'login_credentials' : 'offline'
  );
  const [migrationNeeded, setMigrationNeeded] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [eventFilter, setEventFilter] = useState<'ALL' | 'SIGN_UP' | 'SIGN_IN' | 'LOG_OUT' | 'PASSWORD_CHANGE'>('ALL');
  const [search, setSearch] = useState('');

  const refreshHistory = useCallback(async () => {
    setLoading(true);
    const res = await fetchLoginHistory(120);
    setSource(res.source);
    setMigrationNeeded(res.migrationNeeded);
    setSyncError(res.error ?? null);
    if (res.records.length > 0 || res.source !== 'offline') {
      setRemoteRecords(res.records);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refreshHistory();
    const unsub = subscribeToLoginHistory(
      (liveItem) => {
        setRemoteRecords((prev) => {
          const exists = prev.some((p) => p.id === liveItem.id);
          return exists ? prev : [liveItem, ...prev];
        });
      },
      () => {
        void refreshHistory();
      }
    );
    return unsub;
  }, [refreshHistory]);

  const combinedRecords = useMemo(() => {
    const map = new Map<string, LoginHistoryRecord>();
    for (const item of authEvents) {
      map.set(item.id, item);
    }
    for (const item of remoteRecords) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [authEvents, remoteRecords]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedRecords.filter((row) => {
      if (eventFilter === 'SIGN_IN') {
        if (row.event_type !== 'SIGN_IN' && row.event_type !== 'LOG_IN') return false;
      } else if (eventFilter !== 'ALL' && row.event_type !== eventFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (row.email ?? '').toLowerCase().includes(q) ||
        row.employee_id.toLowerCase().includes(q) ||
        row.operator_name.toLowerCase().includes(q) ||
        row.role.toLowerCase().includes(q) ||
        row.shift.toLowerCase().includes(q)
      );
    });
  }, [combinedRecords, eventFilter, search]);

  const counts = useMemo(() => {
    let signUps = 0;
    let signIns = 0;
    let logOuts = 0;
    const activeIds = new Set<string>();
    for (const r of combinedRecords) {
      if (r.event_type === 'SIGN_UP') signUps += 1;
      if (r.event_type === 'SIGN_IN' || r.event_type === 'LOG_IN') signIns += 1;
      if (r.event_type === 'LOG_OUT') logOuts += 1;
      if (r.session_status === 'ACTIVE') activeIds.add(r.employee_id);
    }
    return {
      total: combinedRecords.length,
      signUps,
      signIns,
      logOuts,
      activeCount: activeIds.size,
    };
  }, [combinedRecords]);

  return (
    <ConsoleLayout
      eyebrow="DATABASE // REAL-TIME AUTHENTICATION LEDGER"
      title="Login & Sign-Up History"
      subtitle="Live operator access stream showing real-time SIGN_UP, SIGN_IN, and LOG_OUT events, Email / Employee ID identity, role scope, and verified credential digests."
      actions={
        <>
          <button
            type="button"
            onClick={() => void refreshHistory()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh Live Stream
          </button>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Operator Portal
          </Link>
        </>
      }
    >
      {/* Connection & Security Status Banner */}
      <RevealBlock dir="up" delayMs={0}>
        <div className="ongc-panel p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-[var(--ongc-status-ok)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <div className="font-medium text-[var(--ongc-ink)]">
                Credential Security Guard Active
              </div>
              <p className="text-[var(--ongc-muted)]">
                Passwords entered at Sign Up / Sign In are verified via Supabase Auth and stored here only as masked SHA-256 verification digests — raw plaintext secrets are never persisted.
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)] font-mono shrink-0">
            <Database className="w-3.5 h-3.5 text-[var(--ongc-coral)]" aria-hidden="true" />
            {source === 'login_history' && 'SUPABASE REALTIME · login_history'}
            {source === 'login_credentials' && 'SUPABASE · login_credentials (fallback)'}
            {source === 'offline' && 'LOCAL SESSION STREAM'}
          </div>
        </div>
      </RevealBlock>

      {migrationNeeded && (
        <div
          role="status"
          className="rounded-xl border border-[var(--ongc-status-warn)] bg-[var(--ongc-coral-soft)] px-4 py-3 text-xs leading-relaxed"
        >
          {syncError ? (
            <>
              Supabase is reachable and local real-time history is active. Run{' '}
              <code className="font-mono">database/login_history_migration.sql</code> in Supabase SQL Editor to apply PostgREST table grants and enable{' '}
              <code className="font-mono">public.login_history</code> persistence.
            </>
          ) : (
            <>
              Supabase is connected, and fallback logging via <code className="font-mono">login_credentials</code> is active. Run{' '}
              <code className="font-mono">database/login_history_migration.sql</code> in Supabase SQL Editor to enable the dedicated{' '}
              <code className="font-mono">public.login_history</code> table with full email &amp; <code className="font-mono">SIGN_UP</code> persistence.
            </>
          )}
        </div>
      )}

      {syncError && (
        <div role="alert" className="rounded-xl border border-[var(--ongc-status-crit)] px-4 py-3 text-xs text-[var(--ongc-status-crit)]">
          Supabase sync message: {syncError}
        </div>
      )}

      {/* Summary Metrics Strip */}
      <section
        aria-label="Authentication summary metrics"
        className="ongc-strip grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 sm:divide-x divide-[var(--ongc-border)]"
      >
        <div className="p-4">
          <div className="text-xs text-[var(--ongc-muted)]">Total Recorded Events</div>
          <div className="text-2xl font-bold font-display tabular-nums mt-1">{counts.total}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[var(--ongc-muted)] flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-[var(--ongc-status-info)]" aria-hidden="true" />
            New Sign-Ups
          </div>
          <div className="text-2xl font-bold font-display tabular-nums mt-1" style={{ color: 'var(--ongc-status-info)' }}>
            {counts.signUps}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[var(--ongc-muted)] flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[var(--ongc-status-ok)]" aria-hidden="true" />
            Sign-Ins / Log-Ins
          </div>
          <div className="text-2xl font-bold font-display tabular-nums mt-1" style={{ color: 'var(--ongc-status-ok)' }}>
            {counts.signIns}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[var(--ongc-muted)]">Sign-Outs</div>
          <div className="text-2xl font-bold font-display tabular-nums mt-1 text-[var(--ongc-muted)]">
            {counts.logOuts}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[var(--ongc-muted)]">Active Distinct IDs</div>
          <div className="text-2xl font-bold font-display tabular-nums mt-1">{counts.activeCount}</div>
        </div>
      </section>

      {/* Filter Toolbar & Live History Ledger */}
      <RevealBlock dir="up" delayMs={60}>
        <div className="ongc-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'SIGN_UP', 'SIGN_IN', 'LOG_OUT', 'PASSWORD_CHANGE'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setEventFilter(tab)}
                  aria-pressed={eventFilter === tab}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-mono border cursor-pointer transition-colors ${
                    eventFilter === tab
                      ? 'bg-[var(--ongc-coral)] text-white border-[var(--ongc-coral)]'
                      : 'border-[var(--ongc-border)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="login-history-search" className="sr-only">
                Search login history
              </label>
              <input
                id="login-history-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Email, Employee ID, Name, Role..."
                className="px-3.5 py-2 text-xs w-72 ongc-field"
              />
            </div>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label="Real-time operator sign-up and sign-in ledger"
            className="w-full overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ongc-coral)]"
          >
            <table className="w-full text-left border-collapse text-xs min-w-[860px]">
              <thead>
                <tr className="border-b border-[var(--ongc-border)] font-mono uppercase text-[var(--ongc-muted)]">
                  <th scope="col" className="py-2.5 px-3">Timestamp (IST)</th>
                  <th scope="col" className="py-2.5 px-3">Auth Event</th>
                  <th scope="col" className="py-2.5 px-3">Email ID / Employee ID</th>
                  <th scope="col" className="py-2.5 px-3">Operator &amp; Role</th>
                  <th scope="col" className="py-2.5 px-3">Credential Digest (Masked)</th>
                  <th scope="col" className="py-2.5 px-3">Session Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ongc-border)]">
                {filtered.map((row) => {
                  const badge = getEventBadgeStyle(row.event_type);
                  return (
                    <tr key={row.id} className="hover:bg-[var(--ongc-bg-soft)]">
                      <td className="py-3 px-3 font-mono tabular-nums text-[var(--ongc-muted)]">
                        {formatIstTimestamp(row.created_at)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono border"
                          style={{
                            borderColor: badge.border,
                            color: badge.color,
                            backgroundColor: badge.bg,
                          }}
                        >
                          {row.event_type}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono font-semibold text-[var(--ongc-ink)]">
                          {row.email ?? 'No email provided'}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--ongc-muted)]">
                          ID: {row.employee_id}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[var(--ongc-ink)]">{row.operator_name}</div>
                        <div className="text-[11px] text-[var(--ongc-muted)]">
                          {row.role} · {row.shift}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-mono text-[var(--ongc-ink)]">{row.credential_mask.replace(/•/g, '*')}</div>
                        <div className="text-[11px] font-mono text-[var(--ongc-dim)]">{row.auth_provider}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono border"
                          style={{
                            borderColor:
                              row.session_status === 'ACTIVE'
                                ? 'rgba(52, 211, 153, 0.4)'
                                : 'var(--ongc-border-strong)',
                            color:
                              row.session_status === 'ACTIVE'
                                ? 'var(--ongc-status-ok)'
                                : 'var(--ongc-muted)',
                          }}
                        >
                          {row.session_status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[var(--ongc-muted)]">
                      No login or sign-up events match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </RevealBlock>
    </ConsoleLayout>
  );
}
