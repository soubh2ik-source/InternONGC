import React from 'react';

interface HeroKineticTextProps {
  text: string;
  mode?: 'char' | 'word';
  replayTick?: number;
  startDelayMs?: number;
  stepDelayMs?: number;
  durationMs?: number;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Renders letter-by-letter or word-by-word kinetic entrance typography using
 * alternating CSS animation names for zero-flicker replay while keeping word wrapping
 * and screen-reader semantics intact.
 */
export function HeroKineticText({
  text,
  mode = 'char',
  replayTick = 0,
  startDelayMs = 0,
  stepDelayMs = mode === 'char' ? 22 : 45,
  durationMs = mode === 'char' ? 540 : 520,
  className = '',
  style,
}: HeroKineticTextProps) {
  const words = text.split(' ');
  const animSuffix = replayTick % 2 === 0 ? 'A' : 'B';
  const animName = mode === 'char' ? `ongcKineticChar${animSuffix}` : `ongcKineticWord${animSuffix}`;

  let delayCursor = startDelayMs;

  if (mode === 'word') {
    return (
      <span aria-label={text} className={className} style={style}>
        {words.map((word, idx) => {
          const delay = delayCursor;
          delayCursor += stepDelayMs;
          return (
            <React.Fragment key={`${idx}-${word}`}>
              <span
                aria-hidden="true"
                className="ongc-kinetic-word"
                style={{
                  animationName: animName,
                  animationDuration: `${durationMs}ms`,
                  animationDelay: `${Math.round(delay)}ms`,
                }}
              >
                {word}
              </span>
              {idx < words.length - 1 ? ' ' : null}
            </React.Fragment>
          );
        })}
      </span>
    );
  }

  return (
    <span aria-label={text} className={className} style={style}>
      {words.map((word, wIdx) => {
        const chars = Array.from(word);
        const renderedWord = (
          <span key={`w-${wIdx}`} aria-hidden="true" className="inline-block whitespace-nowrap">
            {chars.map((ch, cIdx) => {
              const delay = delayCursor;
              delayCursor += stepDelayMs;
              return (
                <span
                  key={`c-${cIdx}`}
                  className="ongc-kinetic-char"
                  style={{
                    animationName: animName,
                    animationDuration: `${durationMs}ms`,
                    animationDelay: `${Math.round(delay)}ms`,
                  }}
                >
                  {ch}
                </span>
              );
            })}
          </span>
        );
        if (wIdx < words.length - 1) {
          delayCursor += Math.round(stepDelayMs * 0.75);
        }
        return (
          <React.Fragment key={`wf-${wIdx}`}>
            {renderedWord}
            {wIdx < words.length - 1 ? ' ' : null}
          </React.Fragment>
        );
      })}
    </span>
  );
}
