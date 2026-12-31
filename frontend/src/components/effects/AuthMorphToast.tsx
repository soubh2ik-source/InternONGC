import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export type AuthMorphFlow = 'SIGN_IN' | 'SIGN_UP';

export interface AuthMorphToastPayload {
  flow: AuthMorphFlow;
  name: string;
  employeeId: string;
  shift: string;
  email?: string;
  photoUrl?: string | null;
}

interface ActiveToast extends AuthMorphToastPayload {
  id: number;
}

const AUTH_MORPH_EVENT = 'ongc-auth-morph-toast';
const MORPH_DELAY_MS = 680;
const AUTO_DISMISS_MS = 5200;
const EXIT_DURATION_MS = 240;

export function emitAuthMorphToast(payload: AuthMorphToastPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AuthMorphToastPayload>(AUTH_MORPH_EVENT, { detail: payload })
  );
}

function formatShortShift(shift: string): string {
  const clean = shift.trim();
  if (!clean) return 'Shift';
  return clean.split(' (')[0] || clean;
}

function DefaultOperatorAvatar({ flow }: { flow: AuthMorphFlow }) {
  const bg =
    flow === 'SIGN_IN'
      ? 'linear-gradient(135deg, rgba(52, 211, 153, 0.28), rgba(15, 23, 42, 0.78))'
      : 'linear-gradient(135deg, rgba(96, 165, 250, 0.34), rgba(15, 23, 42, 0.78))';

  return (
    <span
      aria-hidden="true"
      className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 overflow-hidden"
      style={{ background: bg }}
    >
      <svg className="w-full h-full" viewBox="0 0 40 40" fill="none">
        <circle cx="20" cy="14.5" r="6.2" fill="rgba(248, 250, 252, 0.92)" />
        <path
          d="M8.5 34.5c1.8-6.4 6.2-9.8 11.5-9.8s9.7 3.4 11.5 9.8"
          fill="rgba(248, 250, 252, 0.88)"
        />
        <path
          d="M13 11.5c1.4-4 4.2-6 7-6s5.6 2 7 6"
          stroke="rgba(248, 250, 252, 0.38)"
          strokeWidth="1.5"
        />
      </svg>
    </span>
  );
}

function AuthMorphToastCard({
  toast,
  onCloseComplete,
}: {
  toast: ActiveToast;
  onCloseComplete: (id: number) => void;
}) {
  const [morphed, setMorphed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });
  const [exiting, setExiting] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  const dismissTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const remainingRef = useRef<number>(AUTO_DISMISS_MS);
  const startedAtRef = useRef<number>(Date.now());
  const exitingRef = useRef<boolean>(false);

  const clearDismissTimer = () => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  };

  const triggerExit = () => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    clearDismissTimer();
    setExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      onCloseComplete(toast.id);
    }, EXIT_DURATION_MS);
  };

  const armDismiss = (ms: number) => {
    clearDismissTimer();
    startedAtRef.current = Date.now();
    dismissTimerRef.current = window.setTimeout(triggerExit, ms);
  };

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    let morphTimer: number | null = null;
    if (!reduced) {
      morphTimer = window.setTimeout(() => {
        setMorphed(true);
      }, MORPH_DELAY_MS);
    }

    armDismiss(remainingRef.current);

    return () => {
      if (morphTimer !== null) window.clearTimeout(morphTimer);
      clearDismissTimer();
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
    };
    // Intentionally scoped to each unique toast instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast.id]);

  const handlePointerEnter = () => {
    if (exitingRef.current) return;
    clearDismissTimer();
    remainingRef.current = Math.max(400, remainingRef.current - (Date.now() - startedAtRef.current));
  };

  const handlePointerLeave = () => {
    if (exitingRef.current) return;
    armDismiss(remainingRef.current);
  };

  const isSignUp = toast.flow === 'SIGN_UP';
  const accentColor = isSignUp ? 'var(--ongc-status-info)' : 'var(--ongc-status-ok)';
  const accentSoft = isSignUp
    ? 'color-mix(in srgb, var(--ongc-status-info) 14%, transparent)'
    : 'color-mix(in srgb, var(--ongc-status-ok) 14%, transparent)';
  const accentBorder = isSignUp
    ? 'color-mix(in srgb, var(--ongc-status-info) 44%, transparent)'
    : 'color-mix(in srgb, var(--ongc-status-ok) 44%, transparent)';

  const pendingText = isSignUp
    ? `Registering ${toast.employeeId}…`
    : `Checking ${toast.employeeId}…`;
  const headline = isSignUp ? 'Account created successfully' : 'Sign-in successful';
  const badgeText = isSignUp ? 'ENROLLED' : 'VERIFIED';
  const detailText = isSignUp
    ? `${toast.name} · ${toast.employeeId}${toast.email ? ` · ${toast.email}` : ''}`
    : `${toast.name} · ${toast.employeeId} · ${formatShortShift(toast.shift)}`;

  const showUploadedPhoto = Boolean(toast.photoUrl && !photoFailed);

  return (
    <div
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      className={`ongc-morph-toast pointer-events-auto relative overflow-hidden rounded-full border flex items-center gap-2.5 pl-2 pr-3 py-1.5 max-w-[calc(100vw-24px)] sm:max-w-xl ${
        exiting ? 'ongc-morph-out' : 'ongc-morph-in'
      }`}
      style={{
        backgroundColor: 'var(--ongc-card-elevated)',
        borderColor: accentBorder,
        color: 'var(--ongc-ink)',
        boxShadow: '0 22px 52px -18px rgba(0, 0, 0, 0.55)',
      }}
    >
      <span
        className="relative w-8 h-8 rounded-full flex items-center justify-center shrink-0"
        style={{ backgroundColor: accentSoft, color: accentColor }}
      >
        {morphed ? (
          <>
            <span
              aria-hidden="true"
              className="ongc-morph-ping absolute inset-0 rounded-full"
              style={{ border: `1.5px solid ${accentColor}` }}
            />
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path className="ongc-morph-check" d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </>
        ) : (
          <svg
            className="ongc-morph-spin w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            aria-hidden="true"
          >
            <path d="M12 3a9 9 0 0 1 9 9" strokeLinecap="round" />
          </svg>
        )}
      </span>

      {!morphed && (
        <span
          className="text-xs font-medium whitespace-nowrap"
          style={{ color: 'var(--ongc-muted)' }}
        >
          {pendingText}
        </span>
      )}

      <div className="ongc-morph-body" data-open={morphed ? 'true' : 'false'}>
        <div className="ongc-morph-inner flex items-center gap-2.5 min-w-0">
          <span
            className="w-8 h-8 rounded-full overflow-hidden border flex items-center justify-center shrink-0"
            style={{ borderColor: accentBorder }}
          >
            {showUploadedPhoto ? (
              <img
                src={toast.photoUrl ?? ''}
                alt={`${toast.name} profile portrait`}
                onError={() => setPhotoFailed(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <DefaultOperatorAvatar flow={toast.flow} />
            )}
          </span>

          <div className="min-w-0 flex-1 pr-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-semibold whitespace-nowrap truncate">
                {headline}
              </span>
              <span
                className="text-xs font-mono font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0"
                style={{ backgroundColor: accentSoft, color: accentColor }}
              >
                {badgeText}
              </span>
            </div>
            <div
              className="text-xs truncate mt-0.5"
              style={{ color: 'var(--ongc-muted)' }}
            >
              {detailText}
            </div>
          </div>

          <button
            type="button"
            onClick={triggerExit}
            aria-label="Dismiss notification"
            className="p-1.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer shrink-0 transition-opacity focus-visible:outline-2 focus-visible:outline-[var(--ongc-coral)]"
            style={{ color: 'var(--ongc-muted)' }}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <span
        aria-hidden="true"
        className="ongc-morph-progress absolute bottom-0 left-4 right-4 h-[2px] rounded-full"
        style={
          {
            backgroundColor: accentColor,
            '--ongc-morph-duration': `${AUTO_DISMISS_MS}ms`,
          } as React.CSSProperties
        }
      />
    </div>
  );
}

export function AuthMorphToastHost() {
  const [active, setActive] = useState<ActiveToast | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<AuthMorphToastPayload>).detail;
      if (!detail) return;
      seqRef.current += 1;
      setActive({ ...detail, id: seqRef.current });
    };
    window.addEventListener(AUTH_MORPH_EVENT, handler);
    return () => window.removeEventListener(AUTH_MORPH_EVENT, handler);
  }, []);

  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed top-[76px] left-1/2 -translate-x-1/2 z-50 w-full px-3 sm:px-4 flex justify-center"
    >
      <AuthMorphToastCard
        key={active.id}
        toast={active}
        onCloseComplete={(closedId) =>
          setActive((curr) => (curr && curr.id === closedId ? null : curr))
        }
      />
    </div>
  );
}
