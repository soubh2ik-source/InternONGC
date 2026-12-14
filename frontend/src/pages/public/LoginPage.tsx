import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { FooterBar, TopNavBar } from '@/components/layout/AppShell.tsx';
import { Eyebrow } from '@/components/brand/OngcBrandMark.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import type { ShiftName, UserRole } from '@core/types/monitoring.ts';

const ROLES: UserRole[] = ['Operator', 'Production Engineer', 'Plant Manager', 'Admin'];
const SHIFTS: ShiftName[] = [
  'Shift A (06:00–14:00)',
  'Shift B (14:00–22:00)',
  'Shift C (22:00–06:00)',
];

export function LoginPage() {
  const { login, user, logout, theme } = useTelemetry();
  const isObsidian = theme === 'obsidian';
  const navigate = useNavigate();

  const [employeeId, setEmployeeId] = useState(user?.employeeId ?? 'ONGC-104892');
  const [fullName, setFullName] = useState(user?.name ?? 'S. Dutta');
  const [password, setPassword] = useState('••••••••••••');
  const [showPass, setShowPass] = useState(false);
  const [role, setRole] = useState<UserRole>(user?.role ?? 'Production Engineer');
  const [shift, setShift] = useState<ShiftName>(user?.shift ?? 'Shift B (14:00–22:00)');
  const [assetScope, setAssetScope] = useState(user?.assetScope ?? 'Mumbai Offshore & Mehsana');
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const resetDialogRef = useRef<HTMLDialogElement>(null);
  const accessDialogRef = useRef<HTMLDialogElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId.trim() || !password.trim()) {
      setErrorMsg('Please enter both your ONGC Employee ID and password.');
      return;
    }
    setErrorMsg('');
    login({
      employeeId: employeeId.trim().toUpperCase(),
      name: fullName.trim() || 'Operator',
      role,
      shift,
      assetScope,
    });
    navigate('/dashboard');
  };

  const quickFillRole = (presetRole: UserRole, id: string, name: string) => {
    setRole(presetRole);
    setEmployeeId(id);
    setFullName(name);
    setErrorMsg('');
    setNoticeMsg(`Loaded ${presetRole} profile (${id}). Click Sign In to enter console.`);
  };

  const handleSignOut = () => {
    logout();
    setErrorMsg('');
    setNoticeMsg('Signed out of active terminal session. Select a preset or sign in below.');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ongc-bg)]">
      <TopNavBar />

      <section className="login-mumbai-theme relative flex-1 flex items-center overflow-hidden bg-[var(--ongc-bg)] text-[var(--ongc-ink)]">
        {/* Blurred Pictorial Mumbai High Offshore Backdrop */}
        <img
          src="/images/login-ongc-mumbai-high.jpg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[42%_48%] scale-[1.04] transition-[filter] duration-300"
          style={{
            filter: isObsidian
              ? 'blur(2.5px) brightness(0.68) contrast(1.08) saturate(0.95)'
              : 'blur(2.5px) brightness(0.94) contrast(1.05) saturate(1.05)',
          }}
        />

        {/* Directional atmospheric scrims ensuring high-contrast text legibility without hiding platform detail */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isObsidian
              ? 'linear-gradient(105deg var(--in-oklab), rgba(9, 15, 22, 0.86) 0%, rgba(11, 18, 25, 0.62) 40%, rgba(12, 19, 27, 0.34) 62%, rgba(9, 15, 22, 0.68) 100%)'
              : 'linear-gradient(105deg var(--in-oklab), rgba(240, 245, 250, 0.88) 0%, rgba(240, 245, 250, 0.64) 40%, rgba(235, 241, 247, 0.28) 62%, rgba(240, 245, 250, 0.68) 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: isObsidian
              ? 'linear-gradient(180deg var(--in-oklab), rgba(9, 15, 22, 0.45) 0%, transparent 18%, transparent 78%, rgba(9, 15, 22, 0.65) 100%)'
              : 'linear-gradient(180deg var(--in-oklab), rgba(240, 245, 250, 0.42) 0%, transparent 18%, transparent 80%, rgba(240, 245, 250, 0.56) 100%)',
          }}
        />

        <main className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center overflow-x-clip">
          {/* Left Context Column */}
          <RevealBlock dir="left" delayMs={0} className="lg:col-span-6 space-y-6">
            <Eyebrow label="OPERATOR &amp; ENGINEER ACCESS" />
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-[var(--ongc-ink)]">
              Sign in to the{' '}
              <span style={{ color: 'var(--ongc-coral)' }}>ONGC Telemetry</span> Console
            </h1>
            <p className="text-sm text-[var(--ongc-muted)] leading-relaxed max-w-lg">
              Role-scoped authentication ensures control acknowledgements, threshold edits, well choke adjustments, and shift handovers are logged with your Employee ID and shift timestamp. Use presets or enter credentials to sign in, and click <strong className="font-medium text-[var(--ongc-ink)]">Sign Out</strong> anytime to close access.
            </p>

            <div className="pt-3 border-t border-[var(--ongc-border)] space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-wider text-[var(--ongc-dim)]">
                Quick Sign-In Presets
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => quickFillRole('Operator', 'ONGC-208114', 'R. Verma')}
                  className={`px-3.5 py-1.5 rounded-full text-xs border backdrop-blur-md transition-colors cursor-pointer ${
                    role === 'Operator'
                      ? 'border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] text-[var(--ongc-ink)] font-medium'
                      : 'border-[var(--ongc-border)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)]'
                  }`}
                >
                  Operator
                </button>
                <button
                  type="button"
                  onClick={() => quickFillRole('Production Engineer', 'ONGC-104892', 'S. Dutta')}
                  className={`px-3.5 py-1.5 rounded-full text-xs border backdrop-blur-md transition-colors cursor-pointer ${
                    role === 'Production Engineer'
                      ? 'border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] text-[var(--ongc-ink)] font-medium'
                      : 'border-[var(--ongc-border)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)]'
                  }`}
                >
                  Production Engineer
                </button>
                <button
                  type="button"
                  onClick={() => quickFillRole('Admin', 'ONGC-900012', 'S. Nair')}
                  className={`px-3.5 py-1.5 rounded-full text-xs border backdrop-blur-md transition-colors cursor-pointer ${
                    role === 'Admin'
                      ? 'border-[var(--ongc-coral)] bg-[var(--ongc-coral-soft)] text-[var(--ongc-ink)] font-medium'
                      : 'border-[var(--ongc-border)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)]'
                  }`}
                >
                  Admin
                </button>
              </div>
              {noticeMsg && (
                <p role="status" className="text-xs font-mono text-[var(--ongc-status-ok)]">
                  {noticeMsg}
                </p>
              )}
            </div>

            <div className="flex items-start gap-3 text-xs text-[var(--ongc-muted)] max-w-lg">
              <ShieldCheck className="w-4 h-4 text-[var(--ongc-coral)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Security audit notice: Every alarm acknowledgement, setpoint edit, sign-in, and sign-off event is recorded per shift handover protocol.
              </span>
            </div>
          </RevealBlock>

          {/* Right Login Form Card */}
          <RevealBlock dir="right" delayMs={100} className="lg:col-span-6">
            <form
              onSubmit={handleSubmit}
              aria-labelledby="login-heading"
              className="p-6 sm:p-8 ongc-panel space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ongc-border)] pb-4">
                <div>
                  <h2 id="login-heading" className="text-lg font-semibold text-[var(--ongc-ink)]">
                    Facility Session Login
                  </h2>
                  <p className="text-xs text-[var(--ongc-muted)] mt-0.5 inline-flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: user ? 'var(--ongc-status-ok)' : 'var(--ongc-dim)',
                      }}
                    />
                    {user
                      ? `Signed in: ${user.name} (${user.role} · ${user.shift})`
                      : 'Signed out — enter ONGC credentials to open operational console'}
                  </p>
                </div>
                {user && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono border border-[var(--ongc-coral)] text-[var(--ongc-coral)] hover:bg-[var(--ongc-coral-soft)] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    Sign Out
                  </button>
                )}
              </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3 rounded-lg border text-xs font-medium"
                style={{
                  borderColor: 'rgba(248, 113, 113, 0.4)',
                  color: 'var(--ongc-status-crit)',
                  backgroundColor: 'rgba(248, 113, 113, 0.08)',
                }}
              >
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="emp-id" className="block text-xs font-medium">
                  Employee ID / Email <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                </label>
                <input
                  id="emp-id"
                  name="employeeId"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm ongc-field"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="emp-name" className="block text-xs font-medium">
                  Operator Name
                </label>
                <input
                  id="emp-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm ongc-field"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="emp-pass" className="block text-xs font-medium">
                  Password <span aria-hidden="true" className="text-[var(--ongc-coral)]">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => resetDialogRef.current?.showModal()}
                  className="text-xs text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="emp-pass"
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 pr-11 text-sm ongc-field"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-pressed={showPass}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="emp-role" className="block text-xs font-medium">
                  Assigned Role
                </label>
                <select
                  id="emp-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2.5 text-sm ongc-field"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="emp-shift" className="block text-xs font-medium">
                  Operational Shift
                </label>
                <select
                  id="emp-shift"
                  value={shift}
                  onChange={(e) => setShift(e.target.value as ShiftName)}
                  className="w-full px-3 py-2.5 text-sm ongc-field"
                >
                  {SHIFTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="emp-scope" className="block text-xs font-medium">
                Facility / Basin Clearance Scope
              </label>
              <select
                id="emp-scope"
                value={assetScope}
                onChange={(e) => setAssetScope(e.target.value)}
                className="w-full px-3 py-2.5 text-sm ongc-field"
              >
                <option value="Mumbai Offshore & Mehsana">Mumbai Offshore &amp; Mehsana (All Stations)</option>
                <option value="Platform BH-N4">Platform BH-N4 Only</option>
                <option value="GGS Mehsana-02">GGS Mehsana-02 Onshore</option>
              </select>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full text-xs font-semibold cursor-pointer transition-transform hover:scale-[1.02]"
                style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
              >
                Sign In to Console
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => accessDialogRef.current?.showModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                Request Asset Access
              </button>
            </div>
          </form>
        </RevealBlock>
      </main>

      {/* Native Accessible Modals */}
      <dialog
        ref={resetDialogRef}
        aria-labelledby="reset-dialog-title"
        className="m-auto p-6 rounded-2xl border border-[var(--ongc-border-strong)] bg-[var(--ongc-card-elevated)] text-[var(--ongc-ink)] max-w-md w-[92%] backdrop:bg-black/70"
      >
        <h3 id="reset-dialog-title" className="text-base font-semibold">
          Reset ONGC Operator Credentials
        </h3>
        <p className="text-xs text-[var(--ongc-muted)] mt-2 leading-relaxed">
          Contact your Basin IT / SCADA Control Administrator with Employee ID <span className="font-mono">{employeeId}</span> for hardware token or SSO password reset.
        </p>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => resetDialogRef.current?.close()}
            className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            Close
          </button>
        </div>
      </dialog>

      <dialog
        ref={accessDialogRef}
        aria-labelledby="access-dialog-title"
        className="m-auto p-6 rounded-2xl border border-[var(--ongc-border-strong)] bg-[var(--ongc-card-elevated)] text-[var(--ongc-ink)] max-w-md w-[92%] backdrop:bg-black/70"
      >
        <h3 id="access-dialog-title" className="text-base font-semibold">
          Request Basin / Platform Clearance
        </h3>
        <p className="text-xs text-[var(--ongc-muted)] mt-2 leading-relaxed">
          Clearance requests route to Plant Management for SCADA read/acknowledge permissions across offshore platforms and onshore GGS stations.
        </p>
        <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => accessDialogRef.current?.close()}
              className="px-4 py-1.5 rounded-full text-xs border border-[var(--ongc-border-strong)] text-[var(--ongc-ink)] cursor-pointer"
            >
              Cancel
            </button>
          <button
            type="button"
            onClick={() => {
              accessDialogRef.current?.close();
              setNoticeMsg('Clearance request queued for Plant Admin approval.');
            }}
            className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
          >
            Submit Request
          </button>
        </div>
      </dialog>
      </section>

      <FooterBar />
    </div>
  );
}
