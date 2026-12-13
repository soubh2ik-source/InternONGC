import { useEffect, useRef, useState } from 'react';

interface HeroWaterSurfaceProps {
  src: string;
  /** Fraction down the image height where the water ripple starts (below horizon & rig footings). */
  waterlineRatio?: number;
}

/**
 * Renders a subtle, 60fps optical ocean-ripple and amber sun-shimmer overlay clipped strictly
 * to the water expanse below the offshore platform horizon, leaving the sky and rig crisp.
 */
export function HeroWaterSurface({ src, waterlineRatio = 0.656 }: HeroWaterSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const img = new Image();
    img.src = src;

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
      dpr = Math.min(window.devicePixelRatio || 1, 2);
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
        const featherPx = Math.min(28, waterSpan * 0.14);
        const stripStep = 2.5;

        for (let y = horizonY; y < height; y += stripStep) {
          const depthPx = y - horizonY;
          const depthRatio = Math.min(1, depthPx / waterSpan);
          const feather = Math.min(1, depthPx / featherPx);

          // Sample source row gently shifted vertically for slow shore-bound swell
          const swellOffset = Math.sin(depthRatio * 9.5 - t * 1.15) * (0.9 * depthRatio * feather);
          const srcYNorm = (y + swellOffset - dy) / dh;
          const sy = Math.min(ih - 2, Math.max(0, srcYNorm * ih));
          const sh = Math.min(ih - sy, (stripStep / dh) * ih + 0.5);

          // Combined multi-frequency horizontal ripple amplitude (0 at waterline -> ~3.8px foreground)
          const waveA = Math.sin(depthPx * 0.19 - t * 1.45);
          const waveB = Math.cos(depthPx * 0.09 + t * 0.92);
          const maxAmp = 0.9 + depthRatio * 3.1;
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
            stripStep + 0.85
          );
        }

        // Subtle warm sunset water glint drifting gently across right reflection band
        const shimmerAlpha = 0.045 + Math.sin(t * 1.2) * 0.015;
        const glintX = width * 0.82 + Math.sin(t * 0.55) * 14;
        const glintY = horizonY + waterSpan * 0.42;
        const grad = ctx.createRadialGradient(glintX, glintY, 8, glintX, glintY, waterSpan * 0.9);
        grad.addColorStop(0, `rgba(255, 198, 128, ${shimmerAlpha.toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 198, 128, 0)');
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
      rafId = window.requestAnimationFrame(renderFrame);
    };

    if (img.complete && img.naturalWidth > 0) {
      begin();
    } else {
      img.onload = begin;
    }

    return () => {
      isDisposed = true;
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [src, waterlineRatio]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full transition-opacity duration-500 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}
