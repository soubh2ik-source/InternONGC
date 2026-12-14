import React, { useEffect, useRef } from 'react';

interface FooterPumpCanvasProps {
  footerRef: React.RefObject<HTMLElement | null>;
  src?: string;
  variant?: 'obsidian' | 'light';
}

function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rgb: string,
  alpha: number
) {
  if (alpha <= 0.005 || radius <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0.5, x, y, radius);
  g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
  g.addColorStop(0.5, `rgba(218, 99, 92, ${(alpha * 0.42).toFixed(3)})`);
  g.addColorStop(1, 'rgba(218, 99, 92, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * High-DPI 60fps cursor-proximity canvas animator for the ONGC Beam Pump footer.
 * Spools up smooth articulated beam rocking, reciprocating polished rod motion,
 * counterweight crank motion, twin export oil-flow surges, and surface water ripples
 * when the cursor approaches or enters the footer, coasting smoothly back to rest on exit.
 */
export function FooterPumpCanvas({
  footerRef,
  src = '/images/footer-beam-pump.jpg',
  variant = 'obsidian',
}: FooterPumpCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isLight = variant === 'light';
    const canvasBg = isLight ? '#F7F4F3' : '#0B090A';
    const img = new Image();
    img.src = src;

    let rafId = 0;
    let disposed = false;
    let isNearViewport = true;
    let simTime = 0;
    let currentEnergy = 0;
    let targetEnergy = 0;
    let touchActiveUntil = 0;
    let lastNow = performance.now();
    let pointerX = -9999;
    let pointerY = -9999;

    const updateSize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.max(1, Math.floor(parent.clientWidth * dpr));
      canvas.height = Math.max(1, Math.floor(parent.clientHeight * dpr));
      renderFrame(0, currentEnergy);
    };

    const drawStaticOrAnimated = (t: number, energy: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      if (w <= 0 || h <= 0) return;

      ctx.fillStyle = canvasBg;
      ctx.fillRect(0, 0, w, h);
      if (iw <= 0 || ih <= 0) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Right-aligned height-preserving fit so the full walking beam, horsehead, rod, & pipes show uncropped
      const fitH = h / ih;
      const fitW = w / iw;
      const scale = iw * fitH <= w ? fitH : fitW;
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = w - dw;
      const dy = (h - dh) * 0.62;

      const motionScale = Math.min(1, energy);
      const theta = t * 1.1;
      const stroke = Math.sin(theta);
      const liftStrength = Math.max(0, -Math.cos(theta));
      const beamAngle = -stroke * 0.068 * motionScale;
      const rodShiftY = stroke * (dh * 0.0173) * motionScale;
      const crankAngle = stroke * 0.12 * motionScale;

      // 1. Base stationary machine + ground
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);

      if (energy <= 0.002 || reducedMotion) {
        return;
      }

      // 2. Smooth sky wash matching dark dusk or bright morning mist behind top walking beam
      const beamMaskGrad = ctx.createLinearGradient(dx + dw * 0.58, dy, dx + dw * 0.96, dy + dh * 0.36);
      if (isLight) {
        beamMaskGrad.addColorStop(0, 'rgba(246, 242, 239, 0.98)');
        beamMaskGrad.addColorStop(0.55, 'rgba(236, 236, 238, 0.92)');
        beamMaskGrad.addColorStop(1, 'rgba(241, 230, 223, 0.86)');
      } else {
        beamMaskGrad.addColorStop(0, 'rgba(7, 7, 10, 0.98)');
        beamMaskGrad.addColorStop(0.55, 'rgba(13, 14, 21, 0.92)');
        beamMaskGrad.addColorStop(1, 'rgba(26, 22, 24, 0.85)');
      }
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(dx + dw * 0.58, dy);
      ctx.lineTo(dx + dw * 0.96, dy);
      ctx.lineTo(dx + dw * 0.96, dy + dh * 0.37);
      ctx.lineTo(dx + dw * 0.72, dy + dh * 0.16);
      ctx.lineTo(dx + dw * 0.58, dy + dh * 0.19);
      ctx.closePath();
      ctx.fillStyle = beamMaskGrad;
      ctx.fill();
      ctx.restore();

      // 3. Articulated Walking Beam + Horsehead rotated around Samson saddle bearing (0.768, 0.145)
      const pivX = dx + dw * 0.768;
      const pivY = dy + dh * 0.145;
      ctx.save();
      ctx.translate(pivX, pivY);
      ctx.rotate(beamAngle);
      ctx.translate(-pivX, -pivY);
      ctx.beginPath();
      ctx.moveTo(dx + dw * 0.59, dy);
      ctx.lineTo(dx + dw * 0.96, dy);
      ctx.lineTo(dx + dw * 0.96, dy + dh * 0.43);
      ctx.lineTo(dx + dw * 0.70, dy + dh * 0.19);
      ctx.lineTo(dx + dw * 0.59, dy + dh * 0.21);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);
      ctx.restore();

      // 4. Articulated Counterweight Crank Arm moving around gearbox crankshaft hub (0.885, 0.545)
      const cwX = dx + dw * 0.885;
      const cwY = dy + dh * 0.545;
      ctx.save();
      ctx.translate(cwX, cwY);
      ctx.rotate(crankAngle);
      ctx.translate(-cwX, -cwY);
      ctx.beginPath();
      ctx.ellipse(dx + dw * 0.915, dy + dh * 0.585, dw * 0.065, dh * 0.14, 0.35, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);
      ctx.restore();

      // 5. Stationary Samson A-Frame re-composited over moving hub joints
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(dx + dw * 0.70, dy + dh * 0.17);
      ctx.lineTo(dx + dw * 0.84, dy + dh * 0.17);
      ctx.lineTo(dx + dw * 0.86, dy + dh * 0.72);
      ctx.lineTo(dx + dw * 0.66, dy + dh * 0.72);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);
      ctx.restore();

      // 6. Vertically Reciprocating Polished Sucker Rod & Carrier Block locked 1:1 to horsehead stroke
      ctx.save();
      ctx.beginPath();
      ctx.rect(dx + dw * 0.605, dy + dh * 0.13, dw * 0.04, dh * 0.395);
      ctx.clip();
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy + rodShiftY, dw, dh);
      ctx.restore();

      // 7. Stationary Wellhead Stuffing Box & Christmas Tree re-composited over rod base
      ctx.save();
      ctx.beginPath();
      ctx.rect(dx + dw * 0.50, dy + dh * 0.525, dw * 0.26, dh * 0.46);
      ctx.clip();
      ctx.drawImage(img, 0, 0, iw, ih, dx, dy, dw, dh);
      ctx.restore();

      // 8. 60fps Well-Pad Surface Water Ripples scaled softly by proximity energy
      const waterFade = Math.min(1, energy * 1.25);
      const horizonY = Math.max(0, dy + dh * 0.795);
      const waterSpan = Math.max(1, h - horizonY);
      const featherPx = Math.min(20, waterSpan * 0.25);
      const step = Math.max(2, Math.round(h / 180));
      for (let y = horizonY; y < h; y += step) {
        const dPx = y - horizonY;
        const dR = Math.min(1, dPx / waterSpan);
        const feather = Math.min(1, dPx / featherPx);
        const swell = Math.sin(dR * 8.5 - t * 1.2) * (dh * 0.0022 * dR * feather * waterFade);
        const sy = Math.min(ih - 2, Math.max(0, ((y + swell - dy) / dh) * ih));
        const sh = Math.min(ih - sy, (step / dh) * ih + 0.5);
        const wave = Math.sin(dPx * 0.14 - t * 1.4) * 0.65 + Math.cos(dPx * 0.07 + t * 0.9) * 0.35;
        const drift = wave * (dw * 0.001 + dR * (dw * 0.0045)) * feather * waterFade;
        ctx.globalAlpha = feather * 0.94;
        ctx.drawImage(img, 0, sy, iw, Math.max(1, sh), dx - 6 + drift, y, dw + 12, step + 1);
      }
      ctx.globalAlpha = 1;

      // 9. Synchronized Subsurface Crude Oil Lift & Twin Export Flowline Surges
      const flowIntensity = Math.min(1, energy * 1.1);
      ctx.globalCompositeOperation = isLight ? 'lighter' : 'screen';
      const surgeRgb = isLight ? '232, 128, 86' : '255, 198, 134';
      const pipeRgb = isLight ? '220, 108, 72' : '255, 184, 128';

      const riseT = (t * 0.36) % 1;
      const boreX = dx + dw * 0.625;
      const boreY = dy + dh * (0.87 - riseT * 0.20);
      drawRadialGlow(
        ctx,
        boreX,
        boreY,
        dw * 0.028,
        surgeRgb,
        flowIntensity * (0.28 + 0.42 * liftStrength) * Math.sin(riseT * Math.PI)
      );

      drawRadialGlow(
        ctx,
        dx + dw * 0.625,
        dy + dh * 0.26 + rodShiftY,
        dw * 0.022,
        isLight ? '255, 246, 232' : '255, 224, 184',
        0.35 * flowIntensity
      );

      const flowT = (t * 0.28) % 1;
      const pipeAlpha = flowIntensity * (0.24 + 0.36 * liftStrength) * Math.sin(flowT * Math.PI);
      const lx = flowT < 0.72 ? dx + dw * (0.618 - (flowT / 0.72) * 0.083) : dx + dw * 0.533;
      const ly =
        flowT < 0.72
          ? dy + dh * (0.745 + (flowT / 0.72) * 0.015)
          : dy + dh * (0.76 + ((flowT - 0.72) / 0.28) * 0.11);
      drawRadialGlow(ctx, lx, ly, dw * 0.025, pipeRgb, pipeAlpha);

      const rx = flowT < 0.72 ? dx + dw * (0.635 + (flowT / 0.72) * 0.087) : dx + dw * 0.725;
      const ry =
        flowT < 0.72
          ? dy + dh * (0.755 + (flowT / 0.72) * 0.025)
          : dy + dh * (0.78 + ((flowT - 0.72) / 0.28) * 0.12);
      drawRadialGlow(ctx, rx, ry, dw * 0.025, pipeRgb, pipeAlpha);

      drawRadialGlow(
        ctx,
        dx + dw * 0.89,
        dy + dh * 0.54,
        dw * 0.055,
        isLight ? '198, 96, 82' : '218, 99, 92',
        flowIntensity * (0.14 + 0.10 * liftStrength)
      );

      ctx.globalCompositeOperation = 'source-over';
    };

    const renderFrame = (t: number, energy: number) => {
      drawStaticOrAnimated(t, energy);
    };

    const computeProximityEnergy = (now: number) => {
      if (reducedMotion || !isNearViewport) return 0;
      const footerEl = footerRef.current ?? canvas.parentElement;
      if (!footerEl) return 0;

      if (now < touchActiveUntil) {
        return 1;
      }

      if (pointerX < -9000 || pointerY < -9000) return 0;

      const fRect = footerEl.getBoundingClientRect();
      const clampedX = Math.max(fRect.left, Math.min(pointerX, fRect.right));
      const clampedY = Math.max(fRect.top, Math.min(pointerY, fRect.bottom));
      const dist = Math.hypot(pointerX - clampedX, pointerY - clampedY);
      const maxRange = 340;
      if (dist >= maxRange) return 0;

      const norm = 1 - dist / maxRange;
      const smooth = norm * norm * (3 - 2 * norm);
      const overRightPump = dist === 0 && pointerX >= fRect.left + fRect.width * 0.48;
      return overRightPump ? 1.15 : smooth;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0, (now - lastNow) * 0.001));
      lastNow = now;

      targetEnergy = computeProximityEnergy(now);
      // Heavy mechanical inertia: smoothly spools up when cursor approaches and coasts to rest on leave
      currentEnergy += (targetEnergy - currentEnergy) * (1 - Math.exp(-dt * 4.5));

      if (currentEnergy > 0.002 && !reducedMotion) {
        simTime += dt * (0.35 + 0.9 * currentEnergy);
      } else if (targetEnergy === 0) {
        currentEnergy = 0;
      }

      renderFrame(simTime, currentEnergy);

      if ((currentEnergy > 0.002 || targetEnergy > 0.002) && isNearViewport && !reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const wake = () => {
      if (disposed || rafId || reducedMotion || !isNearViewport) return;
      lastNow = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      pointerX = e.clientX;
      pointerY = e.clientY;
      targetEnergy = computeProximityEnergy(performance.now());
      if (targetEnergy > 0.002) {
        wake();
      }
    };

    const onPointerLeaveWindow = () => {
      pointerX = -9999;
      pointerY = -9999;
    };

    const onFooterTouchOrClick = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touchActiveUntil = performance.now() + 9000;
        wake();
      }
    };

    const ro = new ResizeObserver(updateSize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const footerNode = footerRef.current;
    const io = new IntersectionObserver(
      (entries) => {
        isNearViewport = entries.some((entry) => entry.isIntersecting);
        if (isNearViewport && (targetEnergy > 0.002 || currentEnergy > 0.002)) {
          wake();
        }
      },
      { rootMargin: '360px 0px' }
    );
    if (footerNode) {
      io.observe(footerNode);
      footerNode.addEventListener('pointerdown', onFooterTouchOrClick, { passive: true });
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeaveWindow);

    const onImageReady = () => {
      updateSize();
      renderFrame(simTime, currentEnergy);
    };

    if (img.complete && img.naturalWidth > 0) {
      onImageReady();
    } else {
      img.onload = onImageReady;
    }

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      if (footerNode) {
        footerNode.removeEventListener('pointerdown', onFooterTouchOrClick);
      }
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeaveWindow);
    };
  }, [footerRef, src, variant]);

  return <canvas ref={canvasRef} aria-hidden="true" className="w-full h-full block" />;
}
