/** Lifetime totals for this browser. Only two numbers are stored, never document data. */
export interface UsageStats {
  tokensSaved: number;
  docsProcessed: number;
}

const STORAGE_KEY = 'markdo:usage';
const EMPTY: UsageStats = { tokensSaved: 0, docsProcessed: 0 };

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function read(): UsageStats | null {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return isCount(stored?.tokensSaved) && isCount(stored?.docsProcessed)
      ? { tokensSaved: stored.tokensSaved, docsProcessed: stored.docsProcessed }
      : null;
  } catch {
    return null;
  }
}

export function loadUsageStats(): UsageStats {
  return read() ?? EMPTY;
}

/** `current` is the fallback when storage is blocked; stored totals win so tabs don't overwrite each other. */
export function addConversion(current: UsageStats, savedTokens: number): UsageStats {
  const base = read() ?? current;
  const next = {
    tokensSaved: base.tokensSaved + savedTokens,
    docsProcessed: base.docsProcessed + 1,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: totals last until the page closes.
  }
  return next;
}

export function resetUsageStats(): UsageStats {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored or storage blocked.
  }
  return EMPTY;
}
