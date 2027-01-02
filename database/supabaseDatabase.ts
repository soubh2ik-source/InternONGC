import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type {
    AlarmEvent,
    AnalyticsInputRow,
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

function readViteEnv(key: string): string {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return (metaEnv?.[key] ?? '').trim();
}

const SUPABASE_URL = readViteEnv('VITE_SUPABASE_URL');
const SUPABASE_KEY = readViteEnv('VITE_SUPABASE_ANON_KEY');

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
        },
        realtime: {
            params: {
                eventsPerSecond: 10,
            },
        },
    })
    : null;

export const LOGIN_HISTORY_CHANNEL = 'ongc-login-history-realtime';

export type LoginHistoryEventType = 'SIGN_UP' | 'SIGN_IN' | 'LOG_IN' | 'LOG_OUT' | 'PASSWORD_CHANGE';
export type LoginHistoryStatus = 'ACTIVE' | 'LOGGED_OUT';

export interface LoginHistoryRecord {
    id: string;
    auth_user_id: string | null;
    email: string | null;
    employee_id: string;
    operator_name: string;
    role: UserRole;
    shift: ShiftName;
    asset_scope: string;
    credential_mask: string;
    auth_provider: string;
    event_type: LoginHistoryEventType;
    session_status: LoginHistoryStatus;
    created_at: string;
}

export interface InitialDatabaseSnapshot {
    wells: WellRecord[];
    equipment: EquipmentUnit[];
    installations: InstallationTarget[];
    telemetrySeries: TelemetryPoint[];
    alarms: AlarmEvent[];
    handovers: ShiftHandoverNote[];
}

export interface LoginHistoryFetchResult {
    records: LoginHistoryRecord[];
    source: 'login_history' | 'login_credentials' | 'offline';
    migrationNeeded: boolean;
    error?: string;
}

/**
 * Generates a one-way masked + SHA-256 credential fingerprint.
 * Plaintext passwords are never stored in application state or database tables.
 */
export async function createMaskedCredentialFingerprint(rawPassword: string): Promise<string> {
    const clean = rawPassword ?? '';
    const stars = '*'.repeat(Math.min(12, Math.max(8, clean.length)));
    try {
        if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
            const encoded = new TextEncoder().encode(`ongc-scada:${clean}`);
            const digest = await crypto.subtle.digest('SHA-256', encoded);
            const hex = Array.from(new Uint8Array(digest))
                .slice(0, 6)
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
            return `${stars} · sha256:${hex}`;
        }
    } catch {
        // Fallback cleanly when subtle crypto is unavailable in non-secure contexts
    }
    return `${stars} · verified`;
}

function mapWellRow(row: Record<string, unknown>): WellRecord {
    return {
        id: String(row.id),
        name: String(row.name),
        installation: String(row.installation),
        liftType: row.lift_type as WellRecord['liftType'],
        status: row.status as WellRecord['status'],
        priorOilBopd: Number(row.prior_oil_bopd),
        oilBopd: Number(row.oil_bopd),
        priorWaterBwpd: Number(row.prior_water_bwpd),
        waterBwpd: Number(row.water_bwpd),
        priorGasMmscfd: Number(row.prior_gas_mmscfd),
        gasMmscfd: Number(row.gas_mmscfd),
        whpBar: Number(row.whp_bar),
        chpBar: Number(row.chp_bar),
        tempC: Number(row.temp_c),
        chokePct: Number(row.choke_pct),
        priorDownHrs: Number(row.prior_down_hrs),
        downHrs: Number(row.down_hrs),
    };
}

function mapEquipmentRow(row: Record<string, unknown>): EquipmentUnit {
    return {
        id: String(row.id),
        tag: String(row.tag),
        name: String(row.name),
        installation: String(row.installation),
        type: String(row.unit_type),
        status: row.status as EquipmentUnit['status'],
        suctionPBar: Number(row.suction_p_bar),
        dischargePBar: Number(row.discharge_p_bar),
        tempC: Number(row.temp_c),
        baselineTempC: Number(row.baseline_temp_c),
        highTempC: Number(row.high_temp_c),
        tripTempC: Number(row.trip_temp_c),
        highPBar: Number(row.high_p_bar),
        tripPBar: Number(row.trip_p_bar),
        vibrationMmS: Number(row.vibration_mm_s),
        loadPct: Number(row.load_pct),
        rpm: Number(row.rpm),
        valveState: String(row.valve_state),
        runtimeHrs: Number(row.runtime_hrs),
        nextPmHrs: Number(row.next_pm_hrs),
        note: String(row.note ?? ''),
    };
}

function mapInstallationRow(row: Record<string, unknown>): InstallationTarget {
    return {
        id: String(row.id),
        name: String(row.name),
        actualKbopd: Number(row.actual_kbopd),
        targetKbopd: Number(row.target_kbopd),
        maxKbopd: Number(row.max_kbopd),
        gasMmscmd: Number(row.gas_mmscmd),
    };
}

function mapTelemetryRow(row: Record<string, unknown>): TelemetryPoint {
    return {
        time: String(row.time_label),
        pressureBar: Number(row.pressure_bar),
        tempC: Number(row.temp_c),
        oilBopd: Number(row.oil_bopd),
        gasMmscmd: Number(row.gas_mmscmd),
        isAnomaly: Boolean(row.is_anomaly),
    };
}

function mapAlarmRow(row: Record<string, unknown>): AlarmEvent {
    return {
        id: Number(row.id),
        timestampIst: String(row.timestamp_ist),
        tag: String(row.tag),
        asset: String(row.asset),
        parameter: String(row.parameter),
        readingDisplay: String(row.reading_display),
        limitDisplay: String(row.limit_display),
        severity: row.severity as AlarmEvent['severity'],
        ack: Boolean(row.ack),
        ackBy: row.ack_by ? String(row.ack_by) : undefined,
        operatorNote: row.operator_note ? String(row.operator_note) : undefined,
    };
}

function mapHandoverRow(row: Record<string, unknown>): ShiftHandoverNote {
    return {
        id: String(row.id),
        timestampIst: String(row.timestamp_ist),
        shift: row.shift as ShiftName,
        outgoingLead: String(row.outgoing_lead),
        incomingLead: String(row.incoming_lead),
        observations: String(row.observations),
        pendingActions: String(row.pending_actions),
        signedOff: Boolean(row.signed_off),
    };
}

function mapCredentialRowToHistory(row: Record<string, unknown>): LoginHistoryRecord {
    return {
        id: String(row.id),
        auth_user_id: row.auth_user_id ? String(row.auth_user_id) : null,
        email: row.email ? String(row.email) : null,
        employee_id: String(row.employee_id),
        operator_name: String(row.operator_name),
        role: row.role as UserRole,
        shift: row.shift as ShiftName,
        asset_scope: String(row.asset_scope ?? 'Mumbai Offshore & Mehsana'),
        credential_mask: String(row.credential_mask ?? '******** · verified').replace(/•/g, '*'),
        auth_provider: String(row.auth_provider ?? row.credential_method ?? 'EMPLOYEE_ID_SHIFT_SIGNIN'),
        event_type: (row.event_type ?? 'SIGN_IN') as LoginHistoryEventType,
        session_status: (row.session_status ?? 'ACTIVE') as LoginHistoryStatus,
        created_at: String(row.created_at ?? row.last_event_at ?? new Date().toISOString()),
    };
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
    if (!error) return false;
    const code = error.code ?? '';
    const msg = (error.message ?? '').toLowerCase();
    return (
        code === 'PGRST205' ||
        code === '42P01' ||
        code === '42501' ||
        msg.includes('does not exist') ||
        msg.includes('could not find the table') ||
        msg.includes('permission denied')
    );
}

/**
 * Fetches initial ONGC facility datasets for Pages 01–10 when Supabase is configured.
 */
export async function fetchInitialTelemetrySnapshot(): Promise<InitialDatabaseSnapshot | null> {
    if (!supabase) return null;

    const [wellsRes, eqRes, instRes, telRes, alarmRes, handoverRes] = await Promise.all([
        supabase.from('wells').select('*').order('id'),
        supabase.from('equipment_units').select('*').order('id'),
        supabase.from('installations').select('*').order('id'),
        supabase.from('telemetry_readings').select('*').order('recorded_at', { ascending: false }).limit(13),
        supabase.from('alarms').select('*').order('id', { ascending: false }),
        supabase.from('shift_handovers').select('*').order('created_at', { ascending: false }),
    ]);

    if (
        wellsRes.error ||
        eqRes.error ||
        instRes.error ||
        telRes.error ||
        alarmRes.error ||
        handoverRes.error
    ) {
        return null;
    }

    return {
        wells: (wellsRes.data ?? []).map(mapWellRow),
        equipment: (eqRes.data ?? []).map(mapEquipmentRow),
        installations: (instRes.data ?? []).map(mapInstallationRow),
        telemetrySeries: (telRes.data ?? []).slice().reverse().map(mapTelemetryRow),
        alarms: (alarmRes.data ?? []).map(mapAlarmRow),
        handovers: (handoverRes.data ?? []).map(mapHandoverRow),
    };
}

/**
 * Subscribes to live PostgreSQL changes across core operational tables.
 */
export function subscribeToOperationsRealtime(onAnyChange: () => void): () => void {
    if (!supabase) return () => undefined;

    const client = supabase;
    const tables = ['wells', 'equipment_units', 'alarms', 'shift_handovers', 'installations'];
    let channel: RealtimeChannel = client.channel('ongc-ops-realtime');

    for (const tbl of tables) {
        channel = channel.on(
            'postgres_changes',
            { event: '*', schema: 'public', table: tbl },
            () => onAnyChange()
        );
    }

    channel.subscribe();

    return () => {
        void client.removeChannel(channel);
    };
}

/**
 * Executes Supabase Auth (when email + password are used) and persists auth events
 * across public.login_history (when migrated) and public.login_credentials.
 */
export async function recordAuthLifecycleEvent(input: {
    eventType: LoginHistoryEventType;
    email?: string;
    employeeId: string;
    operatorName: string;
    role: UserRole;
    shift: ShiftName;
    assetScope: string;
    password?: string;
}): Promise<{
    record: LoginHistoryRecord;
    authNotice?: string;
    authError?: string;
}> {
    const cleanEmpId = input.employeeId.trim().toUpperCase() || 'ONGC-104892';
    const cleanEmail = input.email?.trim().toLowerCase() || '';
    const cleanName = input.operatorName.trim() || 'Operator';
    const cleanScope = input.assetScope.trim() || 'Mumbai Offshore & Mehsana';
    const now = new Date().toISOString();
    const credentialMask = input.password
        ? await createMaskedCredentialFingerprint(input.password)
        : '******** · shift-session';

    let authUserId: string | null = null;
    let authProvider = cleanEmail.includes('@')
        ? 'SUPABASE_AUTH_PASSWORD'
        : 'EMPLOYEE_ID_SHIFT_SIGNIN';
    let authNotice: string | undefined;
    let authError: string | undefined;

    if (supabase && cleanEmail.includes('@') && input.password && input.eventType !== 'LOG_OUT') {
        if (input.eventType === 'SIGN_UP') {
            const { data, error } = await supabase.auth.signUp({
                email: cleanEmail,
                password: input.password,
                options: {
                    data: {
                        employee_id: cleanEmpId,
                        full_name: cleanName,
                        role: input.role,
                        shift: input.shift,
                        asset_scope: cleanScope,
                    },
                },
            });
            if (error) {
                authError = error.message;
            } else {
                authUserId = data.user?.id ?? null;
                authNotice = data.session
                    ? `Registered & signed in via Supabase Auth (${cleanEmail}).`
                    : `Account registered in Supabase Auth (${cleanEmail}). Verification may be required depending on project Auth settings.`;
            }
        } else {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: cleanEmail,
                password: input.password,
            });
            if (error) {
                // Record operator session transition cleanly while reporting Supabase Auth detail
                authProvider = 'EMPLOYEE_ID_SHIFT_SIGNIN';
                authError = error.message;
            } else {
                authUserId = data.user?.id ?? null;
                authNotice = `Authenticated via Supabase Auth (${cleanEmail}).`;
            }
        }
    } else if (supabase && input.eventType === 'LOG_OUT') {
        await supabase.auth.signOut().catch(() => undefined);
    }

    const localRecord: LoginHistoryRecord = {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        auth_user_id: authUserId,
        email: cleanEmail || null,
        employee_id: cleanEmpId,
        operator_name: cleanName,
        role: input.role,
        shift: input.shift,
        asset_scope: cleanScope,
        credential_mask: credentialMask,
        auth_provider: authProvider,
        event_type: input.eventType,
        session_status: input.eventType === 'LOG_OUT' ? 'LOGGED_OUT' : 'ACTIVE',
        created_at: now,
    };

    if (supabase) {
        if (input.eventType === 'LOG_OUT') {
            await supabase.rpc('rpc_page02_operator_logout', {
                p_employee_id: cleanEmpId,
                p_reason: 'OPERATOR_SIGNOUT',
            });
        } else {
            await supabase.rpc('rpc_page02_operator_signin', {
                p_employee_id: cleanEmpId,
                p_full_name: cleanName,
                p_role: input.role,
                p_shift: input.shift,
                p_asset_scope: cleanScope,
                p_event_type: input.eventType === 'SIGN_UP' ? 'SIGN_IN' : input.eventType,
                p_credential_method:
                    authProvider === 'SUPABASE_AUTH_PASSWORD'
                        ? 'SUPABASE_AUTH_PASSWORD'
                        : 'EMPLOYEE_ID_SHIFT_SIGNIN',
            });
        }

        const histRpc = await supabase.rpc('rpc_page02_record_login_history', {
            p_email: cleanEmail || null,
            p_employee_id: cleanEmpId,
            p_operator_name: cleanName,
            p_role: input.role,
            p_shift: input.shift,
            p_asset_scope: cleanScope,
            p_credential_mask: credentialMask,
            p_auth_provider: authProvider,
            p_event_type: input.eventType,
        });

        if (!histRpc.error && Array.isArray(histRpc.data) && histRpc.data[0]) {
            const inserted = mapCredentialRowToHistory(histRpc.data[0] as Record<string, unknown>);
            broadcastLocalHistory(inserted);
            syncTrackerFileInDev([inserted], false);
            return { record: inserted, authNotice, authError };
        }
    }

    broadcastLocalHistory(localRecord);
    syncTrackerFileInDev([localRecord], false);
    return { record: localRecord, authNotice, authError };
}

/**
 * Looks up an operator's registered profile & sign-up email by Employee ID
 * from public.user_present (falling back to public.operator_profiles).
 */
export async function lookupOperatorByEmployeeIdDb(employeeId: string): Promise<{
    employeeId: string;
    email?: string;
    name: string;
    role: UserRole;
    shift: ShiftName;
    assetScope: string;
} | null> {
    if (!supabase) return null;
    const cleanId = employeeId.trim().toUpperCase();
    if (!cleanId) return null;

    const upRes = await supabase
        .from('user_present')
        .select('employee_id,email,full_name,role,shift,asset_scope')
        .eq('employee_id', cleanId)
        .maybeSingle();

    if (!upRes.error && upRes.data) {
        const row = upRes.data as Record<string, unknown>;
        return {
            employeeId: String(row.employee_id).toUpperCase(),
            email: row.email ? String(row.email).toLowerCase() : undefined,
            name: String(row.full_name ?? 'Operator'),
            role: row.role as UserRole,
            shift: row.shift as ShiftName,
            assetScope: String(row.asset_scope ?? 'Mumbai Offshore & Mehsana'),
        };
    }

    const opRes = await supabase
        .from('operator_profiles')
        .select('employee_id,email,full_name,role,shift,asset_scope')
        .eq('employee_id', cleanId)
        .maybeSingle();

    if (!opRes.error && opRes.data) {
        const row = opRes.data as Record<string, unknown>;
        return {
            employeeId: String(row.employee_id).toUpperCase(),
            email: row.email ? String(row.email).toLowerCase() : undefined,
            name: String(row.full_name ?? 'Operator'),
            role: row.role as UserRole,
            shift: row.shift as ShiftName,
            assetScope: String(row.asset_scope ?? 'Mumbai Offshore & Mehsana'),
        };
    }

    return null;
}

/**
 * Sends a 6-digit password-recovery OTP to the operator's registered email
 * using Supabase Auth + Custom SMTP (Reset Password template uses {{ .Token }}).
 */
export async function sendPasswordChangeOtpDb(email: string): Promise<{
    ok: boolean;
    error?: string;
}> {
    if (!supabase) {
        return { ok: false, error: 'Supabase is not configured. Connect Supabase Auth and Custom SMTP first.' };
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
        return { ok: false, error: 'No valid sign-up email / Gmail is linked to this operator account.' };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    if (error) {
        return { ok: false, error: error.message };
    }
    return { ok: true };
}

/**
 * Verifies the Gmail recovery OTP via Supabase Auth and updates the user's password.
 * When otpAlreadyVerified is true (e.g., retrying a weak/duplicate new password after
 * verifyOtp succeeded), skips re-consuming the one-time code and calls updateUser directly.
 */
export async function verifyPasswordOtpAndUpdateDb(input: {
    email: string;
    otp: string;
    newPassword: string;
    otpAlreadyVerified?: boolean;
    employeeId: string;
    operatorName: string;
    role: UserRole;
    shift: ShiftName;
    assetScope: string;
}): Promise<{
    ok: boolean;
    otpVerified: boolean;
    error?: string;
    notice?: string;
}> {
    if (!supabase) {
        return {
            ok: false,
            otpVerified: Boolean(input.otpAlreadyVerified),
            error: 'Supabase is not configured.',
        };
    }

    const cleanEmail = input.email.trim().toLowerCase();
    const cleanOtp = input.otp.replace(/\D/g, '');
    const cleanEmpId = input.employeeId.trim().toUpperCase();
    const cleanName = input.operatorName.trim() || 'Operator';
    const cleanScope = input.assetScope.trim() || 'Mumbai Offshore & Mehsana';

    let verified = Boolean(input.otpAlreadyVerified);

    if (!verified) {
        if (cleanOtp.length < 6) {
            return {
                ok: false,
                otpVerified: false,
                error: 'Enter the 6-digit (or 8-digit) verification code sent to your email.',
            };
        }

        const verifyRes = await supabase.auth.verifyOtp({
            email: cleanEmail,
            token: cleanOtp,
            type: 'recovery',
        });

        if (verifyRes.error) {
            return {
                ok: false,
                otpVerified: false,
                error: verifyRes.error.message,
            };
        }
        verified = true;
    }

    const updateRes = await supabase.auth.updateUser({
        password: input.newPassword,
    });

    if (updateRes.error) {
        return {
            ok: false,
            otpVerified: verified,
            error: updateRes.error.message,
        };
    }

    const credentialMask = await createMaskedCredentialFingerprint(input.newPassword);
    const localRecord: LoginHistoryRecord = {
        id: `pwd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        auth_user_id: updateRes.data.user?.id ?? null,
        email: cleanEmail,
        employee_id: cleanEmpId,
        operator_name: cleanName,
        role: input.role,
        shift: input.shift,
        asset_scope: cleanScope,
        credential_mask: credentialMask,
        auth_provider: 'SUPABASE_AUTH_OTP_RECOVERY',
        event_type: 'PASSWORD_CHANGE',
        session_status: 'ACTIVE',
        created_at: new Date().toISOString(),
    };

    try {
        const auditRpc = await supabase.rpc('rpc_page02_record_password_change', {
            p_email: cleanEmail,
            p_employee_id: cleanEmpId,
            p_operator_name: cleanName,
            p_role: input.role,
            p_shift: input.shift,
            p_asset_scope: cleanScope,
            p_credential_mask: credentialMask,
        });

        if (!auditRpc.error && Array.isArray(auditRpc.data) && auditRpc.data[0]) {
            const inserted = mapCredentialRowToHistory(auditRpc.data[0] as Record<string, unknown>);
            broadcastLocalHistory(inserted);
            syncTrackerFileInDev([inserted], false);
        } else {
            broadcastLocalHistory(localRecord);
            syncTrackerFileInDev([localRecord], false);
        }
    } catch {
        // Password change in Supabase Auth already succeeded; don't fail if audit migration isn't run yet
        broadcastLocalHistory(localRecord);
        syncTrackerFileInDev([localRecord], false);
    }

    return {
        ok: true,
        otpVerified: true,
        notice: `Password updated for ${cleanEmail}. Use your new password next time you sign in.`,
    };
}

function syncTrackerFileInDev(records: LoginHistoryRecord[], replaceAll = false): void {
    const metaEnv = (import.meta as unknown as { env?: { DEV?: boolean } }).env;
    if (!metaEnv?.DEV || typeof fetch === 'undefined' || records.length === 0) return;
    void fetch('/__ongc/login-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ records, replaceAll }),
    }).catch(() => undefined);
}

function broadcastLocalHistory(record: LoginHistoryRecord): void {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(LOGIN_HISTORY_CHANNEL);
    channel.postMessage(record);
    channel.close();
}

/**
 * Queries real-time Sign-Up / Sign-In / Log-Out history.
 * Uses public.login_history when migrated, or falls back smoothly to public.login_credentials.
 */
export async function fetchLoginHistory(limit = 100): Promise<LoginHistoryFetchResult> {
    if (!supabase) {
        return {
            records: [],
            source: 'offline',
            migrationNeeded: false,
        };
    }

    const histRes = await supabase
        .from('login_history')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

    if (!histRes.error) {
        const mapped = (histRes.data ?? []).map((r) =>
            mapCredentialRowToHistory(r as Record<string, unknown>)
        );
        syncTrackerFileInDev(mapped, true);
        return {
            records: mapped,
            source: 'login_history',
            migrationNeeded: false,
        };
    }

    if (isMissingTableError(histRes.error)) {
        const credRes = await supabase
            .from('login_credentials')
            .select('*')
            .order('last_event_at', { ascending: false })
            .limit(limit);

        if (!credRes.error) {
            return {
                records: (credRes.data ?? []).map((r) =>
                    mapCredentialRowToHistory(r as Record<string, unknown>)
                ),
                source: 'login_credentials',
                migrationNeeded: true,
            };
        }

        return {
            records: [],
            source: 'offline',
            migrationNeeded: true,
            error: credRes.error.message,
        };
    }

    return {
        records: [],
        source: 'offline',
        migrationNeeded: false,
        error: histRes.error.message,
    };
}

/**
 * Subscribes to live auth events from Supabase Realtime + same-browser BroadcastChannel.
 */
export interface IdentityOwnerRecord {
    employeeId: string;
    email?: string;
    name: string;
    credHash?: string;
}

export interface IdentityValidationInput {
    mode: 'SIGN_IN' | 'SIGN_UP';
    employeeId: string;
    email?: string;
    operatorName: string;
    localById?: IdentityOwnerRecord | null;
    localByEmail?: IdentityOwnerRecord | null;
    enteredCredHash?: string;
}

export interface AuthoritativeOperatorProfile {
    employeeId: string;
    email?: string;
    name: string;
    role: UserRole;
    shift: ShiftName;
    assetScope: string;
    employmentStatus?: EmploymentStatus;
}

export interface IdentityValidationResult {
    valid: boolean;
    error?: string;
    matchedEmail?: string;
    deletedFromSupabase?: boolean;
    authoritativeProfile?: AuthoritativeOperatorProfile;
}

/**
 * Enforces strict 1-to-1 uniqueness between Employee ID, Email ID, and Operator Name.
 * When Supabase public.user_present is reachable, it is treated as the authoritative
 * source of truth: any account deleted in Supabase is allowed to register/sign in fresh
 * and signaled via deletedFromSupabase so stale localStorage entries are cleared.
 */
export async function validateOperatorIdentityUniqueness(
    input: IdentityValidationInput
): Promise<IdentityValidationResult> {
    const cleanId = input.employeeId.trim().toUpperCase();
    const cleanEmail = (input.email ?? '').trim().toLowerCase();
    const cleanName = input.operatorName.trim();

    let dbById: AuthoritativeOperatorProfile | null = null;
    let dbByEmail: AuthoritativeOperatorProfile | null = null;
    let dbCheckedAuthoritatively = false;

    if (supabase) {
        const [upIdRes, upEmailRes] = await Promise.all([
            cleanId
                ? supabase
                      .from('user_present')
                      .select('employee_id,email,full_name,role,shift,asset_scope,employment_status')
                      .eq('employee_id', cleanId)
                      .maybeSingle()
                : Promise.resolve({ data: null, error: null }),
            cleanEmail
                ? supabase
                      .from('user_present')
                      .select('employee_id,email,full_name,role,shift,asset_scope,employment_status')
                      .ilike('email', cleanEmail)
                      .limit(1)
                : Promise.resolve({ data: null, error: null }),
        ]);

        if (!upIdRes.error && !upEmailRes.error) {
            dbCheckedAuthoritatively = true;
            if (upIdRes.data) {
                const row = upIdRes.data as Record<string, unknown>;
                dbById = {
                    employeeId: String(row.employee_id).toUpperCase(),
                    email: row.email ? String(row.email).toLowerCase() : undefined,
                    name: String(row.full_name),
                    role: row.role as UserRole,
                    shift: row.shift as ShiftName,
                    assetScope: String(row.asset_scope ?? 'Mumbai Offshore & Mehsana'),
                    employmentStatus: row.employment_status as EmploymentStatus,
                };
            }
            if (Array.isArray(upEmailRes.data) && upEmailRes.data[0]) {
                const row = upEmailRes.data[0] as Record<string, unknown>;
                dbByEmail = {
                    employeeId: String(row.employee_id).toUpperCase(),
                    email: row.email ? String(row.email).toLowerCase() : undefined,
                    name: String(row.full_name),
                    role: row.role as UserRole,
                    shift: row.shift as ShiftName,
                    assetScope: String(row.asset_scope ?? 'Mumbai Offshore & Mehsana'),
                    employmentStatus: row.employment_status as EmploymentStatus,
                };
            }
        } else {
            // Fallback to operator_profiles when user_present is not migrated yet
            const [idRes, emailRes] = await Promise.all([
                cleanId
                    ? supabase
                          .from('operator_profiles')
                          .select('employee_id,email,full_name,role,shift,asset_scope')
                          .eq('employee_id', cleanId)
                          .maybeSingle()
                    : Promise.resolve({ data: null, error: null }),
                cleanEmail
                    ? supabase
                          .from('operator_profiles')
                          .select('employee_id,email,full_name,role,shift,asset_scope')
                          .ilike('email', cleanEmail)
                          .limit(1)
                    : Promise.resolve({ data: null, error: null }),
            ]);

            if (!idRes.error && !emailRes.error) {
                dbCheckedAuthoritatively = true;
            }
            if (!idRes.error && idRes.data) {
                const row = idRes.data as Record<string, unknown>;
                dbById = {
                    employeeId: String(row.employee_id).toUpperCase(),
                    email: row.email ? String(row.email).toLowerCase() : undefined,
                    name: String(row.full_name),
                    role: row.role as UserRole,
                    shift: row.shift as ShiftName,
                    assetScope: String(row.asset_scope ?? 'Mumbai Offshore & Mehsana'),
                };
            }
            if (!emailRes.error && Array.isArray(emailRes.data) && emailRes.data[0]) {
                const row = emailRes.data[0] as Record<string, unknown>;
                dbByEmail = {
                    employeeId: String(row.employee_id).toUpperCase(),
                    email: row.email ? String(row.email).toLowerCase() : undefined,
                    name: String(row.full_name),
                    role: row.role as UserRole,
                    shift: row.shift as ShiftName,
                    assetScope: String(row.asset_scope ?? 'Mumbai Offshore & Mehsana'),
                };
            }
        }
    }

    // When Supabase was queried cleanly and the row is absent, treat stale localStorage as deleted
    const deletedById = Boolean(dbCheckedAuthoritatively && !dbById && input.localById);
    const deletedByEmail = Boolean(dbCheckedAuthoritatively && !dbByEmail && input.localByEmail);
    const deletedFromSupabase = deletedById || deletedByEmail;

    const effectiveLocalById = dbCheckedAuthoritatively && !dbById ? null : input.localById;
    const effectiveLocalByEmail = dbCheckedAuthoritatively && !dbByEmail ? null : input.localByEmail;

    const ownerByIdEmail = dbById?.email ?? effectiveLocalById?.email;
    const ownerByIdName = dbById?.name ?? effectiveLocalById?.name;
    const ownerByIdHash = effectiveLocalById?.credHash;
    const hasOwnerById = Boolean(dbById || effectiveLocalById);

    const conflictingEmailOwnerId =
        dbByEmail && dbByEmail.employeeId !== cleanId
            ? dbByEmail.employeeId
            : effectiveLocalByEmail && effectiveLocalByEmail.employeeId !== cleanId
              ? effectiveLocalByEmail.employeeId
              : null;

    if (conflictingEmailOwnerId) {
        return {
            valid: false,
            error: `Email ID ${cleanEmail} is already linked to another Employee ID (${conflictingEmailOwnerId}). You cannot assign Employee ID ${cleanId} to it.`,
        };
    }

    if (hasOwnerById) {
        if (input.mode === 'SIGN_UP') {
            return {
                valid: false,
                error: `Employee ID ${cleanId} is already registered to an existing operator${ownerByIdName ? ` (${ownerByIdName})` : ''}. Please use a unique Employee ID or Sign In instead.`,
            };
        }
        if (ownerByIdEmail && cleanEmail && ownerByIdEmail.trim().toLowerCase() !== cleanEmail) {
            return {
                valid: false,
                error: `Employee ID ${cleanId} already exists and belongs to another operator email ID. Invalid Employee ID for ${cleanEmail}.`,
            };
        }
        if (ownerByIdName && cleanName && ownerByIdName.trim().toLowerCase() !== cleanName.toLowerCase()) {
            return {
                valid: false,
                error: `Employee ID ${cleanId} already exists under another operator name (${ownerByIdName}). Only the registered operator can use this ID.`,
            };
        }
        if (ownerByIdHash && input.enteredCredHash !== ownerByIdHash) {
            return {
                valid: false,
                error: `Invalid password for Employee ID ${cleanId}.`,
            };
        }
    }

    return {
        valid: true,
        matchedEmail: ownerByIdEmail?.trim().toLowerCase() || undefined,
        deletedFromSupabase,
        authoritativeProfile: dbById ?? undefined,
    };
}

export function subscribeToLoginHistory(
    onRecord: (record: LoginHistoryRecord) => void,
    onSyncTrigger: () => void
): () => void {
    const cleanups: Array<() => void> = [];

    if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(LOGIN_HISTORY_CHANNEL);
        bc.onmessage = (event: MessageEvent<LoginHistoryRecord>) => {
            if (event.data?.employee_id) {
                onRecord(event.data);
            }
        };
        cleanups.push(() => bc.close());
    }

    if (supabase) {
        const client = supabase;
        const channel = client
            .channel('ongc-login-history-postgres')
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'login_history' },
                () => onSyncTrigger()
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'login_credentials' },
                () => onSyncTrigger()
            )
            .subscribe();

        cleanups.push(() => {
            void client.removeChannel(channel);
        });
    }

    return () => {
        for (const fn of cleanups) fn();
    };
}

// ----------------------------------------------------------------------------
// Page-level RPC mutations (fire cleanly when Supabase is connected)
// ----------------------------------------------------------------------------
export async function requestAssetAccessDb(
    employeeId: string,
    requestedScope: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page02_request_access', {
        p_employee_id: employeeId,
        p_requested_scope: requestedScope,
    });
}

export async function adjustWellChokeDb(
    wellId: string,
    chokePct: number,
    operator: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page05_adjust_well_choke', {
        p_well_id: wellId,
        p_choke_pct: chokePct,
        p_operator: operator,
    });
}

export async function logWellTestDb(
    wellId: string,
    oilBopd: number,
    waterBwpd: number,
    gasMmscfd: number,
    loggedBy: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page05_log_well_test', {
        p_well_id: wellId,
        p_oil_bopd: oilBopd,
        p_water_bwpd: waterBwpd,
        p_gas_mmscfd: gasMmscfd,
        p_logged_by: loggedBy,
    });
}

export async function updateEquipmentStatusDb(
    unitId: string,
    status: EquipmentUnit['status'],
    operator: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page06_update_equipment_status', {
        p_unit_id: unitId,
        p_status: status,
        p_operator: operator,
    });
}

export async function createWorkOrderDb(
    equipmentId: string,
    note: string,
    createdBy: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page06_create_work_order', {
        p_equipment_id: equipmentId,
        p_note: note,
        p_created_by: createdBy,
    });
}

export async function acknowledgeAlarmsDb(
    alarmIds: number[],
    ackBy: string
): Promise<void> {
    if (!supabase || alarmIds.length === 0) return;
    await supabase.rpc('rpc_page07_acknowledge_alarms', {
        p_alarm_ids: alarmIds,
        p_ack_by: ackBy,
    });
}

export async function updateAlarmNoteOrClearDb(
    alarmId: number,
    note: string | null,
    clear: boolean,
    operator: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page07_add_alarm_note_or_clear', {
        p_alarm_id: alarmId,
        p_note: note,
        p_clear: clear,
        p_operator: operator,
    });
}

export async function submitHandoverDb(entry: {
    shift: ShiftName;
    outgoingLead: string;
    incomingLead: string;
    observations: string;
    pendingActions: string;
    signedOff: boolean;
}): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page09_submit_handover', {
        p_shift: entry.shift,
        p_outgoing_lead: entry.outgoingLead,
        p_incoming_lead: entry.incomingLead,
        p_observations: entry.observations,
        p_pending_actions: entry.pendingActions,
        p_signed_off: entry.signedOff,
    });
}

export async function saveUnitPreferencesDb(params: {
    employeeId: string;
    theme: ThemeMode;
    units: UnitPreferences;
    pollIntervalMs: number;
    isLive: boolean;
    simulatorMode: 'SIMULATED' | 'LIVE_API';
    hornMuted?: boolean;
}): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page10_save_unit_preferences', {
        p_employee_id: params.employeeId,
        p_theme: params.theme,
        p_pressure_unit: params.units.pressure,
        p_temp_unit: params.units.temp,
        p_flow_unit: params.units.flow,
        p_poll_interval_ms: params.pollIntervalMs,
        p_is_live: params.isLive,
        p_simulator_mode: params.simulatorMode,
        p_horn_muted: params.hornMuted ?? false,
    });
}

export async function updateThresholdsDb(
    unitId: string,
    highTempC: number,
    tripTempC: number,
    highPBar: number,
    tripPBar: number,
    operator: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page10_update_thresholds', {
        p_unit_id: unitId,
        p_high_temp_c: highTempC,
        p_trip_temp_c: tripTempC,
        p_high_p_bar: highPBar,
        p_trip_p_bar: tripPBar,
        p_operator: operator,
    });
}

export async function triggerFaultScenarioDb(
    scenario: 'PRESSURE_SPIKE' | 'COMPRESSOR_OVERHEAT' | 'WELL_SHUT_IN' | 'RESTORE_NOMINAL',
    operator: string
): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page10_fault_simulator', {
        p_scenario: scenario,
        p_operator: operator,
    });
}

export async function saveWhatIfScenarioDb(params: {
    sourceMode: 'sample' | 'live' | 'csv';
    targetOilBopd: number;
    whatIf: WhatIfParams;
    customRows?: AnalyticsInputRow[];
    computedSummary?: Record<string, unknown>;
    savedBy: string;
}): Promise<void> {
    if (!supabase) return;
    await supabase.rpc('rpc_page04_save_whatif_scenario', {
        p_source_mode: params.sourceMode,
        p_target_oil_bopd: params.targetOilBopd,
        p_recover_downtime_pct: params.whatIf.recoverDowntimePct,
        p_reduce_water_cut_pp: params.whatIf.reduceWaterCutPp,
        p_lift_optimization_pct: params.whatIf.liftOptimizationPct,
        p_custom_rows: params.customRows ?? null,
        p_computed_summary: params.computedSummary ?? null,
        p_saved_by: params.savedBy,
    });
}

// ----------------------------------------------------------------------------
// Company Roster & Live Presence (public.user_present)
// ----------------------------------------------------------------------------
export type EmploymentStatus = 'ACTIVE' | 'ON_LEAVE' | 'LEFT';

export const OPERATOR_PHOTOS_BUCKET = 'operator-photos';

export interface UserPresentRecord {
    employee_id: string;
    full_name: string;
    email: string | null;
    role: UserRole;
    shift: ShiftName;
    asset_scope: string;
    employment_status: EmploymentStatus;
    session_status: LoginHistoryStatus;
    is_currently_present: boolean;
    photo_url?: string | null;
    photo_updated_at?: string | null;
    joined_at: string;
    left_at: string | null;
    last_login_at: string | null;
    last_logout_at: string | null;
    notes: string | null;
    updated_at: string;
}

function sanitizeEmployeePhotoPath(employeeId: string): string {
    const clean = employeeId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    return `${clean || 'OPERATOR'}.jpg`;
}

function dataUrlToBlob(dataUrl: string): Blob {
    const [header, base64 = ''] = dataUrl.split(',');
    const mimeMatch = header?.match(/data:([^;]+);base64/i);
    const mime = mimeMatch?.[1] || 'image/jpeg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
}

/**
 * Uploads an operator portrait to Supabase Storage bucket 'operator-photos'
 * and saves the clean public URL into public.user_present.photo_url (which
 * automatically updates the public.user_withphoto view).
 */
export async function uploadOperatorPhotoDb(
    employeeId: string,
    imageDataUrl: string
): Promise<{ photoUrl: string | null; error?: string }> {
    if (!supabase) return { photoUrl: null, error: 'Supabase is not configured.' };
    const cleanId = employeeId.trim().toUpperCase();
    if (!cleanId) return { photoUrl: null, error: 'Employee ID is required.' };
    if (!imageDataUrl.startsWith('data:image/')) {
        // Already a hosted URL — just sync reference onto user_present
        const url = imageDataUrl.trim();
        if (!url) return { photoUrl: null };
        const rpcRes = await supabase.rpc('rpc_update_user_present_photo', {
            p_employee_id: cleanId,
            p_photo_url: url,
        });
        if (rpcRes.error) {
            await supabase
                .from('user_present')
                .update({ photo_url: url, photo_updated_at: new Date().toISOString() })
                .eq('employee_id', cleanId);
        }
        return { photoUrl: url };
    }

    const filePath = sanitizeEmployeePhotoPath(cleanId);
    const blob = dataUrlToBlob(imageDataUrl);
    const uploadRes = await supabase.storage
        .from(OPERATOR_PHOTOS_BUCKET)
        .upload(filePath, blob, {
            contentType: blob.type || 'image/jpeg',
            upsert: true,
            cacheControl: '3600',
        });

    if (uploadRes.error) {
        return { photoUrl: null, error: uploadRes.error.message };
    }

    const { data: pubData } = supabase.storage
        .from(OPERATOR_PHOTOS_BUCKET)
        .getPublicUrl(filePath);
    const versionedUrl = `${pubData.publicUrl}?v=${Date.now()}`;

    const rpcRes = await supabase.rpc('rpc_update_user_present_photo', {
        p_employee_id: cleanId,
        p_photo_url: versionedUrl,
    });

    if (rpcRes.error) {
        const directRes = await supabase
            .from('user_present')
            .update({ photo_url: versionedUrl, photo_updated_at: new Date().toISOString() })
            .eq('employee_id', cleanId);
        if (directRes.error) {
            return { photoUrl: versionedUrl, error: directRes.error.message };
        }
    }

    return { photoUrl: versionedUrl };
}

/**
 * Deletes the operator's portrait from Supabase Storage and clears
 * public.user_present.photo_url (and public.user_withphoto automatically).
 */
export async function removeOperatorPhotoDb(
    employeeId: string
): Promise<{ ok: boolean; error?: string }> {
    if (!supabase) return { ok: false, error: 'Supabase is not configured.' };
    const cleanId = employeeId.trim().toUpperCase();
    if (!cleanId) return { ok: false, error: 'Employee ID is required.' };

    const filePath = sanitizeEmployeePhotoPath(cleanId);
    await supabase.storage.from(OPERATOR_PHOTOS_BUCKET).remove([filePath]);

    const rpcRes = await supabase.rpc('rpc_update_user_present_photo', {
        p_employee_id: cleanId,
        p_photo_url: null,
    });

    if (rpcRes.error) {
        const directRes = await supabase
            .from('user_present')
            .update({ photo_url: null, photo_updated_at: null })
            .eq('employee_id', cleanId);
        if (directRes.error) {
            return { ok: false, error: directRes.error.message };
        }
    }

    return { ok: true };
}

export async function fetchUserPresentRoster(): Promise<{
    records: UserPresentRecord[];
    migrationNeeded: boolean;
    error?: string;
}> {
    if (!supabase) {
        return { records: [], migrationNeeded: false };
    }

    const res = await supabase
        .from('user_present')
        .select('*')
        .order('is_currently_present', { ascending: false })
        .order('last_login_at', { ascending: false });

    if (res.error) {
        return {
            records: [],
            migrationNeeded: isMissingTableError(res.error),
            error: res.error.message,
        };
    }

    return {
        records: (res.data ?? []) as UserPresentRecord[],
        migrationNeeded: false,
    };
}

export async function updateUserPresentStatusDb(input: {
    employeeId: string;
    employmentStatus: EmploymentStatus;
    notes?: string;
    role?: UserRole;
    shift?: ShiftName;
    assetScope?: string;
}): Promise<{ record?: UserPresentRecord; error?: string }> {
    if (!supabase) return { error: 'Supabase is not configured.' };

    const res = await supabase.rpc('rpc_update_user_present_status', {
        p_employee_id: input.employeeId,
        p_employment_status: input.employmentStatus,
        p_notes: input.notes ?? null,
        p_role: input.role ?? null,
        p_shift: input.shift ?? null,
        p_asset_scope: input.assetScope ?? null,
    });

    if (res.error) return { error: res.error.message };
    const row = Array.isArray(res.data) ? res.data[0] : null;
    return { record: row ? (row as UserPresentRecord) : undefined };
}

export function subscribeToUserPresent(onChange: () => void): () => void {
    if (!supabase) return () => undefined;

    const client = supabase;
    const channel = client
        .channel('ongc-user-present-realtime')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'user_present' },
            () => onChange()
        )
        .subscribe();

    return () => {
        void client.removeChannel(channel);
    };
}
