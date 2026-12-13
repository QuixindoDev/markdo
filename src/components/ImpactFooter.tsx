import { useEffect, useState } from 'react';

interface ImpactFooterProps {
  sessionTokensSaved: number;
  sessionDocsProcessed: number;
}

const BASE_TOKENS_SAVED = 1_482_910;
const BASE_DOCS_PROCESSED = 12_430;

function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const startValue = value;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Exponential ease-out
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setValue(Math.round(startValue + (target - startValue) * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
    // Intentionally animate only when target changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, durationMs]);

  return value;
}

export function ImpactFooter({
  sessionTokensSaved,
  sessionDocsProcessed,
}: ImpactFooterProps) {
  const animatedTokens = useCountUp(BASE_TOKENS_SAVED + sessionTokensSaved);
  const animatedDocs = useCountUp(BASE_DOCS_PROCESSED + sessionDocsProcessed);

  return (
    <footer className="impact-footer">
      <div className="impact-counters">
        <div className="impact-counter-item impact-counter-item--bordered">
          <span className="impact-number">{animatedTokens.toLocaleString()}</span>
          <span className="impact-label">TOKENS SAVED</span>
        </div>
        <div className="impact-counter-item">
          <span className="impact-number">{animatedDocs.toLocaleString()}</span>
          <span className="impact-label">DOCS PROCESSED</span>
        </div>
      </div>

      <div className="footer-status-note">
        <span className="footer-status-square" aria-hidden="true" />
        <span className="footer-status-text">
          DEMO SNAPSHOT · LOCAL COUNTERS · 0 KB UPLOADED
        </span>
      </div>
    </footer>
  );
}
