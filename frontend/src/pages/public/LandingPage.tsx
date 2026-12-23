import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Cpu,
  Droplets,
  Gauge,
  Leaf,
  Settings2,
  ShieldAlert,
} from 'lucide-react';
import { Eyebrow, WaveContours } from '@/components/brand/OngcBrandMark.tsx';
import GradientText from '@/components/effects/GradientText.tsx';
import { HeroKineticText } from '@/components/effects/HeroKineticText.tsx';
import {
  HERO_IMAGE_SRCS,
  HeroWaterSurface,
  isHeroImageReady,
  preloadHeroImage,
  preloadHeroImages,
} from '@/components/effects/HeroWaterSurface.tsx';
import { PlatformConvergenceStrip, RevealBlock } from '@/components/effects/ScrollChoreography.tsx';
import { FooterBar, TopNavBar } from '@/components/layout/AppShell.tsx';
import { LATEST_FIELD_UPDATES } from '@core/data/ongcSeed.ts';
import { useTelemetry } from '@/context/TelemetryContext.tsx';
import { formatFlow } from '@core/engine/analytics.ts';

export function LandingPage() {
  const { totalOilBopd, analytics, units, theme } = useTelemetry();
  const isObsidian = theme === 'obsidian';
  const activeHeroSrc = isObsidian ? HERO_IMAGE_SRCS[0] : HERO_IMAGE_SRCS[1];
  const [heroMediaReady, setHeroMediaReady] = useState<boolean>(() => isHeroImageReady(activeHeroSrc));
  const [waterFxReady, setWaterFxReady] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [heroReplayTick, setHeroReplayTick] = useState(0);
  const heroScrollRef = useRef<HTMLDivElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    if (isHeroImageReady(activeHeroSrc)) {
      setHeroMediaReady(true);
    } else {
      const safetyTimer = window.setTimeout(() => {
        if (active) setHeroMediaReady(true);
      }, 1000);
      void preloadHeroImage(activeHeroSrc, true).then(() => {
        window.clearTimeout(safetyTimer);
        if (active) setHeroMediaReady(true);
      });
      void preloadHeroImages();
      return () => {
        active = false;
        window.clearTimeout(safetyTimer);
      };
    }
    void preloadHeroImages();
    return () => {
      active = false;
    };
  }, [activeHeroSrc]);

  useEffect(() => {
    if (!heroMediaReady || waterFxReady) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => setWaterFxReady(true), 1250);
    return () => window.clearTimeout(timer);
  }, [heroMediaReady, waterFxReady]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let rafId = 0;
    let smoothY = 0;

    const updateParallax = () => {
      const targetY = Math.min(window.scrollY, 640);
      smoothY += (targetY - smoothY) * 0.16;

      if (heroScrollRef.current) {
        const y = smoothY * 0.16;
        const sc = 1 + smoothY / 4200;
        heroScrollRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
      }
      if (heroCopyRef.current) {
        const lift = -smoothY * 0.08;
        const fade = Math.max(0.25, 1 - smoothY / 720);
        heroCopyRef.current.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0)`;
        heroCopyRef.current.style.opacity = String(fade.toFixed(3));
      }
      if (Math.abs(targetY - smoothY) > 0.25) {
        rafId = window.requestAnimationFrame(updateParallax);
      } else {
        rafId = 0;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateParallax);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const visibleUpdates = [
    LATEST_FIELD_UPDATES[carouselIdx % LATEST_FIELD_UPDATES.length],
    LATEST_FIELD_UPDATES[(carouselIdx + 1) % LATEST_FIELD_UPDATES.length],
    LATEST_FIELD_UPDATES[(carouselIdx + 2) % LATEST_FIELD_UPDATES.length],
  ];

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: nx * 8, y: ny * -6 });
  };

  const handleHeroClick = (e: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const target = e.target;
    if (target instanceof Element && target.closest('a, button, input, select, textarea, [role="button"]')) {
      return;
    }
    setHeroReplayTick((prev) => prev + 1);
  };

  const heroAnimSuffix = heroReplayTick % 2 === 0 ? 'A' : 'B';

  return (
    <div className="min-h-screen flex flex-col ongc-wave-bg relative">
      <WaveContours />
      <a
        href="#hero-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[var(--ongc-cream)] focus:text-[var(--ongc-cream-ink)] text-xs font-semibold"
      >
        Skip to main content
      </a>

      <TopNavBar transparent />

      <main id="hero-main" tabIndex={-1} className="relative z-10 flex-1 outline-none">
        {/* SECTION 1: HERO (Matched 1:1 Night Sunset & Morning Daylight variants with smooth crossfade) */}
        <section
          onClick={handleHeroClick}
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={() => setTilt({ x: 0, y: 0 })}
          className={`relative overflow-hidden border-b border-[var(--ongc-border)] min-h-[600px] lg:min-h-[670px] flex flex-col justify-between transition-colors duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isObsidian ? 'bg-[#0B0607]' : 'bg-[#F7F4F3]'
          }`}
        >
          {/* Full-bleed Offshore Platform Backdrop with smooth Night <-> Day crossfade, parallax & water flow */}
          <div ref={heroScrollRef} aria-hidden="true" className="absolute inset-0 pointer-events-none will-change-transform">
            <div
              className="absolute inset-0 transition-transform duration-300 ease-out"
              style={{
                transform: `translate3d(${tilt.x * 1.1}px, ${tilt.y * 0.8}px, 0) scale(1.03)`,
              }}
            >
              <div
                className="absolute inset-0 ongc-hero-backdrop"
                onAnimationEnd={(e) => {
                  if (e.target === e.currentTarget) setWaterFxReady(true);
                }}
                style={{
                  animationName: `ongcHeroBackdrop${heroAnimSuffix}`,
                  animationDuration: '1200ms',
                  animationPlayState: heroMediaReady ? 'running' : 'paused',
                }}
              >
                {/* Night / Sunset Offshore Layer */}
                <div
                  className={`absolute inset-0 transition-opacity duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isObsidian ? 'opacity-100' : 'opacity-0'
                  }`}
                >
                  <div
                    className="absolute inset-0"
                    style={{ filter: 'brightness(1.03) contrast(0.97) saturate(1.05)' }}
                  >
                    <img
                      src="/images/hero-platform.jpg"
                      alt=""
                      width={1344}
                      height={756}
                      loading="eager"
                      decoding="sync"
                      fetchPriority={isObsidian ? 'high' : 'low'}
                      onLoad={() => {
                        if (isObsidian) setHeroMediaReady(true);
                      }}
                      className="w-full h-full object-cover object-right"
                    />
                    <HeroWaterSurface
                      src="/images/hero-platform.jpg"
                      tone="obsidian"
                      active={isObsidian && waterFxReady}
                    />
                  </div>
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(90deg, #0B0607 0%, #0C0708 26%, rgba(12,7,8,0.82) 40%, rgba(12,7,8,0.26) 54%, rgba(12,7,8,0) 68%), linear-gradient(180deg, rgba(11,6,7,0.40) 0%, transparent 18%)',
                    }}
                  />
                </div>

                {/* Morning / Daylight Offshore Layer (Exact object geometry under morning sky & cerulean water) */}
                <div
                  className={`absolute inset-0 transition-opacity duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isObsidian ? 'opacity-0' : 'opacity-100'
                  }`}
                >
                  <img
                    src="/images/hero-platform-day.jpg"
                    alt=""
                    width={1344}
                    height={756}
                    loading="eager"
                    decoding="sync"
                    fetchPriority={!isObsidian ? 'high' : 'low'}
                    onLoad={() => {
                      if (!isObsidian) setHeroMediaReady(true);
                    }}
                    className="w-full h-full object-cover object-right"
                  />
                  <HeroWaterSurface
                    src="/images/hero-platform-day.jpg"
                    waterlineRatio={0.730}
                    tone="light"
                    active={!isObsidian && waterFxReady}
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(90deg, #F7F4F3 0%, #F7F4F3 24%, rgba(247,244,243,0.72) 37%, rgba(247,244,243,0.12) 48%, rgba(247,244,243,0) 56%), linear-gradient(180deg, rgba(247,244,243,0.18) 0%, transparent 12%)',
                    }}
                  />
                </div>
              </div>
              <div
                className="absolute inset-0 ongc-hero-veil pointer-events-none"
                style={{
                  background: isObsidian
                    ? 'linear-gradient(90deg, #0B0607 0%, rgba(11,6,7,0.88) 44%, rgba(28,13,14,0.48) 76%, rgba(11,6,7,0.25) 100%)'
                    : 'linear-gradient(90deg, #F7F4F3 0%, rgba(247,244,243,0.88) 44%, rgba(247,244,243,0.48) 76%, rgba(247,244,243,0.25) 100%)',
                  animationName: `ongcHeroVeil${heroAnimSuffix}`,
                  animationDuration: '1150ms',
                  animationDelay: '60ms',
                  animationPlayState: heroMediaReady ? 'running' : 'paused',
                }}
              />
            </div>
          </div>

          <div
            ref={heroCopyRef}
            className="relative z-10 max-w-[1320px] w-full mx-auto px-4 sm:px-8 pt-14 sm:pt-16 pb-10 flex-1 flex flex-col justify-between will-change-transform"
          >
            <div className="max-w-[740px] space-y-5 pt-2 lg:pt-6">
              <Eyebrow
                label="REAL-TIME UPSTREAM TELEMETRY"
                inverse={isObsidian}
                kinetic
                replayTick={heroReplayTick}
              />

              <h1
                className={`text-[40px] sm:text-[52px] lg:text-[58px] font-bold tracking-[-0.025em] leading-[1.06] transition-colors duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isObsidian ? 'text-[#FFFFFF]' : 'text-[#171011]'
                }`}
              >
                <HeroKineticText
                  text="ONGC"
                  mode="char"
                  replayTick={heroReplayTick}
                  startDelayMs={110}
                  stepDelayMs={24}
                  durationMs={540}
                />
                <br />
                <HeroKineticText
                  text="Powering India's"
                  mode="char"
                  replayTick={heroReplayTick}
                  startDelayMs={230}
                  stepDelayMs={22}
                  durationMs={540}
                />
                <br />
                <span className="sm:whitespace-nowrap">
                  <GradientText
                    colors={isObsidian ? ['#ef4444', '#ffffff', '#ef4444'] : ['#0ab2e4', '#000000', '#18a9de']}
                    animationSpeed={isObsidian ? 8 : 9.5}
                    variant="flow"
                    glow={isObsidian ? 0.4 : 0}
                    style={{ color: isObsidian ? '#D45D56' : '#0AB2E4' }}
                  >
                    <HeroKineticText
                      text="Production"
                      mode="char"
                      replayTick={heroReplayTick}
                      startDelayMs={490}
                      stepDelayMs={20}
                      durationMs={540}
                    />
                  </GradientText>{' '}
                  <HeroKineticText
                    text="Intelligence"
                    mode="char"
                    replayTick={heroReplayTick}
                    startDelayMs={710}
                    stepDelayMs={20}
                    durationMs={540}
                  />
                </span>
              </h1>

              <p
                className={`text-sm sm:text-[15px] max-w-[430px] leading-[1.6] pt-1 transition-colors duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isObsidian ? 'text-[#DED4D2]' : 'text-[#524241]'
                }`}
              >
                <HeroKineticText
                  text="Monitoring. Analyzing. Optimizing."
                  mode="word"
                  replayTick={heroReplayTick}
                  startDelayMs={830}
                  stepDelayMs={55}
                  durationMs={520}
                />
                <br />
                <HeroKineticText
                  text="For real-time pressure, thermal & production intelligence."
                  mode="word"
                  replayTick={heroReplayTick}
                  startDelayMs={1000}
                  stepDelayMs={38}
                  durationMs={500}
                />
              </p>

              <div
                className="pt-2 ongc-hero-cta"
                style={{
                  animationName: `ongcHeroCta${heroAnimSuffix}`,
                  animationDuration: '540ms',
                  animationDelay: '1100ms',
                }}
              >
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-full text-xs font-semibold transition-all duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.02]"
                  style={{
                    backgroundColor: isObsidian ? '#F3DFD8' : '#171011',
                    color: isObsidian ? '#140D0E' : '#F7F3F2',
                  }}
                >
                  <span>Explore More</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: MONITORING OVERVIEW (3-Col Split matching "ABOUT ONGC") */}
        <section id="monitoring-overview" className="max-w-[1320px] mx-auto px-4 sm:px-8 py-16 lg:py-20 border-b border-[var(--ongc-border)] overflow-x-clip">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <RevealBlock dir="left" delayMs={0} className="lg:col-span-4">
              <div className="rounded-2xl overflow-hidden border border-[var(--ongc-border)] bg-[var(--ongc-card)] aspect-[4/3]">
                <img
                  src="/images/refinery-night.jpg"
                  alt="ONGC processing complex illuminated at dusk"
                  className="w-full h-full object-cover"
                />
              </div>
            </RevealBlock>

            <RevealBlock dir="up" delayMs={90} className="lg:col-span-4 space-y-4">
              <Eyebrow label="SYSTEM OVERVIEW" />
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
                Unified Upstream &amp; Plant Telemetry
              </h2>
              <p className="text-sm text-[var(--ongc-muted)] leading-relaxed">
                Tracks wellhead output, compressor and pump health, pressure/temperature envelopes, and deterministic percentage improvement calculations across offshore and onshore stations.
              </p>
              <div className="pt-1">
                <Link
                  to="/analytics"
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)]"
                >
                  Explore Analytics
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </RevealBlock>

            <div className="lg:col-span-4 space-y-5 lg:pl-4">
              <RevealBlock dir="right" delayMs={80}>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full border border-[var(--ongc-coral)]/50 flex items-center justify-center shrink-0">
                    <Droplets className="w-5 h-5 text-[var(--ongc-coral)]" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-xl font-bold tabular-nums">{formatFlow(totalOilBopd, units.flow)}</div>
                    <div className="text-xs text-[var(--ongc-muted)]">Active Crude Oil Output</div>
                  </div>
                </div>
              </RevealBlock>

              <RevealBlock dir="right" delayMs={160}>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full border border-[var(--ongc-coral)]/50 flex items-center justify-center shrink-0">
                    <Gauge className="w-5 h-5 text-[var(--ongc-coral)]" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-xl font-bold tabular-nums">{analytics.currentAvailabilityPct}%</div>
                    <div className="text-xs text-[var(--ongc-muted)]">Fleet Asset Availability (+{analytics.availabilityDiffPp} pp)</div>
                  </div>
                </div>
              </RevealBlock>

              <RevealBlock dir="right" delayMs={240}>
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full border border-[var(--ongc-coral)]/50 flex items-center justify-center shrink-0">
                    <Leaf className="w-5 h-5 text-[var(--ongc-coral)]" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-xl font-bold tabular-nums">-{analytics.waterCutRelativeReductionPct}%</div>
                    <div className="text-xs text-[var(--ongc-muted)]">Relative Water Cut Improvement</div>
                  </div>
                </div>
              </RevealBlock>
            </div>
          </div>
        </section>

        {/* SECTION 3: OPERATIONAL PILLARS (4-Card Grid matching "OUR FOCUS") */}
        <section className="max-w-[1320px] mx-auto px-4 sm:px-8 py-16 lg:py-20 border-b border-[var(--ongc-border)] overflow-x-clip">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <RevealBlock dir="left" delayMs={0} className="lg:col-span-4 space-y-4">
              <Eyebrow label="CORE MODULES" />
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
                Driving Clarity Through Operations
              </h2>
              <p className="text-sm text-[var(--ongc-muted)] leading-relaxed">
                From wellhead sensor ingestion to live threshold alarms and what-if optimization, every operational page shares one unified engine.
              </p>
              <div className="pt-1">
                <Link
                  to="/topology"
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)]"
                >
                  View Process Topology
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </RevealBlock>

            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {[
                { to: '/dashboard', icon: Activity, title: 'Live Production Dashboard' },
                { to: '/analytics', icon: BarChart3, title: 'Calculations & % Analytics' },
                { to: '/equipment', icon: Settings2, title: 'Machine & Well Diagnostics' },
                { to: '/alarms', icon: ShieldAlert, title: 'Pressure & Thermal Alarms' },
              ].map((card, idx) => {
                const Icon = card.icon;
                return (
                  <RevealBlock key={card.to} dir="up" delayMs={idx * 85}>
                    <Link
                      to={card.to}
                      className="group p-5 rounded-2xl border border-[var(--ongc-border)] bg-[var(--ongc-card)] hover:border-[var(--ongc-coral)]/60 hover:bg-[var(--ongc-card-elevated)] transition-colors flex flex-col items-center justify-center text-center min-h-[145px] gap-3 h-full"
                    >
                      <Icon className="w-6 h-6 text-[var(--ongc-ink)] group-hover:text-[var(--ongc-coral)] transition-colors" strokeWidth={1.5} aria-hidden="true" />
                      <span className="text-xs font-medium leading-snug">{card.title}</span>
                    </Link>
                  </RevealBlock>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 3B: SEQUENTIAL 8-PAGE SYSTEMATIC CONVERGENCE STRIP (scroll-scrub choreography) */}
        <PlatformConvergenceStrip />

        {/* SECTION 4: CURVED CUTOUT + CAPABILITY BULLETS (matching "INNOVATION AT ONGC") */}
        <section className="max-w-[1320px] mx-auto px-4 sm:px-8 py-16 lg:py-20 border-b border-[var(--ongc-border)] overflow-x-clip">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <RevealBlock dir="scale" delayMs={0} className="lg:col-span-5">
              <div className="ongc-curved-cutout overflow-hidden border border-[var(--ongc-border)] bg-[var(--ongc-card)] aspect-[4/3]">
                <img
                  src="/images/engineer-plant.jpg"
                  alt="ONGC operations engineer overlooking illuminated facility"
                  className="w-full h-full object-cover"
                />
              </div>
            </RevealBlock>

            <RevealBlock dir="up" delayMs={90} className="lg:col-span-4 space-y-4">
              <Eyebrow label="ANALYTICS &amp; CALCULATIONS" />
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
                Quantified Decisions for Every Shift
              </h2>
              <p className="text-sm text-[var(--ongc-muted)] leading-relaxed">
                Upload production CSVs or inspect live cluster telemetry to compute exact percentage variances, deferral losses, thermal margins, and recovery scenarios.
              </p>
              <div className="pt-1">
                <Link
                  to="/analytics"
                  className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full text-xs font-semibold transition-transform hover:scale-[1.02]"
                  style={{ backgroundColor: 'var(--ongc-cream)', color: 'var(--ongc-cream-ink)' }}
                >
                  Open Analytics Engine
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </RevealBlock>

            <div className="lg:col-span-3 space-y-4">
              {[
                { label: 'Target Attainment & % Variance', to: '/analytics' },
                { label: 'Predictive Thermal Margining', to: '/equipment' },
                { label: 'What-If Recovery Simulation', to: '/analytics' },
                { label: 'Shift Handover & DPR Audit', to: '/reports' },
              ].map((item, idx) => (
                <RevealBlock key={item.label} dir="right" delayMs={idx * 75}>
                  <Link to={item.to} className="flex items-center gap-3 group text-sm">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--ongc-coral)' }} />
                    <span className="text-[var(--ongc-muted)] group-hover:text-[var(--ongc-ink)] transition-colors">
                      {item.label}
                    </span>
                  </Link>
                </RevealBlock>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 5: LATEST FIELD UPDATES (matching "LATEST UPDATES" 3-card row + arrows) */}
        <section className="max-w-[1320px] mx-auto px-4 sm:px-8 py-16 lg:py-20 overflow-x-clip">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <RevealBlock dir="up" delayMs={0} className="lg:col-span-4 space-y-4">
              <Eyebrow label="OPERATIONAL BRIEFINGS" />
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">Stay Informed</h2>
              <p className="text-sm text-[var(--ongc-muted)] leading-relaxed">
                Review live anomaly escalations, percentage optimization benchmarks, and unit maintenance advisories across active installations.
              </p>
              <div className="pt-1 flex items-center gap-3">
                <Link
                  to="/reports"
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-medium border border-[var(--ongc-border-strong)] hover:bg-[var(--ongc-card)]"
                >
                  View All Reports
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)]"
                >
                  <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                  Operator Login
                </Link>
              </div>
            </RevealBlock>

            <div className="lg:col-span-8 space-y-4">
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCarouselIdx((i) => (i - 1 + LATEST_FIELD_UPDATES.length) % LATEST_FIELD_UPDATES.length)}
                  aria-label="Previous operational update"
                  className="w-8 h-8 rounded-full border border-[var(--ongc-border-strong)] flex items-center justify-center text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setCarouselIdx((i) => (i + 1) % LATEST_FIELD_UPDATES.length)}
                  aria-label="Next operational update"
                  className="w-8 h-8 rounded-full border border-[var(--ongc-border-strong)] flex items-center justify-center text-[var(--ongc-muted)] hover:text-[var(--ongc-ink)] cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {visibleUpdates.map((item, idx) => (
                  <RevealBlock key={item.id} dir="up" delayMs={idx * 90}>
                    <Link
                      to={item.route}
                      className="group rounded-2xl overflow-hidden border border-[var(--ongc-border)] bg-[var(--ongc-card)] hover:border-[var(--ongc-coral)]/60 transition-colors flex flex-col h-full"
                    >
                      <div className="aspect-[16/10] overflow-hidden">
                        <img
                          src={item.image}
                          alt=""
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="p-4 space-y-1.5 flex-1">
                        <div className="text-xs font-mono text-[var(--ongc-dim)]">{item.date}</div>
                        <h3 className="text-sm font-semibold leading-snug group-hover:text-[var(--ongc-coral)] transition-colors">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[var(--ongc-muted)] leading-relaxed">{item.summary}</p>
                      </div>
                    </Link>
                  </RevealBlock>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <FooterBar />
    </div>
  );
}
