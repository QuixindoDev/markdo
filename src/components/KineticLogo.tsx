import { useEffect, useState } from 'react';

interface KineticLogoProps {
  onClick?: () => void;
}

export function KineticLogo({ onClick }: KineticLogoProps) {
  const [isDocCycle, setIsDocCycle] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setIsDocCycle((previous) => !previous);
    }, 3500);

    return () => window.clearInterval(timer);
  }, []);

  const showAlternate = isHovered || isFocused || isDocCycle;

  return (
    <button
      type="button"
      className={`kinetic-logo ${showAlternate ? 'is-alternate' : ''}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      onClick={onClick}
      aria-label="markod / marcod — return to dropzone"
      title="markod / marcod"
    >
      <span className="kinetic-logo-prefix" aria-hidden="true">
        mar
      </span>
      <span className="kinetic-slot-kc" aria-hidden="true">
        <span className="kinetic-track">
          <span className="kinetic-glyph kinetic-glyph-k">k</span>
          <span className="kinetic-glyph kinetic-glyph-c">c</span>
        </span>
      </span>
      <span className="kinetic-logo-suffix" aria-hidden="true">
        o
      </span>
      <span
        className="kinetic-logo-final"
        aria-hidden="true"
        style={{ transform: 'scaleX(-1)' }}
      >
        d
      </span>
    </button>
  );
}
