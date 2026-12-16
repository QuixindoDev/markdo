import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  extractedPdfPagesToMarkdown,
  htmlToOptimizedMarkdown,
  optimizeMarkdown,
  type ExtractedPdfPage,
  type PdfTextRun,
} from './markdownOptimizer';
import { computeTokenMetrics, type TokenMetrics } from './tokens';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type SupportedFormat = 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'html' | 'text' | 'clipboard';

export interface ConversionResult {
  fileName: string;
  fileSizeBytes: number;
  format: SupportedFormat;
  pageOrSectionLabel: string;
  markdown: string;
  metrics: TokenMetrics;
  warning?: string;
  isSample?: boolean;
}

/** Reports conversion progress as a 0..1 fraction plus a short label. */
export type ProgressHandler = (fraction: number, label: string) => void;

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB client-side safety guard
const PDF_PAGE_OVERHEAD_TOKENS = 1200;
const PDF_IMAGE_TOKEN_ESTIMATE = 1200;

function inferExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function toOutputFileName(inputName: string): string {
  const base = inputName.replace(/\.[^.]+$/, '') || 'converted-document';
  return `${base}.md`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function parsePdf(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  onProgress: ProgressHandler
): Promise<ConversionResult> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const rawPages: string[] = [];
  const extractedPages: ExtractedPdfPage[] = [];

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    onProgress(0.15 + 0.75 * ((pageNum - 1) / pageCount), `Reading page ${pageNum} of ${pageCount}`);
    await yieldToUi();
    const page = await pdf.getPage(pageNum);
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
      const gap =
        x !== null && lastX !== null
          ? x - (lastX + lastWidth)
          : 0;
      const spacer =
        previousRun &&
        gap > 1.5 &&
        !/\s$/.test(previousRun.text) &&
        !/^\s/.test(item.str)
          ? ' '
          : '';
      currentLine.push({
        text: `${spacer}${item.str}`,
        fontSize,
        fontFamily: style?.fontFamily ?? item.fontName,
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
    const pageText = pageLines.map((line) => line.map((run) => run.text).join('')).join('\n');
    rawPages.push(pageText);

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
    extractedPages.push({ lines: pageLines, images });
  }

  onProgress(0.95, 'Cleaning up Markdown');
  await yieldToUi();
  const rawText = rawPages.join('\n\n');
  const { markdown: parsedMarkdown, repeatedArtifactsRemoved } =
    extractedPdfPagesToMarkdown(extractedPages);
  const hasExtractableText = rawPages.some((text) => text.trim().length > 0);
  const imageCount = extractedPages.reduce((count, page) => count + page.images.length, 0);
  const warning = hasExtractableText
    ? undefined
    : 'No selectable text was found. This appears to be a scanned PDF; its images are omitted and only placeholders can be converted.';
  const markdown =
    parsedMarkdown ||
    (warning ? `> ${warning}` : '');

  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'pdf',
    pageOrSectionLabel: `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`,
    markdown,
    warning,
    metrics: computeTokenMetrics(rawText, markdown, {
      pdfOverheadTokens: pageCount * PDF_PAGE_OVERHEAD_TOKENS,
      imageTokensSaved: imageCount * PDF_IMAGE_TOKEN_ESTIMATE,
      imageCount,
      repeatedArtifactsRemoved,
    }),
  };
}

async function parseDocx(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  onProgress: ProgressHandler
): Promise<ConversionResult> {
  onProgress(0.3, 'Reading document structure');
  await yieldToUi();
  const [{ value: html }, { value: rawText }] = await Promise.all([
    mammoth.convertToHtml({ arrayBuffer: buffer }),
    mammoth.extractRawText({ arrayBuffer: buffer }),
  ]);

  onProgress(0.85, 'Cleaning up Markdown');
  await yieldToUi();
  const markdown = htmlToOptimizedMarkdown(html);
  const baselineText = html.length > rawText.length ? html : rawText;

  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'docx',
    pageOrSectionLabel: 'DOCX document',
    markdown,
    metrics: computeTokenMetrics(baselineText, markdown),
  };
}

function extractXmlSlideParagraphs(xmlText: string): string[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('a:p'));
  const lines: string[] = [];

  for (const p of paragraphs) {
    const runs = Array.from(p.getElementsByTagName('a:t'))
      .map((node) => node.textContent ?? '')
      .join('');
    const trimmed = runs.trim();
    if (trimmed) lines.push(trimmed);
  }

  return lines;
}

async function parsePptx(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  onProgress: ProgressHandler
): Promise<ConversionResult> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      const numB = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
      return numA - numB;
    });

  if (slidePaths.length === 0) {
    throw new Error('No slides found in PPTX archive.');
  }

  const rawSlideXml: string[] = [];
  const mdSections: string[] = [];

  for (let idx = 0; idx < slidePaths.length; idx++) {
    onProgress(0.15 + 0.7 * (idx / slidePaths.length), `Reading slide ${idx + 1} of ${slidePaths.length}`);
    await yieldToUi();
    const slideXml = await zip.files[slidePaths[idx]].async('text');
    rawSlideXml.push(slideXml);

    const lines = extractXmlSlideParagraphs(slideXml);
    if (lines.length === 0) continue;

    const [title, ...body] = lines;
    const bullets = body.map((line) => `- ${line}`).join('\n');
    mdSections.push(`## Slide ${idx + 1}: ${title}${bullets ? `\n\n${bullets}` : ''}`);
  }

  onProgress(0.9, 'Cleaning up Markdown');
  const markdown = optimizeMarkdown(mdSections.join('\n\n'));
  const rawBaseline = rawSlideXml.join('\n');

  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'pptx',
    pageOrSectionLabel: `${slidePaths.length} ${slidePaths.length === 1 ? 'slide' : 'slides'}`,
    markdown,
    metrics: computeTokenMetrics(rawBaseline, markdown),
  };
}

function colLettersToIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, '').toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

async function parseXlsx(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  onProgress: ProgressHandler
): Promise<ConversionResult> {
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  // Shared strings table
  const sharedStrings: string[] = [];
  const sharedFile = zip.files['xl/sharedStrings.xml'];
  if (sharedFile) {
    const sharedXml = await sharedFile.async('text');
    const sharedDoc = parser.parseFromString(sharedXml, 'application/xml');
    for (const si of Array.from(sharedDoc.getElementsByTagName('si'))) {
      const text = Array.from(si.getElementsByTagName('t'))
        .map((t) => t.textContent ?? '')
        .join('');
      sharedStrings.push(text);
    }
  }

  // Sheet names from workbook.xml
  const sheetNames: string[] = [];
  const sheetRelIds: string[] = [];
  const wbFile = zip.files['xl/workbook.xml'];
  if (wbFile) {
    const wbXml = await wbFile.async('text');
    const wbDoc = parser.parseFromString(wbXml, 'application/xml');
    for (const sheet of Array.from(wbDoc.getElementsByTagName('sheet'))) {
      sheetNames.push(sheet.getAttribute('name') ?? `Sheet ${sheetNames.length + 1}`);
      sheetRelIds.push(sheet.getAttribute('r:id') ?? '');
    }
  }

  const relTargets = new Map<string, string>();
  const relsFile = zip.files['xl/_rels/workbook.xml.rels'];
  if (relsFile) {
    const relsDoc = parser.parseFromString(await relsFile.async('text'), 'application/xml');
    for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
      const target = rel.getAttribute('Target') ?? '';
      relTargets.set(
        rel.getAttribute('Id') ?? '',
        target.startsWith('/') ? target.slice(1) : `xl/${target}`
      );
    }
  }
  const orderedSheets = sheetRelIds
    .map((id, i) => ({ path: relTargets.get(id) ?? '', name: sheetNames[i] }))
    .filter(({ path }) => Boolean(zip.files[path]));

  const fallbackPaths = Object.keys(zip.files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = Number(a.match(/sheet(\d+)\.xml/)?.[1] ?? 0);
      const numB = Number(b.match(/sheet(\d+)\.xml/)?.[1] ?? 0);
      return numA - numB;
    });
  const sheetPaths = orderedSheets.length
    ? orderedSheets.map(({ path }) => path)
    : fallbackPaths;
  const titles = orderedSheets.length ? orderedSheets.map(({ name }) => name) : sheetNames;

  if (sheetPaths.length === 0) {
    throw new Error('No worksheets found in XLSX archive.');
  }

  const rawSheets: string[] = [];
  const mdSheets: string[] = [];

  for (let idx = 0; idx < sheetPaths.length; idx++) {
    onProgress(0.15 + 0.7 * (idx / sheetPaths.length), `Reading sheet ${idx + 1} of ${sheetPaths.length}`);
    await yieldToUi();
    const xml = await zip.files[sheetPaths[idx]].async('text');
    rawSheets.push(xml);

    const doc = parser.parseFromString(xml, 'application/xml');
    const rowNodes = Array.from(doc.getElementsByTagName('row'));
    const matrix: string[][] = [];

    for (const rowNode of rowNodes) {
      const rowCells: string[] = [];
      for (const cell of Array.from(rowNode.getElementsByTagName('c'))) {
        const ref = cell.getAttribute('r') ?? '';
        const type = cell.getAttribute('t') ?? '';
        const colIdx = ref ? colLettersToIndex(ref) : rowCells.length;

        let val = '';
        if (type === 's') {
          const idxStr = cell.getElementsByTagName('v')[0]?.textContent ?? '';
          val = sharedStrings[Number(idxStr)] ?? '';
        } else if (type === 'inlineStr') {
          val = Array.from(cell.getElementsByTagName('t'))
            .map((t) => t.textContent ?? '')
            .join('');
        } else {
          val = cell.getElementsByTagName('v')[0]?.textContent ?? '';
        }

        while (rowCells.length <= colIdx) rowCells.push('');
        rowCells[colIdx] = val.replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
      }

      if (rowCells.some((c) => c !== '')) {
        matrix.push(rowCells);
      }
    }

    if (matrix.length === 0) continue;
    const colCount = Math.max(...matrix.map((r) => r.length));
    const padRow = (cells: string[]) => {
      const filled = [...cells];
      while (filled.length < colCount) filled.push('');
      return `| ${filled.join(' | ')} |`;
    };

    const title = titles[idx] ?? `Sheet ${idx + 1}`;
    const header = padRow(matrix[0]);
    const divider = `| ${Array(colCount).fill('---').join(' | ')} |`;
    const body = matrix.slice(1).map(padRow);
    mdSheets.push(`## ${title}\n\n${[header, divider, ...body].join('\n')}`);
  }

  onProgress(0.9, 'Cleaning up Markdown');
  const markdown = optimizeMarkdown(mdSheets.join('\n\n'));
  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'xlsx',
    pageOrSectionLabel: `${sheetPaths.length} ${sheetPaths.length === 1 ? 'sheet' : 'sheets'}`,
    markdown,
    metrics: computeTokenMetrics(rawSheets.join('\n'), markdown),
  };
}

export async function convertFile(
  file: File,
  onProgress: ProgressHandler = () => {}
): Promise<ConversionResult> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File exceeds the 50 MB client-side safety limit (${formatBytes(file.size)}).`);
  }

  const ext = inferExtension(file.name);
  onProgress(0.03, 'Reading file');
  const buffer = await file.arrayBuffer();
  onProgress(0.15, 'Parsing');

  switch (ext) {
    case 'pdf':
      return parsePdf(buffer, file.name, file.size, onProgress);
    case 'docx':
      return parseDocx(buffer, file.name, file.size, onProgress);
    case 'pptx':
      return parsePptx(buffer, file.name, file.size, onProgress);
    case 'xlsx':
      return parseXlsx(buffer, file.name, file.size, onProgress);
    case 'html':
    case 'htm': {
      onProgress(0.6, 'Cleaning up Markdown');
      const html = new TextDecoder().decode(buffer);
      const markdown = htmlToOptimizedMarkdown(html);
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
      const markdown = optimizeMarkdown(text);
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
        `Unsupported format ".${ext || 'unknown'}". Supported: .pdf, .docx, .pptx, .xlsx, .html, .md, .txt.`
      );
  }
}

export function convertPastedContent(payload: { html?: string; text?: string }): ConversionResult {
  const html = payload.html?.trim() ?? '';
  const text = payload.text?.trim() ?? '';

  if (!html && !text) {
    throw new Error('Clipboard has no readable text or HTML content.');
  }

  const hasRichMarkup = html.length > 0 && /<(h[1-6]|p|ul|ol|li|table|pre|code|blockquote|div)\b/i.test(html);
  const markdown = hasRichMarkup ? htmlToOptimizedMarkdown(html) : optimizeMarkdown(text);
  const baseline = hasRichMarkup ? html : text;
  const byteSize = new TextEncoder().encode(baseline).length;

  return {
    fileName: 'pasted-content.md',
    fileSizeBytes: byteSize,
    format: 'clipboard',
    pageOrSectionLabel: hasRichMarkup ? 'Clipboard HTML' : 'Clipboard text',
    markdown,
    metrics: computeTokenMetrics(baseline, markdown),
  };
}
