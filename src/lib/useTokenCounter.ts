import { useEffect, useState } from 'react';

type Counter = (text: string) => number;

/** Loads the tokenizer on demand; returns null until it is ready. */
export function useTokenCounter(): Counter | null {
  const [counter, setCounter] = useState<Counter | null>(null);
  useEffect(() => {
    let alive = true;
    void import('./tokens').then((mod) => {
      if (alive) setCounter(() => mod.countTokens);
    });
    return () => {
      alive = false;
    };
  }, []);
  return counter;
}
