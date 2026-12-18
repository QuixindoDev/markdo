import { htmlToOptimizedMarkdown, optimizeMarkdown } from './markdownOptimizer';
import { formatBytes, toOutputFileName } from './format';
import {
  ConversionCancelled,
  throwIfCancelled,
  type ConversionResult,
  type ProgressHandler,
} from './types';

export { formatBytes };
export type { ConversionResult, ProgressHandler, SupportedFormat } from './types';
export { ConversionCancelled } from './types';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB client-side safety guard

export interface ConvertOptions {
  onProgress?: ProgressHandler;
  signal?: AbortSignal;
}

function inferExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

async function loadTokens() {
  return import('./tokens');
}

/** PDFs are parsed in a Web Worker so the page stays responsive; cancelling stops the worker. */
function parsePdfInWorker(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  onProgress: ProgressHandler,
  signal?: AbortSignal
): Promise<ConversionResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pdf/worker.ts', import.meta.url), { type: 'module' });
    const finish = (settle: () => void) => {
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      settle();
    };
    const onAbort = () => finish(() => reject(new ConversionCancelled()));

    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort);

    worker.onmessage = (event: MessageEvent) => {
      const message = event.data;
      if (message.type === 'progress') onProgress(message.fraction, message.label);
      else if (message.type === 'done') finish(() => resolve(message.result));
      else finish(() => reject(new Error(message.message)));
    };
    worker.onerror = (event) =>
      finish(() => reject(new Error(event.message || 'The PDF reader failed to start.')));
    worker.postMessage({ buffer, fileName, fileSizeBytes }, [buffer]);
  });
}

export async function convertFile(
  file: File,
  { onProgress = () => {}, signal }: ConvertOptions = {}
): Promise<ConversionResult> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `${file.name} is ${formatBytes(file.size)}, over the 50 MB limit. Split the document or export fewer pages, then try again.`
    );
  }

  const ext = inferExtension(file.name);
  const context = { onProgress, signal };
  onProgress(0.03, 'Reading file');
  const buffer = await file.arrayBuffer();
  throwIfCancelled(signal);
  onProgress(0.15, 'Parsing');

  switch (ext) {
    case 'pdf': {
      // The worker takes ownership of the buffer, so keep the File for OCR.
      const result = await parsePdfInWorker(buffer, file.name, file.size, onProgress, signal);
      return result.needsOcr ? { ...result, source: file } : result;
    }
    case 'docx':
      return (await import('./parsers/docx')).parseDocx(buffer, file.name, file.size, context);
    case 'pptx':
      return (await import('./parsers/pptx')).parsePptx(buffer, file.name, file.size, context);
    case 'xlsx':
      return (await import('./parsers/xlsx')).parseXlsx(buffer, file.name, file.size, context);
    case 'html':
    case 'htm': {
      onProgress(0.6, 'Cleaning up Markdown');
      const html = new TextDecoder().decode(buffer);
      const markdown = htmlToOptimizedMarkdown(html);
      const { computeTokenMetrics } = await loadTokens();
      return {
        fileName: toOutputFileName(file.name),
        fileSizeBytes: file.size,
        format: 'html',
        pageOrSectionLabel: 'HTML document',
        markdown,
        metrics: computeTokenMetrics(html, markdown),
      };
    }
    case 'md':
    case 'markdown':
    case 'txt':
    case 'csv':
    case 'json': {
      onProgress(0.6, 'Cleaning up Markdown');
      const text = new TextDecoder().decode(buffer);
      const markdown =
        ext === 'csv'
          ? ((await import('./parsers/csv')).csvToMarkdown(text) ?? optimizeMarkdown(text))
          : optimizeMarkdown(text);
      const { computeTokenMetrics } = await loadTokens();
      return {
        fileName: toOutputFileName(file.name),
        fileSizeBytes: file.size,
        format: 'text',
        pageOrSectionLabel: `${ext.toUpperCase()} file`,
        markdown,
        metrics: computeTokenMetrics(text, markdown),
      };
    }
    default:
      throw new Error(
        `Unsupported format ".${ext || 'unknown'}". Supported: .pdf, .docx, .pptx, .xlsx, .html, .md, .txt, .csv, .json.`
      );
  }
}

export async function convertPastedContent(payload: {
  html?: string;
  text?: string;
}): Promise<ConversionResult> {
  const html = payload.html?.trim() ?? '';
  const text = payload.text?.trim() ?? '';

  if (!html && !text) {
    throw new Error('Clipboard has no readable text or HTML content.');
  }

  const hasRichMarkup =
    html.length > 0 && /<(h[1-6]|p|ul|ol|li|table|pre|code|blockquote|div)\b/i.test(html);
  const markdown = hasRichMarkup ? htmlToOptimizedMarkdown(html) : optimizeMarkdown(text);
  const baseline = hasRichMarkup ? html : text;
  const byteSize = new TextEncoder().encode(baseline).length;
  const { computeTokenMetrics } = await loadTokens();

  return {
    fileName: 'pasted-content.md',
    fileSizeBytes: byteSize,
    format: 'clipboard',
    pageOrSectionLabel: hasRichMarkup ? 'Clipboard HTML' : 'Clipboard text',
    markdown,
    metrics: computeTokenMetrics(baseline, markdown),
  };
}

/** Recognizes the text of a scanned PDF on this device and returns the updated result. */
export async function runOcrOnResult(
  result: ConversionResult,
  { onProgress = () => {}, signal }: ConvertOptions = {}
): Promise<ConversionResult> {
  if (!result.source) throw new Error('The original file is no longer available. Add it again to run OCR.');
  const { runOcr } = await import('./pdf/ocr');
  return runOcr(result.source, result, { onProgress, signal });
}
