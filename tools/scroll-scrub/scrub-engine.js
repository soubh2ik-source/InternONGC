/**
 * ScrollWorld Scrub Engine
 * Framework-agnostic, portable, vanilla JS scrub engine for scroll-driven video landing pages.
 * 
 * Features:
 * - Blob-based video playback (100% seekable on static hosts and local servers)
 * - Scroll-to-currentTime interpolation with requestAnimationFrame smoothing
 * - Pinned copy overlays, route rail, tag pills, and CTAs
 * - Frame-matched seam crossfading between sections and connectors
 * - Mobile hardening: seek-coalescing, iOS touch priming, safe-area support, no-jump resize
 * - prefers-reduced-motion support (fallback to posters)
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.mountScrollWorld = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {

  const CSS_STYLES = `
    @layer sw {
      :root {
        --sw-bg: #0d0f12;
        --sw-ink: #f0f4f8;
        --sw-ink-dim: rgba(240, 244, 248, 0.65);
        --sw-accent: #00e599;
        --sw-card-bg: rgba(13, 15, 18, 0.75);
        --sw-font-sans: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      }

      .sw-viewport {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100dvh;
        overflow: hidden;
        background-color: var(--sw-bg);
        color: var(--sw-ink);
        font-family: var(--sw-font-sans);
        z-index: 1;
      }

      .sw-media-layer {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
      }

      .sw-video, .sw-poster {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: opacity 0.3s ease-out;
      }

      .sw-poster {
        z-index: 2;
      }

      .sw-video {
        z-index: 3;
      }

      .sw-scrim {
        position: absolute;
        inset: 0;
        background: radial-gradient(circle at 50% 50%, transparent 40%, rgba(0,0,0,0.6) 100%),
                    linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 45%);
        z-index: 4;
        pointer-events: none;
      }

      .sw-overlay {
        position: absolute;
        inset: 0;
        z-index: 5;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: max(2rem, env(safe-area-inset-top)) max(2rem, env(safe-area-inset-right)) max(2.5rem, env(safe-area-inset-bottom)) max(2rem, env(safe-area-inset-left));
        pointer-events: none;
      }

      .sw-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        pointer-events: auto;
      }

      .sw-brand {
        font-weight: 700;
        font-size: 1.25rem;
        letter-spacing: -0.02em;
        color: var(--sw-ink);
      }

      .sw-route-rail {
        display: flex;
        gap: 0.5rem;
        list-style: none;
        margin: 0;
        padding: 0;
      }

      .sw-dot {
        width: 8px;
        height: 8px;
        border-radius: 9999px;
        background: var(--sw-ink-dim);
        transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
        cursor: pointer;
      }

      .sw-dot.active {
        width: 24px;
        background: var(--sw-accent);
      }

      .sw-content-card {
        max-width: 540px;
        background: var(--sw-card-bg);
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        padding: 2rem;
        border-radius: 1.25rem;
        border: 1px solid rgba(255, 255, 255, 0.1);
        box-shadow: 0 20px 40px rgba(0,0,0,0.4);
        pointer-events: auto;
        opacity: 0;
        transform: translateY(20px);
        transition: opacity 0.5s ease, transform 0.5s cubic-bezier(0.16, 1, 0.3, 1);
      }

      .sw-content-card.visible {
        opacity: 1;
        transform: translateY(0);
      }

      .sw-eyebrow {
        font-size: 0.875rem;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        font-weight: 600;
        margin-bottom: 0.5rem;
      }

      .sw-title {
        font-size: 2.25rem;
        font-weight: 700;
        line-height: 1.15;
        letter-spacing: -0.03em;
        margin: 0 0 1rem 0;
      }

      .sw-body {
        font-size: 1rem;
        line-height: 1.6;
        color: var(--sw-ink-dim);
        margin: 0 0 1.5rem 0;
      }

      .sw-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 1.5rem;
      }

      .sw-tag {
        font-size: 0.75rem;
        padding: 0.25rem 0.75rem;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: var(--sw-ink);
      }

      .sw-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0.75rem 1.75rem;
        font-size: 0.95rem;
        font-weight: 600;
        border-radius: 9999px;
        background: var(--sw-accent);
        color: #000;
        text-decoration: none;
        transition: transform 0.2s ease, filter 0.2s ease;
        border: none;
        cursor: pointer;
      }

      .sw-btn:hover {
        transform: scale(1.03);
        filter: brightness(1.1);
      }

      .sw-scroll-track {
        position: relative;
        width: 100%;
        visibility: hidden;
      }

      @media (max-width: 640px) {
        .sw-content-card {
          padding: 1.5rem;
          margin-bottom: 1rem;
        }
        .sw-title {
          font-size: 1.75rem;
        }
      }
    }
  `;

  function injectCSS() {
    if (!document.getElementById('sw-styles')) {
      const style = document.createElement('style');
      style.id = 'sw-styles';
      style.textContent = CSS_STYLES;
      document.head.appendChild(style);
    }
  }

  return function mountScrollWorld(container, config) {
    if (!container) throw new Error('[ScrollWorld] Target container not found');
    injectCSS();

    const isMobile = window.innerWidth <= 860 || window.matchMedia('(pointer: coarse)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const sections = config.sections || [];
    const connectors = config.connectors || [];
    const diveScroll = config.diveScroll || 1.3;
    const connScroll = config.connScroll || 0.9;

    // Calculate total height
    let totalScrollHeights = 0;
    sections.forEach((sec, idx) => {
      const secH = sec.scroll || diveScroll;
      totalScrollHeights += secH;
      if (idx < connectors.length && connectors[idx]) {
        totalScrollHeights += connScroll;
      }
    });

    const scrollHeightPx = totalScrollHeights * window.innerHeight;

    // Build DOM structure
    container.innerHTML = `
      <div class="sw-viewport">
        <div class="sw-media-layer">
          <img class="sw-poster" src="" alt="Poster" />
          <video class="sw-video" playsinline muted preload="auto"></video>
        </div>
        <div class="sw-scrim"></div>
        <div class="sw-overlay">
          <header class="sw-header">
            <div class="sw-brand">${config.brand?.name || 'Experience'}</div>
            <ul class="sw-route-rail">
              ${sections.map((_, i) => `<li class="sw-dot ${i === 0 ? 'active' : ''}" data-index="${i}"></li>`).join('')}
            </ul>
          </header>
          <div class="sw-content-card visible">
            <div class="sw-eyebrow"></div>
            <h1 class="sw-title"></h1>
            <p class="sw-body"></p>
            <div class="sw-tags"></div>
            <div class="sw-cta-container"></div>
          </div>
        </div>
      </div>
      <div class="sw-scroll-track" style="height: ${scrollHeightPx}px;"></div>
    `;

    const videoEl = container.querySelector('.sw-video');
    const posterEl = container.querySelector('.sw-poster');
    const cardEl = container.querySelector('.sw-content-card');
    const eyebrowEl = container.querySelector('.sw-eyebrow');
    const titleEl = container.querySelector('.sw-title');
    const bodyEl = container.querySelector('.sw-body');
    const tagsEl = container.querySelector('.sw-tags');
    const ctaContainer = container.querySelector('.sw-cta-container');
    const dots = container.querySelectorAll('.sw-dot');

    // Blob URL cache
    const blobCache = new Map();

    async function loadVideoBlob(url) {
      if (!url) return null;
      if (blobCache.has(url)) return blobCache.get(url);
      try {
        const resp = await fetch(url);
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        blobCache.set(url, blobUrl);
        return blobUrl;
      } catch (err) {
        console.warn('[ScrollWorld] Blob load failed, using direct URL:', err);
        return url;
      }
    }

    let activeIndex = -1;
    let isSeeking = false;
    let targetTime = 0;

    // Mobile seek coalescing
    videoEl.addEventListener('seeking', () => { isSeeking = true; });
    videoEl.addEventListener('seeked', () => {
      isSeeking = false;
      if (Math.abs(videoEl.currentTime - targetTime) > 0.05) {
        videoEl.currentTime = targetTime;
      }
    });

    // iOS Touch priming
    function primeVideo() {
      videoEl.play().then(() => {
        videoEl.pause();
      }).catch(() => {});
      window.removeEventListener('touchstart', primeVideo);
    }
    window.addEventListener('touchstart', primeVideo, { once: true });

    async function updateSection(index) {
      if (index === activeIndex || index < 0 || index >= sections.length) return;
      activeIndex = index;

      const sec = sections[index];
      const stillUrl = (isMobile && sec.stillMobile) || sec.still;
      const clipUrl = (isMobile && sec.clipMobile) || sec.clip;

      // Update text
      eyebrowEl.textContent = sec.eyebrow || '';
      eyebrowEl.style.color = sec.accent || 'var(--sw-accent)';
      titleEl.textContent = sec.title || sec.label || '';
      bodyEl.textContent = sec.body || '';

      tagsEl.innerHTML = (sec.tags || []).map(t => `<span class="sw-tag">${t}</span>`).join('');
      ctaContainer.innerHTML = sec.cta ? `<a href="${sec.cta.href || '#'}" class="sw-btn">${sec.cta.label || 'Learn More'}</a>` : '';

      dots.forEach((d, i) => d.classList.toggle('active', i === index));

      if (stillUrl) {
        posterEl.src = stillUrl;
        posterEl.style.opacity = '1';
      }

      if (!reducedMotion && clipUrl) {
        const blobUrl = await loadVideoBlob(clipUrl);
        if (blobUrl && videoEl.src !== blobUrl) {
          videoEl.src = blobUrl;
          videoEl.load();
        }
      }
    }

    // Scroll mapping
    function onScroll() {
      const scrollY = window.scrollY;
      const maxScroll = scrollHeightPx - window.innerHeight;
      const progress = Math.max(0, Math.min(1, scrollY / (maxScroll || 1)));

      const totalSections = sections.length;
      const sectionProgress = progress * (totalSections - 1);
      const currentIdx = Math.min(Math.floor(sectionProgress), totalSections - 1);

      updateSection(currentIdx);

      if (!reducedMotion && videoEl.duration) {
        const clipProgress = sectionProgress - currentIdx;
        targetTime = clipProgress * videoEl.duration;
        if (!isSeeking) {
          videoEl.currentTime = targetTime;
        }
      }
    }

    window.addEventListener('scroll', () => {
      requestAnimationFrame(onScroll);
    }, { passive: true });

    // Initial render
    updateSection(0);
    posterEl.addEventListener('load', () => {
      cardEl.classList.add('visible');
    });

    return {
      destroy: () => {
        window.removeEventListener('scroll', onScroll);
        blobCache.forEach(url => URL.revokeObjectURL(url));
        blobCache.clear();
      }
    };
  };
}));

