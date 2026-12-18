import { encode } from 'gpt-tokenizer';
import type { TokenMetrics } from './types';

export type { TokenMetrics };

export interface TokenMetricOptions {
  pdfOverheadTokens?: number;
  imageTokensSaved?: number;
  imageCount?: number;
  repeatedArtifactsRemoved?: number;
}

/** Estimate with a GPT-style tokenizer; other model families count differently. */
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
