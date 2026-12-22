import { useCallback, useEffect, useMemo, useState } from 'react';

export type CredentialEventType = 'SIGN_IN' | 'LOG_IN' | 'LOG_OUT';
export type SessionStatus = 'ACTIVE' | 'LOGGED_OUT';
export type OperatorRole =
  | 'Operator'
  | 'Production Engineer'
  | 'Plant Manager'
  | 'Admin';
export type ShiftWindow =
  | 'Shift A (06:00–14:00)'
  | 'Shift B (14:00–22:00)'
  | 'Shift C (22:00–06:00)';
export type CredentialMethod =
  | 'EMPLOYEE_ID_SHIFT_SIGNIN'
  | 'SUPABASE_AUTH_PASSWORD'
  | 'ROLE_QUICK_SWITCH';

/**
 * Mirrors public.login_credentials and public.v_page02_realtime_login_credentials in Supabase.
 * Plaintext passwords are never stored or displayed; Supabase Auth handles verification hashes.
 */
export interface LoginCredentialRecord {
  id: string;
  auth_user_id: string | null;
  employee_id: string;
  operator_name: string;
  role: OperatorRole;
  shift: ShiftWindow;
  asset_scope: string;
  event_type: CredentialEventType;
  session_status: SessionStatus;
  credential_method: CredentialMethod;
  signed_in_at: string | null;
  logged_out_at: string | null;
  last_event_at: string;
}

export interface SupabaseAuthConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

const BROADCAST_CHANNEL_NAME = 'ongc-login-credentials-realtime';

const INITIAL_CREDENTIAL_ROWS: LoginCredentialRecord[] = [
  {
    id: 'cred-init-104892',
    auth_user_id: null,
    employee_id: 'ONGC-104892',
    operator_name: 'S. Dutta',
    role: 'Production Engineer',
    shift: 'Shift B (14:00–22:00)',
    asset_scope: 'Mumbai Offshore & Mehsana',
    event_type: 'SIGN_IN',
    session_status: 'ACTIVE',
    credential_method: 'EMPLOYEE_ID_SHIFT_SIGNIN',
    signed_in_at: new Date().toISOString(),
    logged_out_at: null,
    last_event_at: new Date().toISOString(),
  },
];

const ROLE_OPTIONS: OperatorRole[] = [
  'Operator',
  'Production Engineer',
  'Plant Manager',
  'Admin',
];

const SHIFT_OPTIONS: ShiftWindow[] = [
  'Shift A (06:00–14:00)',
  'Shift B (14:00–22:00)',
  'Shift C (22:00–06:00)',
];

const PRESET_ACCOUNTS: Array<{
  employee_id: string;
  operator_name: string;
  role: OperatorRole;
  shift: ShiftWindow;
  asset_scope: string;
}> = [
  {
    employee_id: 'ONGC-104892',
    operator_name: 'S. Dutta',
    role: 'Production Engineer',
    shift: 'Shift B (14:00–22:00)',
    asset_scope: 'Mumbai Offshore & Mehsana',
  },
  {
    employee_id: 'ONGC-208114',
    operator_name: 'R. Verma',
    role: 'Operator',
    shift: 'Shift B (14:00–22:00)',
    asset_scope: 'Mumbai Offshore & Mehsana',
  },
  {
    employee_id: 'ONGC-900012',
    operator_name: 'S. Nair',
    role: 'Admin',
    shift: 'Shift A (06:00–14:00)',
    asset_scope: 'Mumbai Offshore & Mehsana',
  },
];

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    hour12: false,
  });
}

function getBadgeClasses(kind: CredentialEventType | SessionStatus): string {
  switch (kind) {
    case 'ACTIVE':
    case 'SIGN_IN':
    case 'LOG_IN':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
    case 'LOG_OUT':
    case 'LOGGED_OUT':
      return 'border-zinc-700 bg-zinc-800/70 text-zinc-300';
  }
}

/**
 * Queries v_page02_realtime_login_credentials over Supabase PostgREST when configured.
 */
export async function fetchRealtimeLoginCredentials(
  config: SupabaseAuthConfig,
  limit = 100
): Promise<LoginCredentialRecord[]> {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return INITIAL_CREDENTIAL_ROWS;
  }

  const endpoint = `${config.supabaseUrl.replace(/\/$/, '')}/rest/v1/v_page02_realtime_login_credentials?select=*&order=last_event_at.desc&limit=${limit}`;
  const response = await fetch(endpoint, {
    headers: {
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${config.supabaseAnonKey}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Supabase credentials query failed (${response.status})`);
  }

  return (await response.json()) as LoginCredentialRecord[];
}

/**
 * Calls rpc_page02_operator_signin or rpc_page02_operator_logout in Supabase PostgREST.
 */
export async function dispatchSupabaseAuthEvent(
  config: SupabaseAuthConfig,
  action: 'SIGN_IN' | 'LOG_IN' | 'LOG_OUT',
  payload: {
    employee_id: string;
    operator_name: string;
    role: OperatorRole;
    shift: ShiftWindow;
    asset_scope: string;
    credential_method?: CredentialMethod;
  }
): Promise<unknown> {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return null;
  }

  const baseUrl = config.supabaseUrl.replace(/\/$/, '');
  const isLogout = action === 'LOG_OUT';
  const rpcName = isLogout ? 'rpc_page02_operator_logout' : 'rpc_page02_operator_signin';
  const body = isLogout
    ? {
        p_employee_id: payload.employee_id,
        p_reason: 'OPERATOR_SIGNOUT',
      }
    : {
        p_employee_id: payload.employee_id,
        p_full_name: payload.operator_name,
        p_role: payload.role,
        p_shift: payload.shift,
        p_asset_scope: payload.asset_scope,
        p_event_type: action,
        p_credential_method: payload.credential_method ?? 'EMPLOYEE_ID_SHIFT_SIGNIN',
      };

  const response = await fetch(`${baseUrl}/rest/v1/rpc/${rpcName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: config.supabaseAnonKey,
      Authorization: `Bearer ${config.supabaseAnonKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`RPC ${rpcName} failed (${response.status})`);
  }

  return response.json();
}

export interface LoginCredentialsPageProps {
  supabaseConfig?: SupabaseAuthConfig;
  initialRecords?: LoginCredentialRecord[];
}

/**
 * Dedicated Database Page for real-time operator SIGN_IN, LOG_IN, and LOG_OUT credential events.
 * Stored inside database/ separately from supabaseDatabase.ts (kept blank until SQL setup is done).
 */
export default function LoginCredentialsPage({
  supabaseConfig,
  initialRecords,
}: LoginCredentialsPageProps) {
  const [records, setRecords] = useState<LoginCredentialRecord[]>(
    initialRecords ?? INITIAL_CREDENTIAL_ROWS
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | SessionStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [employeeId, setEmployeeId] = useState('ONGC-104892');
  const [operatorName, setOperatorName] = useState('S. Dutta');
  const [role, setRole] = useState<OperatorRole>('Production Engineer');
  const [shift, setShift] = useState<ShiftWindow>('Shift B (14:00–22:00)');
  const [assetScope, setAssetScope] = useState('Mumbai Offshore & Mehsana');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string>(new Date().toISOString());

  const hasSupabaseConfig = Boolean(
    supabaseConfig?.supabaseUrl && supabaseConfig?.supabaseAnonKey
  );

  const loadFromSupabase = useCallback(async () => {
    if (!hasSupabaseConfig || !supabaseConfig) return;
    try {
      const liveRows = await fetchRealtimeLoginCredentials(supabaseConfig);
      setRecords(liveRows);
      setSyncError(null);
      setLastSyncAt(new Date().toISOString());
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to sync credentials');
    }
  }, [hasSupabaseConfig, supabaseConfig]);

  useEffect(() => {
    if (hasSupabaseConfig) {
      void loadFromSupabase();
      const timer = window.setInterval(() => {
        void loadFromSupabase();
      }, 5000);
      return () => window.clearInterval(timer);
    }

    if (typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<LoginCredentialRecord>) => {
      if (!event.data?.employee_id) return;
      setRecords((prev) => [event.data, ...prev]);
      setLastSyncAt(new Date().toISOString());
    };
    return () => channel.close();
  }, [hasSupabaseConfig, loadFromSupabase]);

  const recordAuthTransition = async (eventType: CredentialEventType) => {
    const cleanId = employeeId.trim().toUpperCase();
    const cleanName = operatorName.trim() || 'Operator';
    if (!cleanId) return;

    const now = new Date().toISOString();
    const isLogout = eventType === 'LOG_OUT';
    const nextRecord: LoginCredentialRecord = {
      id: `cred-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      auth_user_id: null,
      employee_id: cleanId,
      operator_name: cleanName,
      role,
      shift,
      asset_scope: assetScope.trim() || 'Mumbai Offshore & Mehsana',
      event_type: eventType,
      session_status: isLogout ? 'LOGGED_OUT' : 'ACTIVE',
      credential_method: 'EMPLOYEE_ID_SHIFT_SIGNIN',
      signed_in_at: isLogout ? null : now,
      logged_out_at: isLogout ? now : null,
      last_event_at: now,
    };

    if (hasSupabaseConfig && supabaseConfig) {
      try {
        await dispatchSupabaseAuthEvent(supabaseConfig, eventType, {
          employee_id: cleanId,
          operator_name: cleanName,
          role,
          shift,
          asset_scope: nextRecord.asset_scope,
        });
        await loadFromSupabase();
        return;
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'RPC dispatch failed');
      }
    }

    setRecords((prev) => {
      const updated = prev.map((row) =>
        isLogout && row.employee_id === cleanId && row.session_status === 'ACTIVE'
          ? {
              ...row,
              session_status: 'LOGGED_OUT' as SessionStatus,
              logged_out_at: now,
            }
          : row
      );
      return [nextRecord, ...updated];
    });
    setLastSyncAt(now);

    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channel.postMessage(nextRecord);
      channel.close();
    }
  };

  const applyPreset = (preset: (typeof PRESET_ACCOUNTS)[number]) => {
    setEmployeeId(preset.employee_id);
    setOperatorName(preset.operator_name);
    setRole(preset.role);
    setShift(preset.shift);
    setAssetScope(preset.asset_scope);
  };

  const filteredRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((row) => {
      if (statusFilter !== 'ALL' && row.session_status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.employee_id.toLowerCase().includes(q) ||
        row.operator_name.toLowerCase().includes(q) ||
        row.role.toLowerCase().includes(q) ||
        row.asset_scope.toLowerCase().includes(q)
      );
    });
  }, [records, searchTerm, statusFilter]);

  const metrics = useMemo(() => {
    const activeSet = new Set<string>();
    let signIns = 0;
    let logOuts = 0;
    for (const row of records) {
      if (row.session_status === 'ACTIVE') activeSet.add(row.employee_id);
      if (row.event_type === 'SIGN_IN' || row.event_type === 'LOG_IN') signIns += 1;
      if (row.event_type === 'LOG_OUT') logOuts += 1;
    }
    return {
      activeCount: activeSet.size,
      signIns,
      logOuts,
      latestOperator: records[0]?.operator_name ?? 'S. Dutta',
    };
  }, [records]);

  return (
    <section className="min-h-screen bg-zinc-950 text-zinc-100 p-6 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col gap-3 border-b border-zinc-800 pb-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-400">
              ONGC Database Module · Real-Time Access Telemetry
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-white mt-1">
              Operator Login Credentials &amp; Live Session Ledger
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              Dedicated credential stream tracking real-time SIGN_IN, LOG_IN, and LOG_OUT
              transitions against <code className="text-zinc-200">public.login_credentials</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 ${
                hasSupabaseConfig
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
              {hasSupabaseConfig ? 'SUPABASE LIVE' : 'LOCAL REAL-TIME READY'}
            </span>
            <span className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1 text-zinc-400">
              Last sync: {formatTimestamp(lastSyncAt)}
            </span>
          </div>
        </header>

        {syncError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            Sync warning: {syncError}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Active Operators
            </p>
            <p className="text-2xl font-semibold text-emerald-400 mt-1">
              {metrics.activeCount}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Sign-In / Log-In Events
            </p>
            <p className="text-2xl font-semibold text-white mt-1">{metrics.signIns}</p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Log-Out Events
            </p>
            <p className="text-2xl font-semibold text-zinc-300 mt-1">{metrics.logOuts}</p>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Latest Operator
            </p>
            <p className="text-lg font-medium text-white mt-2 truncate">
              {metrics.latestOperator}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-white">
                Real-Time Credential Event Controls
              </h2>
              <p className="text-xs text-zinc-400">
                Records session transitions via <code>rpc_page02_operator_signin</code> and{' '}
                <code>rpc_page02_operator_logout</code>. Passwords are masked cleanly.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESET_ACCOUNTS.map((preset) => (
                <button
                  key={preset.employee_id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white transition-colors"
                >
                  {preset.operator_name} · {preset.role}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
            <label className="space-y-1 text-xs">
              <span className="text-zinc-400">Employee ID</span>
              <input
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                placeholder="ONGC-104892"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-zinc-400">Operator Name</span>
              <input
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                placeholder="S. Dutta"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-zinc-400">Role</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as OperatorRole)}
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
              >
                {ROLE_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-zinc-400">Shift Window</span>
              <select
                value={shift}
                onChange={(e) => setShift(e.target.value as ShiftWindow)}
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
              >
                {SHIFT_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-zinc-400">Asset Scope</span>
              <input
                value={assetScope}
                onChange={(e) => setAssetScope(e.target.value)}
                className="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-zinc-100"
                placeholder="Mumbai Offshore & Mehsana"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => void recordAuthTransition('SIGN_IN')}
              className="rounded-md bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500 transition-colors"
            >
              Record SIGN_IN
            </button>
            <button
              type="button"
              onClick={() => void recordAuthTransition('LOG_IN')}
              className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition-colors"
            >
              Record LOG_IN
            </button>
            <button
              type="button"
              onClick={() => void recordAuthTransition('LOG_OUT')}
              className="rounded-md border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700 transition-colors"
            >
              Record LOG_OUT
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-zinc-800 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs">
              {(['ALL', 'ACTIVE', 'LOGGED_OUT'] as const).map((filterValue) => (
                <button
                  key={filterValue}
                  type="button"
                  onClick={() => setStatusFilter(filterValue)}
                  className={`rounded-md border px-3 py-1.5 transition-colors ${
                    statusFilter === filterValue
                      ? 'border-zinc-500 bg-zinc-800 text-white'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {filterValue}
                </button>
              ))}
            </div>
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Employee ID, name, role, asset..."
              className="w-full sm:w-72 rounded-md border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-800 bg-zinc-950/70 text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Employee ID</th>
                  <th className="px-4 py-3">Operator Name</th>
                  <th className="px-4 py-3">Role &amp; Shift</th>
                  <th className="px-4 py-3">Credential Method</th>
                  <th className="px-4 py-3">Auth Event</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Sign-In Time</th>
                  <th className="px-4 py-3">Log-Out Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {filteredRecords.map((row) => (
                  <tr key={row.id} className="hover:bg-zinc-900/80">
                    <td className="px-4 py-3 font-mono text-zinc-200">
                      {row.employee_id}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{row.operator_name}</div>
                      <div className="text-[11px] text-zinc-400">{row.asset_scope}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-zinc-200">{row.role}</div>
                      <div className="text-[11px] text-zinc-400">{row.shift}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                      {row.credential_method} (••••••)
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${getBadgeClasses(
                          row.event_type
                        )}`}
                      >
                        {row.event_type}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${getBadgeClasses(
                          row.session_status
                        )}`}
                      >
                        {row.session_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-300">
                      {formatTimestamp(row.signed_in_at)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-zinc-400">
                      {formatTimestamp(row.logged_out_at)}
                    </td>
                  </tr>
                ))}
                {filteredRecords.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-8 text-center text-zinc-500"
                    >
                      No credential events match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
