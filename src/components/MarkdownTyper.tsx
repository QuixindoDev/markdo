import { useEffect, useState } from 'react';

const SCRIPT = [
  '# Quarterly report',
  '',
  '| Region | Revenue |',
  '|--------|---------|',
  '| EMEA   | 4.2M    |',
  '[Image omitted]',
].join('\n');

const lineKind = (line: string) =>
  line.startsWith('#') ? 'md-h' : line.startsWith('|') ? 'md-t' : line.startsWith('[') ? 'md-i' : '';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Decorative loop that "writes" a sample of clean Markdown, so the empty
 * state shows what the tool produces. Purely illustrative; carries no data.
 */
export function MarkdownTyper() {
  const [count, setCount] = useState(() => (prefersReducedMotion() ? SCRIPT.length : 0));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let index = 0;
    let timer = 0;

    const tick = () => {
      index += 1;
      setCount(index);
      if (index >= SCRIPT.length) {
        timer = window.setTimeout(() => {
          index = 0;
          setCount(0);
          timer = window.setTimeout(tick, 600);
        }, 2800);
        return;
      }
      const justTyped = SCRIPT[index - 1];
      timer = window.setTimeout(tick, justTyped === '\n' ? 240 : 28 + Math.random() * 34);
    };

    timer = window.setTimeout(tick, 1100);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="dz-demo" aria-hidden="true">
      <div className="dz-demo-bar">
        <span>OUTPUT PREVIEW</span>
        <span className="dz-demo-tag">.md</span>
      </div>
      <pre className="dz-demo-body">
        {SCRIPT.slice(0, count)
          .split('\n')
          .map((line, i, all) => (
            <span key={i} className={`md-line ${lineKind(line)}`}>
              {line}
              {i < all.length - 1 ? '\n' : ''}
            </span>
          ))}
        <span className="dz-demo-caret" />
      </pre>
    </div>
  );
}
