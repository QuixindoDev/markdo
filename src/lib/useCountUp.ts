import { useEffect, useRef, useState } from 'react';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Eases a number towards `target`. When `replayKey` changes the count restarts
 * from zero (used to replay the animation each time a dialog opens).
 */
export function useCountUp(target: number, durationMs = 900, replayKey?: unknown): number {
  const [value, setValue] = useState(0);
  const valueRef = useRef(0);
  const lastReplay = useRef(replayKey);

  useEffect(() => {
    if (prefersReducedMotion()) {
      valueRef.current = target;
      setValue(target);
      return;
    }

    const replay = lastReplay.current !== replayKey;
    lastReplay.current = replayKey;
    const startValue = replay ? 0 : valueRef.current;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Exponential ease-out
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const next = Math.round(startValue + (target - startValue) * eased);
      valueRef.current = next;
      setValue(next);
      if (progress < 1) rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs, replayKey]);

  return value;
}
