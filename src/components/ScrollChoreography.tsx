import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Droplets,
  FileSpreadsheet,
  GitBranch,
  Lock,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import { Eyebrow } from './OngcBrandMark.tsx';
import { useTelemetry } from '../context/TelemetryContext.tsx';
import { formatFlow, formatPressure, formatTemp } from '../engine/analytics.ts';

type RevealDir = 'up' | 'down' | 'left' | 'right' | 'scale';

interface RevealBlockProps {
  children: React.ReactNode;
  dir?: RevealDir;
  delayMs?: number;
  className?: string;
}

/**
 * Scroll-triggered entrance wrapper using IntersectionObserver with immediate above-fold
 * fallback and reduced-motion compliance.
 */
export function RevealBlock({
  children,
  dir = 'up',
  delayMs = 0,
  className = '',
}: RevealBlockProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRevealed(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.94) {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-dir={dir}
      data-revealed={revealed ? 'true' : 'false'}
      style={{ '--reveal-delay': `${delayMs}ms` } as React.CSSProperties}
      className={`ongc-reveal ${className}`}
    >
      {children}
    </div>
  );
}

interface RevealGridProps {
  children: React.ReactNode;
  className?: string;
  ariaLabel?: string;
  as?: 'div' | 'section';
}

/**
 * Direct-child grid choreographer that sequentially reveals direct grid cells one by one
 * without inserting wrapper elements that would disrupt CSS Grid `divide-x`/`divide-y` borders.
 */
export function RevealGrid({
  children,
  className = '',
  ariaLabel,
  as = 'div',
}: RevealGridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setRevealed(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.94) {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (as === 'section') {
    return (
      <section
        ref={ref as React.RefObject<HTMLElement>}
        aria-label={ariaLabel}
        data-revealed={revealed ? 'true' : 'false'}
        className={`ongc-seq-grid ${className}`}
      >
        {children}
      </section>
    );
  }

  return (
    <div
      ref={ref}
      aria-label={ariaLabel}
      data-revealed={revealed ? 'true' : 'false'}
      className={`ongc-seq-grid ${className}`}
    >
      {children}
    </div>
  );
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Scroll-scrubbed showcase uniting all 8 ONGC pages sequentially in a single hairline strip,
 * modeled on the requestAnimationFrame scroll-interpolation and route-rail dots of scrub-engine.js.
 */
export function PlatformConvergenceStrip() {
  const { totalOilBopd, avgManifoldBar, analytics, wells, equipment, alarms, handovers, units } =
    useTelemetry();

  const sectionRef = useRef<HTMLElement>(null);
  const railFillRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const dotRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const k201 = equipment.find((e) => e.id === 'k201');
  const unackCount = alarms.filter((a) => !a.ack && a.severity !== 'NORMAL').length;

  const modules = [
    {
      step: '01',
      label: 'Access Portal',
      route: '/login',
      metric: 'Role Scoped Auth',
      detail: 'Employee ID, shift assignment & clearance controls',
      icon: Lock,
    },
    {
      step: '02',
      label: 'Operations Dashboard',
      route: '/dashboard',
      metric: formatFlow(totalOilBopd, units.flow),
      detail: `${formatPressure(avgManifoldBar, units.pressure)} manifold header · dual trend`,
      icon: Activity,
    },
    {
      step: '03',
      label: 'Analytics Engine',
      route: '/analytics',
      metric: `+${analytics.oilImprovementPct}% Period Gain`,
      detail: 'Target attainment, water cut %, What-If & CSV upload',
      icon: BarChart3,
    },
    {
      step: '04',
      label: 'Wells & Lift',
      route: '/wells',
      metric: `${wells.length} Monitored Wells`,
      detail: 'WHP/CHP telemetry, choke control & well tests',
      icon: Droplets,
    },
    {
      step: '05',
      label: 'Equipment Health',
      route: '/equipment',
      metric: k201 ? `K-201 ${formatTemp(k201.tempC, units.temp)}` : '6 Units Active',
      detail: 'Live schematic pins & H/HH thermal envelopes',
      icon: Settings,
    },
    {
      step: '06',
      label: 'Safety Alarms',
      route: '/alarms',
      metric: `${unackCount} Unacknowledged`,
      detail: 'Priority event triage, horn mute & audit CSV',
      icon: ShieldAlert,
    },
    {
      step: '07',
      label: 'Process Topology',
      route: '/topology',
      metric: '5 Flow Stages',
      detail: 'Interactive gathering schematic & fault path layer',
      icon: GitBranch,
    },
    {
      step: '08',
      label: 'Reports & Settings',
      route: '/reports',
      metric: `${handovers.length} Shift Logs`,
      detail: 'Daily production DPR sign-offs & trip calibration',
      icon: FileSpreadsheet,
    },
  ];

  useEffect(() => {
    const sectionEl = sectionRef.current;
    if (!sectionEl) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      if (railFillRef.current) railFillRef.current.style.width = '100%';
      tileRefs.current.forEach((el) => {
        if (!el) return;
        el.style.opacity = '1';
        el.style.transform = 'translate3d(0, 0, 0) scale(1)';
      });
      return;
    }

    let targetP = 0;
    let smoothP = 0;
    let rafId = 0;
    let maxUnlockedP = 0;

    const measureScroll = () => {
      const rect = sectionEl.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // Map entry at 92% viewport down to settled rest at 26% viewport
      const startTop = vh * 0.92;
      const endTop = vh * 0.24;
      const raw = clamp01((startTop - rect.top) / Math.max(1, startTop - endTop));
      maxUnlockedP = Math.max(maxUnlockedP, raw);
      targetP = maxUnlockedP;
    };

    const tick = () => {
      smoothP += (targetP - smoothP) * 0.16;
      if (Math.abs(targetP - smoothP) < 0.001) {
        smoothP = targetP;
      }

      if (railFillRef.current) {
        railFillRef.current.style.width = `${(smoothP * 100).toFixed(1)}%`;
      }

      const activeMilestones = Math.round(smoothP * (modules.length - 1));
      dotRefs.current.forEach((dot, idx) => {
        if (!dot) return;
        dot.classList.toggle('active', idx <= activeMilestones && smoothP > 0.02);
      });

      tileRefs.current.forEach((tile, idx) => {
        if (!tile) return;
        const start = idx * 0.068;
        const span = 0.34;
        const local = easeOutCubic(clamp01((smoothP - start) / span));
        const ty = (1 - local) * 26;
        const sc = 0.96 + local * 0.04;
        tile.style.opacity = String((0.12 + local * 0.88).toFixed(3));
        tile.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
      });

      rafId = window.requestAnimationFrame(tick);
    };

    measureScroll();
    rafId = window.requestAnimationFrame(tick);
    window.addEventListener('scroll', measureScroll, { passive: true });
    window.addEventListener('resize', measureScroll, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', measureScroll);
      window.removeEventListener('resize', measureScroll);
    };
  }, [modules.length]);

  return (
    <section
      ref={sectionRef}
      aria-label="Unified ONGC system module sequence"
      className="max-w-[1320px] mx-auto px-4 sm:px-8 py-16 lg:py-20 border-b border-[var(--ongc-border)] overflow-x-clip space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2.5 max-w-2xl">
          <Eyebrow label="SYSTEM ARCHITECTURE · STEP-BY-STEP CONVERGENCE" />
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Every Console Page Aligned In Order
          </h2>
          <p className="text-sm text-[var(--ongc-muted)] leading-relaxed">
            As you scroll down, each operational module enters sequentially next to the previous stage into one continuous production pipeline.
          </p>
        </div>

        {/* Scroll-Scrub Route Rail Indicator (inspired by scrub-engine.js) */}
        <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {modules.map((m, idx) => (
              <span
                key={m.step}
                ref={(el) => {
                  dotRefs.current[idx] = el;
                }}
                className="ongc-rail-dot"
              />
            ))}
          </div>
          <div className="w-40 h-1 rounded-full bg-[var(--ongc-border)] overflow-hidden" aria-hidden="true">
            <div
              ref={railFillRef}
              className="h-full transition-none"
              style={{ width: '0%', backgroundColor: 'var(--ongc-coral)' }}
            />
          </div>
        </div>
      </div>

      {/* Sequential 8-Page Strip converging smoothly into systematic order */}
      <div className="ongc-strip grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--ongc-border)]">
        {modules.map((mod, idx) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.route}
              to={mod.route}
              ref={(el) => {
                tileRefs.current[idx] = el;
              }}
              className="group p-5 sm:p-6 border-b border-[var(--ongc-border)] hover:bg-[var(--ongc-card-elevated)] transition-colors flex flex-col justify-between gap-4 will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ongc-coral)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-[var(--ongc-coral)] font-semibold">
                  {mod.step}
                </span>
                <Icon
                  className="w-4 h-4 text-[var(--ongc-muted)] group-hover:text-[var(--ongc-coral)] transition-colors"
                  aria-hidden="true"
                />
              </div>

              <div className="space-y-1">
                <h3 className="text-sm font-semibold group-hover:text-[var(--ongc-coral)] transition-colors">
                  {mod.label}
                </h3>
                <div className="text-base font-bold font-display tabular-nums">
                  {mod.metric}
                </div>
                <p className="text-xs text-[var(--ongc-muted)] leading-relaxed">
                  {mod.detail}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ongc-dim)] group-hover:text-[var(--ongc-ink)] transition-colors pt-1">
                <span>Open Page</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
