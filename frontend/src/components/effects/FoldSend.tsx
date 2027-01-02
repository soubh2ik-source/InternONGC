import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import './FoldSend.css';

const ease = [0.22, 1, 0.36, 1] as const;

type FoldSendStage = 'ready' | 'fold' | 'wait' | 'fly' | 'done' | 'error';

export interface FoldSendProps {
  onSend?: () => void | Promise<void>;
  onFlyStart?: () => void;
  onSuccess?: () => void;
  onError?: (reason: unknown) => void;
  label?: string;
  pendingLabel?: string;
  successLabel?: string;
  retryLabel?: string;
  background?: string;
  borderColor?: string;
  color?: string;
  successColor?: string;
  errorColor?: string;
  width?: number;
  height?: number;
  radius?: number;
  foldDuration?: number;
  flightDuration?: number;
  resetDelay?: number;
  disabled?: boolean;
  className?: string;
}

export default function FoldSend({
  onSend,
  onFlyStart,
  onSuccess,
  onError,
  label = 'Remove',
  pendingLabel = 'Removing',
  successLabel = 'Removed',
  retryLabel = 'Try again',
  background = '#242426',
  borderColor = 'transparent',
  color = '#fafafa',
  successColor = '#8cd8b6',
  errorColor = '#f29b91',
  width = 166,
  height = 50,
  radius = 15,
  foldDuration = 480,
  flightDuration = 570,
  resetDelay = 1700,
  disabled = false,
  className = '',
}: FoldSendProps) {
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<FoldSendStage>('ready');
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const version = useRef(0);

  useEffect(
    () => () => {
      version.current++;
      clearTimeout(timer.current);
    },
    []
  );

  const pending = stage === 'fold' || stage === 'wait' || stage === 'fly';
  const done = stage === 'done';
  const failed = stage === 'error';
  const flying = stage === 'fly';
  const text = done ? successLabel : failed ? retryLabel : pending ? pendingLabel : label;
  const fold = reduce ? 0 : Math.max(0, foldDuration);
  const flight = reduce ? 0 : Math.max(0, flightDuration);

  const send = () => {
    if (disabled || lock.current) return;
    lock.current = true;
    const token = ++version.current;
    const active = () => token === version.current;
    const later = (ms: number, fn: () => void) => {
      timer.current = setTimeout(() => {
        if (active()) fn();
      }, ms);
    };
    const finish = () => {
      setStage('done');
      later(Math.max(0, resetDelay), () => {
        setStage('ready');
        lock.current = false;
      });
      onSuccess?.();
    };

    let folded = false;
    let result: 'pending' | 'sent' | 'failed' = 'pending';
    let error: unknown;

    const settle = () => {
      if (!active() || !folded) return;
      if (result === 'pending') {
        setStage('wait');
        return;
      }
      if (result === 'failed') {
        lock.current = false;
        setStage('error');
        onError?.(error);
        return;
      }
      if (!flight) {
        finish();
        return;
      }
      setStage('fly');
      onFlyStart?.();
      later(flight, finish);
    };

    setStage('fold');
    later(fold, () => {
      folded = true;
      settle();
    });
    Promise.resolve()
      .then(() => {
        if (active()) return onSend?.();
      })
      .then(
        () => {
          result = 'sent';
          settle();
        },
        (reason) => {
          error = reason;
          result = 'failed';
          settle();
        }
      );
  };

  const glyph = Math.round(height * 0.48);
  const weight = reduce ? 0 : Math.min(fold / 1000, 0.32);
  const collapseDelay = pending ? weight * 0.22 : 0;
  const waiting = stage === 'wait' && !reduce;
  const travel = Math.min(width * 0.78, height * 2.35);

  return (
    <motion.button
      type="button"
      className={`fold-send${className ? ` ${className}` : ''}`}
      data-state={stage}
      disabled={disabled}
      aria-label={failed ? `Action failed. ${retryLabel}` : text}
      aria-disabled={disabled || pending || done}
      aria-busy={pending}
      onClick={send}
      style={{
        color,
        width,
        height,
        borderRadius: Math.min(height / 2, radius),
        fontSize: Math.min(18, Math.max(12, height * 0.295)),
        cursor: disabled ? 'not-allowed' : pending ? 'progress' : done ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1,
      }}
      initial={false}
      whileTap={disabled || pending || done || reduce ? undefined : { scale: 0.965 }}
      transition={{ scale: { type: 'spring', stiffness: 520, damping: 27 } }}
    >
      <motion.span
        aria-hidden="true"
        className="fold-send__surface"
        style={{
          background,
          border: borderColor && borderColor !== 'transparent' ? `1px solid ${borderColor}` : 'none',
        }}
        initial={false}
        animate={{
          width: pending ? height + 10 : width,
          borderRadius: pending ? Math.min(height / 2, radius + 4) : Math.min(height / 2, radius),
        }}
        transition={{ duration: weight, ease, delay: collapseDelay }}
      />
      <span className="fold-send__row" aria-hidden="true">
        <span className="fold-send__tile" style={{ width: glyph, height: glyph }}>
          {failed || done ? (
            <motion.svg
              key="status"
              className="fold-send__paper"
              viewBox="0 0 32 32"
              fill="none"
              stroke={failed ? errorColor : successColor}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.6"
              initial={reduce ? false : { scale: 0.65, rotate: failed ? -120 : -10, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ duration: weight, ease }}
            >
              {failed ? (
                <path d="M5 11 A12 12 0 1 1 5 21 M5 4 V12 H13" />
              ) : (
                <motion.path
                  d="M5.5 16 L12.5 23 L26.5 9"
                  initial={reduce ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: weight, ease }}
                />
              )}
            </motion.svg>
          ) : (
            <>
              {flying && !reduce && (
                <svg
                  aria-hidden="true"
                  className="fold-send__trail"
                  viewBox="0 0 32 32"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                >
                  {[0, 1].map((i) => (
                    <motion.path
                      key={i}
                      d={i ? 'M2 23 Q45 22 103 -42' : 'M-6 17 Q55 14 148 -114'}
                      initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
                      animate={{
                        pathLength: [0, 0.16, 0.28, 0],
                        pathOffset: [0, 0, 0.24, 0.98],
                        opacity: [0, 0.5, 0.36, 0],
                      }}
                      transition={{ duration: flight / 1000, times: [0, 0.4, 0.7, 1], ease: 'easeIn' }}
                      strokeWidth={i ? 1.5 : 2}
                    />
                  ))}
                </svg>
              )}
              <motion.span
                key="trash"
                className="fold-send__plane"
                initial={reduce ? false : { scale: 0.86, opacity: 0 }}
                animate={
                  flying && !reduce
                    ? {
                        x: [0, -4, travel * 0.12, travel * 0.52, travel * 0.9],
                        y: [0, 2, -height * 0.18, -height * 0.85, -height * 2.1],
                        rotate: [0, 8, -10, -24, -40],
                        rotateX: [0, 20, 4, -22, -50],
                        scale: [1, 0.92, 1.06, 0.9, 0.5],
                        opacity: [1, 1, 1, 0.88, 0],
                      }
                    : waiting
                      ? { y: [0, -2, 0], rotate: [0, -5, 0] }
                      : { scale: 1, opacity: 1, x: 0, y: 0, rotate: 0, rotateX: 0 }
                }
                transition={
                  flying
                    ? { duration: flight / 1000, times: [0, 0.18, 0.46, 0.74, 1], ease: 'easeIn' }
                    : waiting
                      ? { duration: 1.15, ease: 'easeInOut', repeat: Infinity }
                      : { duration: reduce ? 0 : 0.18 }
                }
              >
                <motion.svg
                  className="fold-send__paper"
                  viewBox="0 0 32 32"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={false}
                  animate={
                    stage === 'fold' && !reduce
                      ? { scale: [1, 0.88, 1], rotate: [0, -10, 0] }
                      : { scale: 1, rotate: 0 }
                  }
                  transition={{ duration: fold / 1000, ease: 'easeInOut' }}
                >
                  {/* Animated trash lid that flips open during delete fold */}
                  <motion.g
                    style={{ transformOrigin: '6px 9px' }}
                    initial={false}
                    animate={
                      stage === 'fold' && !reduce
                        ? { rotate: [0, -38, -28], y: [0, -2.5, -1.5] }
                        : pending && !reduce
                          ? { rotate: -26, y: -1.5 }
                          : { rotate: 0, y: 0 }
                    }
                    transition={{ duration: stage === 'fold' ? fold / 1000 : 0.18, ease: 'easeInOut' }}
                  >
                    <path d="M5.5 9 H26.5" />
                    <path d="M12 9 V6.4 Q12 4.8 13.6 4.8 H18.4 Q20 4.8 20 6.4 V9" />
                  </motion.g>
                  {/* Trash bin body with subtle translucent fill on fold */}
                  <motion.path
                    d="M8.5 9.8 L10 25.4 Q10.2 27.4 12.2 27.4 H19.8 Q21.8 27.4 22 25.4 L23.5 9.8 Z"
                    initial={false}
                    fill="currentColor"
                    animate={{ fillOpacity: pending ? 0.22 : 0 }}
                    transition={{ duration: stage === 'fold' ? fold / 1000 : 0.18, ease: 'easeInOut' }}
                  />
                  {/* Inner bin slats */}
                  <path d="M13.5 14.2 V22.4" />
                  <path d="M18.5 14.2 V22.4" />
                </motion.svg>
              </motion.span>
            </>
          )}
        </span>
        <motion.span
          className="fold-send__label"
          initial={false}
          animate={{
            width: pending ? 0 : 'auto',
            opacity: pending ? 0 : 1,
            x: pending ? -6 : 0,
            filter: pending && !reduce ? 'blur(3px)' : 'blur(0px)',
          }}
          transition={{
            duration: weight,
            ease,
            width: { duration: weight, ease, delay: collapseDelay },
            opacity: { duration: weight * (pending ? 0.22 : 0.58), delay: pending ? 0 : weight * 0.35 },
          }}
        >
          <motion.span
            className="fold-send__text"
            style={{ width: 'max-content', maxWidth: Math.max(0, width - glyph - 22) }}
            key={done || failed ? text : label}
            initial={reduce || pending ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: weight * 0.8, ease }}
          >
            {done || failed ? text : label}
          </motion.span>
        </motion.span>
      </span>
      <span className="fold-send__sr" role="status">
        {pending ? pendingLabel : done ? successLabel : failed ? 'Action failed' : ''}
      </span>
    </motion.button>
  );
}
