import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Menu,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useTelemetry } from '../context/TelemetryContext.tsx';
import { OngcLogo, WaveContours } from './OngcBrandMark.tsx';
import { RevealBlock } from './ScrollChoreography.tsx';

const PRIMARY_NAV = [
  { to: '/', label: 'Home' },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/analytics', label: 'Analytics' },
  { to: '/wells', label: 'Wells' },
  { to: '/equipment', label: 'Equipment' },
  { to: '/alarms', label: 'Alarms' },
  { to: '/topology', label: 'Topology' },
  { to: '/reports', label: 'Reports' },
];

export function TopNavBar({ transparent = false }: { transparent?: boolean }) {
  const { user, theme, toggleTheme, wells, equipment, alarms } = useTelemetry();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const activeAlerts = alarms.filter((a) => !a.ack && a.severity !== 'NORMAL').length;

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const wHits = wells
      .filter((w) => w.id.toLowerCase().includes(q) || w.name.toLowerCase().includes(q) || w.installation.toLowerCase().includes(q))
      .map((w) => ({ label: `${w.id} — ${w.name}`, sub: `${w.installation} · ${w.oilBopd} BOPD`, to: '/wells' }));
    const eHits = equipment
      .filter((e) => e.tag.toLowerCase().includes(q) || e.name.toLowerCase().includes(q))
      .map((e) => ({ label: `${e.tag} — ${e.name}`, sub: `${e.status} · ${e.tempC} °C`, to: `/equipment?unit=${e.id}` }));
    return [...wHits, ...eHits].slice(0, 6);
  }, [query, wells, equipment]);

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors ${
        transparent
          ? 'bg-[#110B0C]/92 backdrop-blur-md border-b border-[rgba(247,243,242,0.14)] text-[#F7F3F2]'
          : 'bg-[var(--ongc-bg)]/95 backdrop-blur-md border-b border-[var(--ongc-border)]'
      }`}
    >
      <div className="max-w-[1320px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="focus-visible:outline-2 focus-visible:outline-[var(--ongc-coral)] rounded-sm">
          <OngcLogo inverse={transparent} />
        </Link>

        {/* Center Horizontal Nav (exact visual structure from reference) */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-6 text-sm">
          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative py-1 transition-colors whitespace-nowrap ${
                  transparent
                    ? isActive
                      ? 'text-[#FFFFFF] font-semibold'
                      : 'text-[#DFD4D2] hover:text-[#FFFFFF]'
                    : isActive
                      ? 'text-[var(--ongc-ink)] font-medium'
                      : 'text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-1 h-[2px] rounded-full"
                      style={{ backgroundColor: transparent ? '#D45D56' : 'var(--ongc-coral)' }}
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right Utility & Portal Pill */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search wells, tags, and equipment"
            aria-expanded={searchOpen}
            className={`p-2 rounded-full border border-transparent cursor-pointer transition-colors ${
              transparent
                ? 'hover:border-[rgba(247,243,242,0.28)] text-[#DFD4D2] hover:text-[#FFFFFF]'
                : 'hover:border-[var(--ongc-border)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
            }`}
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'obsidian' ? 'light' : 'dark obsidian'} theme`}
            className={`p-2 rounded-full border border-transparent cursor-pointer transition-colors ${
              transparent
                ? 'hover:border-[rgba(247,243,242,0.28)] text-[#DFD4D2] hover:text-[#FFFFFF]'
                : 'hover:border-[var(--ongc-border)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
            }`}
          >
            {theme === 'obsidian' ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
          </button>

          <Link
            to="/settings"
            aria-label="System settings and thresholds"
            className={`hidden sm:inline-flex p-2 rounded-full border border-transparent transition-colors ${
              transparent
                ? 'hover:border-[rgba(247,243,242,0.28)] text-[#DFD4D2] hover:text-[#FFFFFF]'
                : 'hover:border-[var(--ongc-border)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </Link>

          <Link
            to={user ? '/login' : '/login'}
            className="hidden sm:inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium border transition-colors"
            style={
              transparent
                ? {
                    borderColor: 'rgba(247, 243, 242, 0.34)',
                    color: '#F7F3F2',
                    backgroundColor: 'rgba(28, 18, 20, 0.88)',
                  }
                : {
                    borderColor: 'var(--ongc-border-strong)',
                    color: 'var(--ongc-ink)',
                    backgroundColor: 'var(--ongc-card)',
                  }
            }
          >
            <span>{user ? `${user.name} · ${user.role.split(' ')[0]}` : 'Operator Portal'}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>

          {activeAlerts > 0 && (
            <Link
              to="/alarms"
              aria-label={`${activeAlerts} unacknowledged active alarms`}
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono border"
              style={
                transparent
                  ? {
                      borderColor: 'rgba(248, 113, 113, 0.65)',
                      color: '#FCA5A5',
                      backgroundColor: 'rgba(212, 93, 86, 0.24)',
                    }
                  : {
                      borderColor: 'rgba(248, 113, 113, 0.40)',
                      color: 'var(--ongc-status-crit)',
                      backgroundColor: 'rgba(248, 113, 113, 0.10)',
                    }
              }
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              {activeAlerts}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className={`lg:hidden p-2 rounded-full border cursor-pointer ${
              transparent
                ? 'border-[rgba(247,243,242,0.28)] text-[#F7F3F2]'
                : 'border-[var(--ongc-border)] text-[var(--ongc-ink)]'
            }`}
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Quick Global Search Dropdown */}
      {searchOpen && (
        <div className="border-t border-[var(--ongc-border)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] px-4 sm:px-8 py-3">
          <div className="max-w-2xl mx-auto">
            <label htmlFor="global-asset-search" className="sr-only">
              Search wells, equipment tags, or installations
            </label>
            <div className="flex items-center gap-2 px-3 py-2 ongc-field">
              <Search className="w-4 h-4 text-[var(--ongc-muted)]" aria-hidden="true" />
              <input
                id="global-asset-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Well ID (MH-14), Compressor (K-201), or Platform..."
                className="w-full bg-transparent text-sm outline-none text-[var(--ongc-ink)] placeholder:text-[var(--ongc-dim)]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => { setSearchOpen(false); setQuery(''); }}
                className="text-xs text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
              >
                Esc
              </button>
            </div>
            {searchResults.length > 0 && (
              <ul className="mt-2 divide-y divide-[var(--ongc-border)] rounded-lg border border-[var(--ongc-border)] bg-[var(--ongc-bg)]">
                {searchResults.map((hit) => (
                  <li key={hit.label}>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setQuery('');
                        navigate(hit.to);
                      }}
                      className="w-full text-left px-3.5 py-2.5 flex items-center justify-between hover:bg-[var(--ongc-card)] cursor-pointer"
                    >
                      <span className="text-sm font-medium">{hit.label}</span>
                      <span className="text-xs font-mono text-[var(--ongc-muted)]">{hit.sub}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <nav aria-label="Mobile Navigation" className="lg:hidden border-t border-[var(--ongc-border)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] px-4 py-3 space-y-1">
          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `block px-3 py-2 rounded-md text-sm ${
                  isActive
                    ? 'bg-[var(--ongc-coral-soft)] text-[var(--ongc-ink)] font-semibold'
                    : 'text-[var(--ongc-muted)]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <div className="pt-2 border-t border-[var(--ongc-border)] flex items-center justify-between">
            <Link
              to="/settings"
              onClick={() => setMobileMenuOpen(false)}
              className="text-xs font-medium text-[var(--ongc-muted)] px-3 py-1.5"
            >
              Settings &amp; Simulator
            </Link>
            <Link
              to="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="text-xs font-medium px-3 py-1.5 rounded-full border border-[var(--ongc-border-strong)]"
            >
              {user ? user.name : 'Operator Sign In'}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

export function FooterBar() {
  return (
    <footer className="relative z-10 border-t border-[var(--ongc-border)] bg-[var(--ongc-bg)] overflow-x-clip">
      <RevealBlock dir="up" delayMs={0}>
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <OngcLogo />

          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[var(--ongc-muted)]">
            <Link to="/dashboard" className="hover:text-[var(--ongc-ink)]">Dashboard</Link>
            <Link to="/analytics" className="hover:text-[var(--ongc-ink)]">Analytics Engine</Link>
            <Link to="/wells" className="hover:text-[var(--ongc-ink)]">Wells</Link>
            <Link to="/equipment" className="hover:text-[var(--ongc-ink)]">Equipment</Link>
            <Link to="/alarms" className="hover:text-[var(--ongc-ink)]">Alarms</Link>
            <Link to="/reports" className="hover:text-[var(--ongc-ink)]">Shift Reports</Link>
            <Link to="/settings" className="hover:text-[var(--ongc-ink)]">Settings</Link>
          </nav>

          <div className="text-xs italic text-[var(--ongc-muted)]">
            India&apos;s Energy, Our Responsibility
          </div>
        </div>
        <div className="border-t border-[var(--ongc-border)]">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap justify-between gap-2 text-xs text-[var(--ongc-dim)]">
            <span>© 2026 ONGC Production Monitoring System · Upstream &amp; Midstream Telemetry</span>
            <span className="font-mono">SCADA · ANALYTICS · DIGITAL TWIN</span>
          </div>
        </div>
      </RevealBlock>
    </footer>
  );
}

export function ConsoleLayout({
  title,
  eyebrow,
  subtitle,
  actions,
  children,
}: {
  title: string;
  eyebrow: string;
  subtitle: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const {
    selectedInstallation,
    setSelectedInstallation,
    timeWindow,
    setTimeWindow,
    isLive,
    toggleLive,
    lastUpdated,
    manualRefresh,
    alarms,
    simulatorMode,
    user,
  } = useTelemetry();

  const location = useLocation();
  const unackCrit = alarms.filter((a) => !a.ack && a.severity === 'CRITICAL').length;
  const unackWarn = alarms.filter((a) => !a.ack && a.severity === 'WARNING').length;

  return (
    <div className="min-h-screen flex flex-col ongc-wave-bg relative">
      <WaveContours />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[var(--ongc-cream)] focus:text-[var(--ongc-cream-ink)] text-xs font-semibold"
      >
        Skip to main content
      </a>
      <TopNavBar />

      {/* Operational Telemetry Strip */}
      <div className="relative z-20 border-b border-[var(--ongc-border)] bg-[var(--ongc-bg-soft)]/90">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="console-asset-select" className="font-mono text-[var(--ongc-muted)]">
              ASSET:
            </label>
            <select
              id="console-asset-select"
              value={selectedInstallation}
              onChange={(e) => setSelectedInstallation(e.target.value)}
              className="px-3 py-1 text-xs font-medium ongc-field"
            >
              <option value="All Assets">All Assets (Western &amp; Onshore)</option>
              <option value="Platform BH-N4">Platform BH-N4 (Mumbai High)</option>
              <option value="Platform BH-S2">Platform BH-S2 (Mumbai High)</option>
              <option value="GGS Mehsana-02">GGS Mehsana-02 (Onshore)</option>
            </select>

            <div className="inline-flex rounded-md border border-[var(--ongc-border)] bg-[var(--ongc-card)] p-0.5" role="group" aria-label="Telemetry time window">
              {(['15m', '1H', '24H', '7D'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setTimeWindow(w)}
                  aria-pressed={timeWindow === w}
                  className={`px-2 py-0.5 rounded font-mono cursor-pointer ${
                    timeWindow === w
                      ? 'bg-[var(--ongc-coral)] text-white'
                      : 'text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 font-mono">
            <span className="hidden md:inline text-[var(--ongc-muted)]">
              {user ? `${user.shift} · ${user.employeeId}` : 'READ-ONLY GUEST'}
            </span>
            <button
              type="button"
              onClick={toggleLive}
              aria-pressed={isLive}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border cursor-pointer"
              style={{
                borderColor: isLive ? 'rgba(52, 211, 153, 0.45)' : 'var(--ongc-border-strong)',
                color: isLive ? 'var(--ongc-status-ok)' : 'var(--ongc-muted)',
                backgroundColor: isLive ? 'rgba(52, 211, 153, 0.08)' : 'var(--ongc-card)',
              }}
            >
              {isLive ? <Pause className="w-3 h-3" aria-hidden="true" /> : <Play className="w-3 h-3" aria-hidden="true" />}
              {isLive ? `LIVE (${simulatorMode === 'SIMULATED' ? 'SIM' : 'API'}) · ${lastUpdated}` : 'PAUSED'}
            </button>

            <button
              type="button"
              onClick={manualRefresh}
              aria-label="Refresh telemetry now"
              className="p-1.5 rounded-full border border-[var(--ongc-border)] bg-[var(--ongc-card)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            {location.pathname !== '/alarms' && (
              <Link
                to="/alarms"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
                style={{
                  borderColor: unackCrit > 0 ? 'rgba(248, 113, 113, 0.45)' : 'var(--ongc-border)',
                  color: unackCrit > 0 ? 'var(--ongc-status-crit)' : 'var(--ongc-status-warn)',
                  backgroundColor: 'var(--ongc-card)',
                }}
              >
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                {unackCrit} CRIT · {unackWarn} WARN
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-8 space-y-6 outline-none overflow-x-clip">
        <RevealBlock dir="up" delayMs={0}>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[var(--ongc-border)]">
            <div className="space-y-1.5">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono uppercase tracking-[0.18em] text-[var(--ongc-coral)]">{eyebrow}</span>
                <span className="h-px w-12 bg-[var(--ongc-border-strong)]" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
              <p className="text-sm text-[var(--ongc-muted)] max-w-2xl">{subtitle}</p>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>
        </RevealBlock>

        {children}
      </main>

      <FooterBar />
    </div>
  );
}
