import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  User,
  X,
} from 'lucide-react';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { OngcLogo, WaveContours } from '@/components/brand/OngcBrandMark.tsx';
import { FooterPumpCanvas } from '@/components/effects/FooterPumpCanvas.tsx';
import { RevealBlock } from '@/components/effects/ScrollChoreography.tsx';

const OPERATOR_PROFILE_STORE_KEY = 'ongc-operator-profiles:v2';
const OPERATOR_PROFILE_UPDATED_EVENT = 'ongc-operator-profile-updated';

interface StoredProfilePhotoEntry {
  employeeId?: string;
  email?: string;
  photoUrl?: string | null;
}

function readStoredOperatorPhoto(employeeId: string, email?: string): string | null {
  try {
    const raw = localStorage.getItem(OPERATOR_PROFILE_STORE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, StoredProfilePhotoEntry>;
    if (!map || typeof map !== 'object') return null;

    const cleanId = employeeId.trim().toUpperCase();
    const cleanEmail = (email ?? '').trim().toLowerCase();
    const byId = cleanId ? map[`id:${cleanId}`] ?? null : null;
    const byEmail = cleanEmail ? map[`email:${cleanEmail}`] ?? null : null;

    if (byId && byEmail && byId.employeeId && byEmail.employeeId && byId.employeeId !== byEmail.employeeId) {
      return null;
    }
    return byEmail?.photoUrl ?? byId?.photoUrl ?? null;
  } catch {
    return null;
  }
}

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
  const [operatorPhotoUrl, setOperatorPhotoUrl] = useState<string | null>(() =>
    user ? readStoredOperatorPhoto(user.employeeId, user.email) : null
  );
  const [photoLoadFailed, setPhotoLoadFailed] = useState(false);
  const navigate = useNavigate();
  const isDarkHeader = transparent && theme === 'obsidian';

  useEffect(() => {
    const syncPhoto = () => {
      setPhotoLoadFailed(false);
      setOperatorPhotoUrl(user ? readStoredOperatorPhoto(user.employeeId, user.email) : null);
    };
    syncPhoto();
    if (!user) return undefined;
    window.addEventListener(OPERATOR_PROFILE_UPDATED_EVENT, syncPhoto);
    window.addEventListener('storage', syncPhoto);
    return () => {
      window.removeEventListener(OPERATOR_PROFILE_UPDATED_EVENT, syncPhoto);
      window.removeEventListener('storage', syncPhoto);
    };
  }, [user]);

  const showOperatorPhoto = Boolean(operatorPhotoUrl && !photoLoadFailed);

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
        isDarkHeader
          ? 'bg-[#110B0C]/92 backdrop-blur-md border-b border-[rgba(247,243,242,0.14)] text-[#F7F3F2]'
          : 'bg-[var(--ongc-bg)]/95 backdrop-blur-md border-b border-[var(--ongc-border)]'
      }`}
    >
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--ongc-coral)] rounded-sm">
          <OngcLogo inverse={isDarkHeader} />
        </Link>

        {/* Center Horizontal Nav (exact visual structure from reference) */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-4 xl:gap-5 2xl:gap-6 text-sm">
          {PRIMARY_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `relative py-1 transition-colors whitespace-nowrap ${
                  isDarkHeader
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
                      style={{ backgroundColor: isDarkHeader ? '#D45D56' : 'var(--ongc-coral)' }}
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
              isDarkHeader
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
              isDarkHeader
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
              isDarkHeader
                ? 'hover:border-[rgba(247,243,242,0.28)] text-[#DFD4D2] hover:text-[#FFFFFF]'
                : 'hover:border-[var(--ongc-border)] text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]'
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </Link>

          {activeAlerts > 0 && (
            <Link
              to="/alarms"
              aria-label={`${activeAlerts} unacknowledged active alarms`}
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono border shrink-0"
              style={
                isDarkHeader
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

          {user ? (
            <Link
              to="/login"
              aria-label={`Operator profile: ${user.name}, ${user.employeeId}`}
              title={`${user.name} · ${user.role} (${user.employeeId})`}
              className={`hidden sm:inline-flex items-center gap-3 h-[44px] pl-3.5 pr-3.5 py-[3px] rounded-[10px] border shrink-0 transition-colors ${
                isDarkHeader
                  ? 'border-[rgba(247,243,242,0.22)] bg-[rgba(22,14,16,0.92)] text-[#FFFFFF] hover:border-[rgba(247,243,242,0.42)]'
                  : 'border-[var(--ongc-border-strong)] bg-[var(--ongc-card)] text-[var(--ongc-ink)] hover:border-[var(--ongc-coral)]'
              }`}
            >
              <span className="hidden xl:flex flex-col items-end justify-center leading-none min-w-0">
                <span className="font-sans text-[13px] font-semibold tracking-[-0.01em] max-w-[144px] truncate whitespace-nowrap">
                  {user.name}
                </span>
                <span
                  className={`font-sans text-[10.5px] font-medium mt-[4px] whitespace-nowrap ${
                    isDarkHeader ? 'text-[#CFC4C2]' : 'text-[var(--ongc-muted)]'
                  }`}
                >
                  {user.role}
                </span>
              </span>

              <span
                aria-hidden="true"
                className={`hidden xl:block h-6 w-px shrink-0 ${
                  isDarkHeader ? 'bg-[rgba(247,243,242,0.18)]' : 'bg-[var(--ongc-border)]'
                }`}
              />

              <span
                className={`w-[36px] h-[36px] rounded-[7px] overflow-hidden border shrink-0 flex items-center justify-center ${
                  isDarkHeader
                    ? 'border-[rgba(247,243,242,0.24)] bg-[rgba(247,243,242,0.06)]'
                    : 'border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)]'
                }`}
              >
                {showOperatorPhoto ? (
                  <img
                    src={operatorPhotoUrl!}
                    alt={`${user.name} operator portrait`}
                    onError={() => setPhotoLoadFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <User
                    className={`w-4 h-4 ${
                      isDarkHeader ? 'text-[#D6CBC8]' : 'text-[var(--ongc-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </span>

              <span className="flex flex-col items-start justify-center leading-none">
                <span
                  className={`font-sans text-[10.5px] font-medium tracking-[0.01em] whitespace-nowrap ${
                    isDarkHeader ? 'text-[#CFC4C2]' : 'text-[var(--ongc-muted)]'
                  }`}
                >
                  Employee ID
                </span>
                <span className="font-sans text-[13px] font-semibold tracking-[0.01em] tabular-nums whitespace-nowrap mt-[4px]">
                  {user.employeeId}
                </span>
              </span>
            </Link>
          ) : (
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium border shrink-0 transition-colors"
              style={
                isDarkHeader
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
              <span>Operator Portal</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className={`lg:hidden p-2 rounded-full border cursor-pointer ${
              isDarkHeader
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
              className={
                user
                  ? 'inline-flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-[9px] border border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)]/70'
                  : 'text-xs font-medium px-3 py-1.5 rounded-full border border-[var(--ongc-border-strong)]'
              }
            >
              {user ? (
                <>
                  <span className="w-7 h-7 rounded-[6px] overflow-hidden border border-[var(--ongc-border-strong)] bg-[var(--ongc-bg-soft)] flex items-center justify-center shrink-0">
                    {showOperatorPhoto ? (
                      <img
                        src={operatorPhotoUrl!}
                        alt={`${user.name} operator portrait`}
                        onError={() => setPhotoLoadFailed(true)}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <User className="w-3.5 h-3.5 text-[var(--ongc-muted)]" aria-hidden="true" />
                    )}
                  </span>
                  <span className="font-sans text-[12px] font-semibold tabular-nums whitespace-nowrap">
                    {user.employeeId}
                  </span>
                </>
              ) : (
                'Operator Sign In'
              )}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}

export function FooterBar() {
  const { theme } = useTelemetry();
  const footerRef = useRef<HTMLElement>(null);
  const isLight = theme === 'light';

  return (
    <footer
      ref={footerRef}
      className={`relative z-10 border-t border-[var(--ongc-border)] overflow-hidden min-h-[315px] lg:min-h-[340px] flex flex-col justify-between transition-colors duration-300 ${
        isLight ? 'bg-[var(--ongc-bg)] text-[var(--ongc-ink)]' : 'bg-[#0B090A] text-[#F7F3F2]'
      }`}
    >
      {/* Right-aligned unobstructed Beam Pump machinery matching active light/dark theme */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-full lg:w-[64%] xl:w-[60%] overflow-hidden"
      >
        <FooterPumpCanvas
          footerRef={footerRef}
          variant={isLight ? 'light' : 'obsidian'}
          src={isLight ? '/images/footer-beam-pump-light.jpg' : '/images/footer-beam-pump.jpg'}
        />
        <div
          className="absolute inset-0"
          style={{
            background: isLight
              ? 'linear-gradient(90deg, #F7F4F3 0%, #F7F4F3 16%, rgba(247,244,243,0.92) 32%, rgba(247,244,243,0.34) 50%, rgba(247,244,243,0) 66%), linear-gradient(180deg, rgba(247,244,243,0.58) 0%, transparent 14%, transparent 86%, rgba(247,244,243,0.48) 100%)'
              : 'linear-gradient(90deg, #0B090A 0%, #0B090A 16%, rgba(11,9,10,0.88) 32%, rgba(11,9,10,0.28) 50%, rgba(11,9,10,0) 66%), linear-gradient(180deg, rgba(17,11,12,0.52) 0%, transparent 14%, transparent 86%, rgba(11,9,10,0.60) 100%)',
          }}
        />
      </div>

      {/* Soft mobile/tablet guard matching active theme so stacked text stays legible */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 lg:hidden"
        style={{
          background: isLight
            ? 'linear-gradient(180deg, rgba(247,244,243,0.90) 0%, rgba(247,244,243,0.78) 55%, rgba(247,244,243,0.92) 100%)'
            : 'linear-gradient(180deg, rgba(11,9,10,0.86) 0%, rgba(11,9,10,0.72) 55%, rgba(11,9,10,0.88) 100%)',
        }}
      />

      <RevealBlock dir="up" delayMs={0} className="relative z-10 flex-1 flex flex-col justify-between">
        <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-8 pt-10 pb-8 lg:pt-12 lg:pb-9 flex-1 flex flex-col justify-between">
          {/* Structured 3-column architectural zone strictly bounded left of the Beam Pump machinery */}
          <div className="w-full lg:max-w-[630px] xl:max-w-[770px] grid grid-cols-1 sm:grid-cols-12 gap-8 lg:gap-9 items-start">
            <div className="sm:col-span-5 space-y-3">
              <OngcLogo inverse={!isLight} />
              <div
                className={`font-display text-[15px] font-semibold tracking-tight leading-snug pt-0.5 ${
                  isLight ? 'text-[var(--ongc-ink)]' : 'text-[#F7F3F2]'
                }`}
              >
                Oil and Natural Gas Corporation Ltd.
              </div>
              <p className={`text-[13px] leading-relaxed ${isLight ? 'text-[var(--ongc-muted)]' : 'text-[#D8CCC9]'}`}>
                Upstream &amp; midstream production monitoring, thermal envelopes, and SCADA telemetry.
              </p>
              <div className={`text-sm italic font-medium pt-1 ${isLight ? 'text-[var(--ongc-ink)]' : 'text-[#F3DFD8]'}`}>
                India&apos;s Energy, Our Responsibility
              </div>
            </div>

            <div className="sm:col-span-4 space-y-3">
              <div
                className={`font-mono text-xs uppercase tracking-[0.16em] font-semibold ${
                  isLight ? 'text-[var(--ongc-coral)]' : 'text-[#E8847E]'
                }`}
              >
                Operations
              </div>
              <nav
                aria-label="Footer Operations"
                className={`flex flex-col gap-2.5 text-sm font-medium ${
                  isLight ? 'text-[var(--ongc-ink)]' : 'text-[#ECE3E1]'
                }`}
              >
                <Link
                  to="/dashboard"
                  className={`transition-colors w-fit ${isLight ? 'hover:text-[var(--ongc-coral)]' : 'hover:text-[#FFFFFF]'}`}
                >
                  Dashboard
                </Link>
                <Link
                  to="/analytics"
                  className={`transition-colors w-fit ${isLight ? 'hover:text-[var(--ongc-coral)]' : 'hover:text-[#FFFFFF]'}`}
                >
                  Analytics Engine
                </Link>
                <Link
                  to="/wells"
                  className={`transition-colors w-fit ${isLight ? 'hover:text-[var(--ongc-coral)]' : 'hover:text-[#FFFFFF]'}`}
                >
                  Wells
                </Link>
                <Link
                  to="/equipment"
                  className={`transition-colors w-fit ${isLight ? 'hover:text-[var(--ongc-coral)]' : 'hover:text-[#FFFFFF]'}`}
                >
                  Equipment
                </Link>
              </nav>
            </div>

            <div className="sm:col-span-3 space-y-3">
              <div
                className={`font-mono text-xs uppercase tracking-[0.16em] font-semibold ${
                  isLight ? 'text-[var(--ongc-coral)]' : 'text-[#E8847E]'
                }`}
              >
                System
              </div>
              <nav
                aria-label="Footer System"
                className={`flex flex-col gap-2.5 text-sm font-medium ${
                  isLight ? 'text-[var(--ongc-ink)]' : 'text-[#ECE3E1]'
                }`}
              >
                <Link
                  to="/alarms"
                  className={`transition-colors w-fit ${isLight ? 'hover:text-[var(--ongc-coral)]' : 'hover:text-[#FFFFFF]'}`}
                >
                  Alarms
                </Link>
                <Link
                  to="/reports"
                  className={`transition-colors w-fit ${isLight ? 'hover:text-[var(--ongc-coral)]' : 'hover:text-[#FFFFFF]'}`}
                >
                  Shift Reports
                </Link>
                <Link
                  to="/settings"
                  className={`transition-colors w-fit ${isLight ? 'hover:text-[var(--ongc-coral)]' : 'hover:text-[#FFFFFF]'}`}
                >
                  Settings
                </Link>
              </nav>
            </div>
          </div>

          <div
            className={`w-full lg:max-w-[630px] xl:max-w-[770px] pt-5 mt-8 border-t flex flex-wrap items-center justify-between gap-3 text-[13px] ${
              isLight
                ? 'border-[var(--ongc-border)] text-[var(--ongc-dim)]'
                : 'border-[rgba(214,150,142,0.22)] text-[#CFC3C1]'
            }`}
          >
            <span>© 2026 ONGC Production Monitoring System</span>
            <span
              className={`font-mono text-xs tracking-[0.12em] font-medium ${
                isLight ? 'text-[var(--ongc-coral)]' : 'text-[#E8847E]'
              }`}
            >
              SCADA · ANALYTICS · DIGITAL TWIN
            </span>
          </div>
        </div>
      </RevealBlock>
    </footer>
  );
}

export function ConsoleLayout({
  title,
  titleNode,
  eyebrow,
  subtitle,
  actions,
  headerBackdrop,
  children,
}: {
  title: string;
  titleNode?: React.ReactNode;
  eyebrow: string;
  subtitle: string;
  actions?: React.ReactNode;
  headerBackdrop?: React.ReactNode;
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
          <div className="relative flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[var(--ongc-border)]">
            {headerBackdrop}
            <div className="relative z-10 space-y-1.5">
              <span className="block text-xs font-mono uppercase tracking-[0.18em] text-[var(--ongc-coral)]">{eyebrow}</span>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{titleNode ?? title}</h1>
              <p className="text-sm text-[var(--ongc-muted)] max-w-2xl">{subtitle}</p>
            </div>
            {actions && <div className="relative z-10 flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>
        </RevealBlock>

        {children}
      </main>

      <FooterBar />
    </div>
  );
}
