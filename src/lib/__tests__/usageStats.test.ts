import { afterEach, describe, expect, it, vi } from 'vitest';
import { addConversion, loadUsageStats } from '../usageStats';

function fakeStorage(initial?: string) {
  const data = new Map(initial ? [['markdo:usage', initial]] : []);
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('usage stats', () => {
  it('accumulates totals across loads', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    addConversion(loadUsageStats(), 100);
    addConversion(loadUsageStats(), 50);
    expect(loadUsageStats()).toEqual({ tokensSaved: 150, docsProcessed: 2 });
  });

  it('ignores corrupt values', () => {
    vi.stubGlobal('localStorage', fakeStorage('{"tokensSaved":"x"}'));
    expect(loadUsageStats()).toEqual({ tokensSaved: 0, docsProcessed: 0 });
  });

  it('keeps counting when storage is unavailable', () => {
    const first = addConversion(loadUsageStats(), 10);
    expect(addConversion(first, 5)).toEqual({ tokensSaved: 15, docsProcessed: 2 });
  });
});
