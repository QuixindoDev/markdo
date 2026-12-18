export type SupportedFormat = 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'html' | 'text' | 'clipboard';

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

export interface ConversionResult {
  /** Assigned by the app when the result is added to the workspace. */
  id?: string;
  fileName: string;
  fileSizeBytes: number;
  format: SupportedFormat;
  pageOrSectionLabel: string;
  markdown: string;
  metrics: TokenMetrics;
  warning?: string;
  isSample?: boolean;
  /** Scanned PDF with no selectable text: OCR can be run on `source`. */
  needsOcr?: boolean;
  /** The original file, kept in memory only so OCR can be run on request. */
  source?: File;
}

/** Reports conversion progress as a 0..1 fraction plus a short label. */
export type ProgressHandler = (fraction: number, label: string) => void;

export interface ConvertContext {
  onProgress: ProgressHandler;
  signal?: AbortSignal;
}

export class ConversionCancelled extends Error {
  constructor() {
    super('Conversion cancelled');
    this.name = 'ConversionCancelled';
  }
}

export function throwIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ConversionCancelled();
}

export const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Fixed per-item assumptions used for "direct upload" estimates. */
export const PDF_PAGE_OVERHEAD_TOKENS = 1200;
export const IMAGE_TOKEN_ESTIMATE = 1200;
