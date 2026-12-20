import { useEffect, useState, type CSSProperties } from 'react';

interface RollingNumberProps {
  value: number;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Split-flap style counter: each digit is a vertical strip that slides to its
 * value, so the number "rolls" into place on load and whenever it changes.
 */
export function RollingNumber({ value }: RollingNumberProps) {
  const text = value.toLocaleString();
  // Start every digit at zero, then move to the real value after first paint.
  const [shown, setShown] = useState(() => text.replace(/\d/g, '0'));

  useEffect(() => {
    const id = window.setTimeout(() => setShown(text), 60);
    return () => window.clearTimeout(id);
  }, [text]);

  const chars = Array.from(shown);

  return (
    <span className="roll-number" role="text" aria-label={text}>
      {chars.map((char, index) => {
        const fromRight = chars.length - 1 - index;
        if (!/\d/.test(char)) {
          return (
            <span key={`s${fromRight}`} className="roll-sep" aria-hidden="true">
              {char}
            </span>
          );
        }
        const style = {
          '--d': Number(char),
          transitionDelay: `${fromRight * 70}ms`,
        } as CSSProperties;
        return (
          <span key={`d${fromRight}`} className="roll-digit" aria-hidden="true">
            <span className="roll-strip" style={style}>
              {DIGITS.map((digit) => (
                <span key={digit}>{digit}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
