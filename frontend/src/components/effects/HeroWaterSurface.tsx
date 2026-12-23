import { useEffect, useRef, useState } from 'react';

export const HERO_IMAGE_SRCS = [
  '/images/hero-platform.jpg',
  '/images/hero-platform-day.jpg',
] as const;

const heroImageCache = new Map<string, HTMLImageElement>();
const heroImageReadySet = new Set<string>();
const heroImagePromises = new Map<string, Promise<void>>();

/**
 * Returns true synchronously if the hero image is already decoded in memory.
 */
export function isHeroImageReady(src: string): boolean {
  if (heroImageReadySet.has(src)) return true;
  const cached = heroImageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    heroImageReadySet.add(src);
    return true;
  }
  return false;
}

function getOrCreateCachedHeroImage(src: string, highPriority = false): HTMLImageElement {
  const existing = heroImageCache.get(src);
  if (existing) return existing;

  const img = new Image();
  img.decoding = 'sync';
  if (highPriority) {
    (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'high';
  }
  img.src = src;
  heroImageCache.set(src, img);
  return img;
}

/**
 * Fetches and decodes a hero image into browser memory once, sharing the cached bitmap
 * across the Login preload, Landing hero <img>, and HeroWaterSurface canvas overlay.
 */
export function preloadHeroImage(src: string, highPriority = false): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (isHeroImageReady(src)) return Promise.resolve();

  const existingPromise = heroImagePromises.get(src);
  if (existingPromise) return existingPromise;

  const img = getOrCreateCachedHeroImage(src, highPriority);

  const settleReady = () => {
    if (img.naturalWidth > 0) {
      heroImageReadySet.add(src);
    }
  };

  const promise = new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      settleReady();
      resolve();
    };

    const runDecode = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };

    if (img.complete && img.naturalWidth > 0) {
      runDecode();
    } else {
      img.addEventListener('load', runDecode, { once: true });
      img.addEventListener('error', finish, { once: true });
    }
  });

  heroImagePromises.set(src, promise);
  return promise;
}

/**
 * Preloads and decodes both Night and Day hero platform backdrops while the user is on /login.
 */
export function preloadHeroImages(): Promise<void> {
  return Promise.all(
    HERO_IMAGE_SRCS.map((src, idx) => preloadHeroImage(src, idx === 0))
  ).then(() => undefined);
}

interface HeroWaterSurfaceProps {
  src: string;
  /** Fraction down the image height where the water ripple starts (below horizon & rig footings). */
  waterlineRatio?: number;
  tone?: 'obsidian' | 'light';
  active?: boolean;
}

/**
 * Renders a subtle, 60fps optical ocean-ripple and sun-shimmer overlay clipped strictly
 * to the water expanse below the offshore platform horizon, leaving the sky and rig crisp.
 */
export function HeroWaterSurface({
  src,
  waterlineRatio = 0.656,
  tone = 'obsidian',
  active = true,
}: HeroWaterSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !active) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const img = getOrCreateCachedHeroImage(src);

    let rafId = 0;
    let isDisposed = false;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const updateSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
    };

    const observer = new ResizeObserver(updateSize);
    if (canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }
    updateSize();

    const startTime = performance.now();

    const renderFrame = (now: number) => {
      if (isDisposed) return;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;

      if (iw > 0 && ih > 0 && width > 0 && height > 0) {
        const t = (now - startTime) * 0.001;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        // Exact match to Tailwind `object-cover object-right` geometry
        const scale = Math.max(width / iw, height / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = width - dw;
        const dy = (height - dh) * 0.5;

        const horizonY = Math.max(0, dy + dh * waterlineRatio);
        const waterSpan = Math.max(1, height - horizonY);
        const featherPx = Math.min(34, waterSpan * 0.16);
        const stripStep = 2.4;

        for (let y = horizonY; y < height; y += stripStep) {
          const depthPx = y - horizonY;
          const depthRatio = Math.min(1, depthPx / waterSpan);
          const feather = Math.sin(Math.min(1, depthPx / featherPx) * Math.PI * 0.5);

          // Sample source row gently shifted vertically for smooth shore-bound ocean flow
          const swellOffset = Math.sin(depthRatio * 9.0 - t * 1.1) * (0.95 * depthRatio * feather);
          const srcYNorm = (y + swellOffset - dy) / dh;
          const sy = Math.min(ih - 2, Math.max(0, srcYNorm * ih));
          const sh = Math.min(ih - sy, (stripStep / dh) * ih + 0.55);

          // Smooth multi-frequency horizontal ripple amplitude (0 at waterline -> ~3.6px foreground)
          const waveA = Math.sin(depthPx * 0.17 - t * 1.35);
          const waveB = Math.cos(depthPx * 0.085 + t * 0.88);
          const maxAmp = 0.85 + depthRatio * 2.95;
          const driftX = (waveA * 0.65 + waveB * 0.35) * maxAmp * feather;

          ctx.globalAlpha = feather;
          ctx.drawImage(
            img,
            0,
            sy,
            iw,
            Math.max(1, sh),
            dx - 6 + driftX,
            y,
            dw + 12,
            stripStep + 1.0
          );
        }

        // Subtle sun shimmer drifting gently across right reflection band
        const shimmerAlpha =
          tone === 'light'
            ? 0.065 + Math.sin(t * 1.1) * 0.02
            : 0.045 + Math.sin(t * 1.2) * 0.015;
        const glintX = width * 0.82 + Math.sin(t * 0.55) * 14;
        const glintY = horizonY + waterSpan * 0.42;
        const grad = ctx.createRadialGradient(glintX, glintY, 8, glintX, glintY, waterSpan * 0.9);
        const glintRgb = tone === 'light' ? '255, 250, 232' : '255, 198, 128';
        grad.addColorStop(0, `rgba(${glintRgb}, ${shimmerAlpha.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${glintRgb}, 0)`);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 1;
        ctx.fillStyle = grad;
        ctx.fillRect(0, horizonY, width, waterSpan);
        ctx.globalCompositeOperation = 'source-over';
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const begin = () => {
      if (isDisposed) return;
      setReady(true);
      renderFrame(performance.now());
    };

    if (isHeroImageReady(src)) {
      begin();
    } else {
      void preloadHeroImage(src).then(begin);
    }

    return () => {
      isDisposed = true;
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [src, waterlineRatio, tone, active]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full transition-opacity duration-500 ${
        ready && active ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
