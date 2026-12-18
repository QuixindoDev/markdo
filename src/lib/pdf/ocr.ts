import { optimizeMarkdown } from '../markdownOptimizer';
import { computeTokenMetrics } from '../tokens';
import {
  IMAGE_TOKEN_ESTIMATE,
  PDF_PAGE_OVERHEAD_TOKENS,
  throwIfCancelled,
  type ConversionResult,
  type ConvertContext,
} from '../types';

/** OCR engine, language data and worker are served from this site: nothing leaves the browser. */
const OCR_BASE = `${import.meta.env.BASE_URL}ocr/`;
const MAX_RENDER_EDGE = 2400;

export async function runOcr(
  file: File,
  previous: ConversionResult,
  { onProgress, signal }: ConvertContext
): Promise<ConversionResult> {
  onProgress(0.02, 'Loading OCR engine');
  const [pdfjsLib, { createWorker }, workerUrl] = await Promise.all([
    import('pdfjs-dist'),
    import('tesseract.js'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url').then((m) => m.default),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  throwIfCancelled(signal);

  const worker = await createWorker(['eng', 'por'], 1, {
    workerPath: `${OCR_BASE}worker.min.js`,
    corePath: OCR_BASE,
    langPath: `${OCR_BASE}lang`,
    workerBlobURL: false,
    gzip: true,
  });

  try {
    throwIfCancelled(signal);
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
      .promise;
    const pageCount = pdf.numPages;
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      throwIfCancelled(signal);
      onProgress(0.08 + 0.9 * ((pageNum - 1) / pageCount), `Recognizing page ${pageNum} of ${pageCount}`);
      const page = await pdf.getPage(pageNum);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2, MAX_RENDER_EDGE / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is not available in this browser.');
      await page.render({ canvasContext: context, viewport }).promise;
      const { data } = await worker.recognize(canvas);
      canvas.width = 0;
      pages.push(data.text.trim());
    }

    throwIfCancelled(signal);
    onProgress(0.99, 'Cleaning up Markdown');
    const rawText = pages.join('\n\n');
    const markdown = optimizeMarkdown(rawText, { pdf: true });
    return {
      ...previous,
      markdown,
      needsOcr: false,
      warning:
        'Text was recognized with OCR on this device. Check names, numbers and tables before relying on it.',
      metrics: computeTokenMetrics(rawText, markdown, {
        pdfOverheadTokens: pageCount * PDF_PAGE_OVERHEAD_TOKENS,
        imageTokensSaved: pageCount * IMAGE_TOKEN_ESTIMATE,
        imageCount: pageCount,
      }),
    };
  } finally {
    await worker.terminate();
  }
}
