import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface LiquidGlassPasswordError {
  id: number;
  title: string;
  subtitle: string;
}

interface LiquidGlassErrorPopupProps {
  error: LiquidGlassPasswordError | null;
  onRetry: () => void;
  onDismiss: () => void;
}

const EXIT_DURATION_MS = 180;

export function LiquidGlassErrorPopup({
  error,
  onRetry,
  onDismiss,
}: LiquidGlassErrorPopupProps) {
  const [exitingId, setExitingId] = useState<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setExitingId(null);
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [error?.id]);

  if (!error) return null;

  const isExiting = exitingId === error.id;

  const runClose = (after: () => void) => {
    if (isExiting) return;
    const reduced =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    if (reduced) {
      after();
      return;
    }
    setExitingId(error.id);
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      setExitingId(null);
      after();
    }, EXIT_DURATION_MS);
  };

  return (
    <div
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      className="pointer-events-none fixed top-[76px] left-1/2 -translate-x-1/2 z-50 w-full px-3 sm:px-4 flex justify-center"
    >
      <div
        key={error.id}
        className={`ongc-liquid-err pointer-events-auto flex items-center gap-3 pl-3 pr-2.5 py-2.5 rounded-2xl w-full max-w-[440px] ${
          isExiting ? 'ongc-liquid-err-out' : 'ongc-liquid-err-in'
        }`}
      >
        {/* Red Lock Icon on Light Red Surface */}
        <span
          className="ongc-liquid-err-icon w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg
            className="w-4 h-4 ongc-liquid-err-lock"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="4" y="11" width="16" height="10" rx="2.5" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            <circle cx="12" cy="16" r="1.2" fill="currentColor" />
          </svg>
        </span>

        {/* Outfit + Work Sans Typography */}
        <div className="min-w-0 flex-1 ongc-liquid-err-copy">
          <div className="ongc-liquid-err-title text-sm font-semibold leading-tight">
            {error.title}
          </div>
          <div className="ongc-liquid-err-sub text-xs truncate mt-0.5">
            {error.subtitle}
          </div>
        </div>

        {/* Red Retry Button on Light Red Tint */}
        <button
          type="button"
          onClick={() => runClose(onRetry)}
          className="ongc-liquid-err-retry px-2.5 py-1.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ongc-status-crit)]"
        >
          Retry
        </button>

        {/* Dismiss */}
        <button
          type="button"
          onClick={() => runClose(onDismiss)}
          aria-label="Dismiss invalid password alert"
          className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer shrink-0 transition-opacity focus-visible:outline-2 focus-visible:outline-[var(--ongc-status-crit)]"
          style={{ color: 'var(--ongc-muted)' }}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
