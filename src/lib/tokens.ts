import { encode } from 'gpt-tokenizer';

export interface ModelPreset {
  id: string;
  label: string;
  shortLabel: string;
  contextWindow: number;
}

export const MODEL_PRESETS: ModelPreset[] = [
  {
    id: 'claude-gpt4o',
    label: 'Claude / GPT-4o',
    shortLabel: 'Claude 3.7 (200k)',
    contextWindow: 200_000,
  },
  {
    id: 'gpt-4o',
    label: 'GPT-4o (128k)',
    shortLabel: 'GPT-4o (128k)',
    contextWindow: 128_000,
  },
  {
    id: 'claude-3-7',
    label: 'Claude 3.7 (200k)',
    shortLabel: 'Claude 3.7 (200k)',
    contextWindow: 200_000,
  },
  {
    id: 'gemini-pro',
    label: 'Gemini 2.5 (1M)',
    shortLabel: 'Gemini 2.5 (1M)',
    contextWindow: 1_000_000,
  },
];

export interface TokenMetrics {
  originalTokens: number;
  cleanTokens: number;
  savedTokens: number;
  savedPercent: number;
  pdfOverheadTokens: number;
  imageTokensSaved: number;
  imageCount: number;
  repeatedArtifactsRemoved: number;
}

export interface TokenMetricOptions {
  pdfOverheadTokens?: number;
  imageTokensSaved?: number;
  imageCount?: number;
  repeatedArtifactsRemoved?: number;
}

export function countTokens(text: string): number {
  if (!text.trim()) return 0;
  return encode(text).length;
}

export function computeTokenMetrics(
  originalText: string,
  cleanMarkdown: string,
  options: TokenMetricOptions = {}
): TokenMetrics {
  const pdfOverheadTokens = options.pdfOverheadTokens ?? 0;
  const imageTokensSaved = options.imageTokensSaved ?? 0;
  const imageCount = options.imageCount ?? 0;
  const repeatedArtifactsRemoved = options.repeatedArtifactsRemoved ?? 0;
  const originalTokens = countTokens(originalText) + pdfOverheadTokens + imageTokensSaved;
  const cleanTokens = countTokens(cleanMarkdown);
  const savedTokens = Math.max(0, originalTokens - cleanTokens);
  const savedPercent =
    originalTokens > 0 ? Math.round((savedTokens / originalTokens) * 100) : 0;

  return {
    originalTokens,
    cleanTokens,
    savedTokens,
    savedPercent,
    pdfOverheadTokens,
    imageTokensSaved,
    imageCount,
    repeatedArtifactsRemoved,
  };
}

export function formatContextShare(tokens: number, contextWindow: number): string {
  if (tokens <= 0 || contextWindow <= 0) return '0.0%';
  const pct = (tokens / contextWindow) * 100;
  if (pct < 0.1) return '<0.1%';
  return `${pct.toFixed(1)}%`;
}
