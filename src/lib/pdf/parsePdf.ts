import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  extractedPdfPagesToMarkdown,
  type ExtractedPdfPage,
  type PdfTextRun,
} from '../markdownOptimizer';
import { computeTokenMetrics } from '../tokens';
import { toOutputFileName } from '../format';
import {
  IMAGE_TOKEN_ESTIMATE,
  PDF_PAGE_OVERHEAD_TOKENS,
  type ConversionResult,
  type ProgressHandler,
} from '../types';
import { layoutPdfPage } from './layout';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/** Runs inside a Web Worker (see worker.ts), so large PDFs never block the page. */
export async function parsePdf(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  onProgress: ProgressHandler
): Promise<ConversionResult> {
  // PDF.js looks for `window` to decide whether it may start its own worker. Inside
  // a worker there is none, and it would fall back to running on this thread and
  // take over our message channel.
  if (typeof window === 'undefined') (globalThis as { window?: unknown }).window = globalThis;
  const pdf = await pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  }).promise;
  const pageCount = pdf.numPages;
  const rawPages: string[] = [];
  const extractedPages: ExtractedPdfPage[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    onProgress(0.05 + 0.85 * ((pageNum - 1) / pageCount), `Reading page ${pageNum} of ${pageCount}`);
    const page = await pdf.getPage(pageNum);
    const pageWidth = page.getViewport({ scale: 1 }).width;
    const textContent = await page.getTextContent();
    const pageLines: PdfTextRun[][] = [];
    let currentLine: PdfTextRun[] = [];
    let lastY: number | null = null;
    let lastX: number | null = null;
    let lastWidth = 0;

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? Number(item.transform[5]) : null;
      const x = Array.isArray(item.transform) ? Number(item.transform[4]) : null;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
        if (currentLine.length > 0) pageLines.push(currentLine);
        currentLine = [];
      }

      const style = textContent.styles[item.fontName];
      const transform = item.transform;
      const fontSize = Array.isArray(transform)
        ? Math.hypot(Number(transform[0]) || 0, Number(transform[1]) || 0)
        : item.height;
      const previousRun = currentLine[currentLine.length - 1];
      const gap = x !== null && lastX !== null ? x - (lastX + lastWidth) : 0;
      const spacer =
        previousRun && gap > 1.5 && !/\s$/.test(previousRun.text) && !/^\s/.test(item.str)
          ? ' '
          : '';
      currentLine.push({
        text: `${spacer}${item.str}`,
        fontSize,
        fontFamily: style?.fontFamily ?? item.fontName,
        x: x ?? undefined,
        width: Number(item.width) || 0,
      });

      if (y !== null) lastY = y;
      if (x !== null) lastX = x;
      lastWidth = Number(item.width) || 0;
      if (item.hasEOL) {
        pageLines.push(currentLine);
        currentLine = [];
        lastY = null;
        lastX = null;
        lastWidth = 0;
      }
    }

    if (currentLine.length > 0) pageLines.push(currentLine);
    rawPages.push(pageLines.map((line) => line.map((run) => run.text).join('')).join('\n'));

    const operatorList = await page.getOperatorList();
    const images: ExtractedPdfPage['images'] = [];
    for (let index = 0; index < operatorList.fnArray.length; index++) {
      const operator = operatorList.fnArray[index];
      const args = operatorList.argsArray[index] as unknown[];
      if (operator === pdfjsLib.OPS.paintImageXObject) {
        const width = Number(args?.[1]);
        const height = Number(args?.[2]);
        if (width > 0 && height > 0) images.push({ width, height });
      } else if (operator === pdfjsLib.OPS.paintInlineImageXObject) {
        const image = args?.[0] as { width?: number; height?: number } | undefined;
        if (image?.width && image?.height) {
          images.push({ width: image.width, height: image.height });
        }
      }
    }
    extractedPages.push({ lines: layoutPdfPage(pageLines, pageWidth), images });
  }

  onProgress(0.93, 'Cleaning up Markdown');
  const rawText = rawPages.join('\n\n');
  const { markdown: parsedMarkdown, repeatedArtifactsRemoved } =
    extractedPdfPagesToMarkdown(extractedPages);
  const hasExtractableText = rawPages.some((text) => text.trim().length > 0);
  const imageCount = extractedPages.reduce((count, page) => count + page.images.length, 0);
  const warning = hasExtractableText
    ? undefined
    : 'No selectable text was found. This looks like a scanned PDF: its images are omitted. Run OCR to read the text on this device.';
  const markdown = parsedMarkdown || (warning ? `> ${warning}` : '');

  onProgress(0.97, 'Counting tokens');
  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'pdf',
    pageOrSectionLabel: `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`,
    markdown,
    warning,
    needsOcr: !hasExtractableText,
    metrics: computeTokenMetrics(rawText, markdown, {
      pdfOverheadTokens: pageCount * PDF_PAGE_OVERHEAD_TOKENS,
      imageTokensSaved: imageCount * IMAGE_TOKEN_ESTIMATE,
      imageCount,
      repeatedArtifactsRemoved,
    }),
  };
}
