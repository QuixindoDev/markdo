export interface ContextPreset {
  id: string;
  label: string;
  contextWindow: number;
}

/**
 * Context budgets to compare against. They are sizes, not model names, because
 * model lineups change faster than this list should; pick the one that matches
 * the model you use.
 */
export const CONTEXT_PRESETS: ContextPreset[] = [
  { id: '200k', label: '200k context', contextWindow: 200_000 },
  { id: '128k', label: '128k context', contextWindow: 128_000 },
  { id: '1m', label: '1M context', contextWindow: 1_000_000 },
  { id: '32k', label: '32k context', contextWindow: 32_000 },
];

export function formatContextShare(tokens: number, contextWindow: number): string {
  if (tokens <= 0 || contextWindow <= 0) return '0.0%';
  const pct = (tokens / contextWindow) * 100;
  if (pct < 0.1) return '<0.1%';
  return `${pct.toFixed(1)}%`;
}
