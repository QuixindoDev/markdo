import TurndownService from 'turndown';

const PAGE_ARTIFACT_PATTERNS = [
  /^\s*page\s+\d+(\s+of\s+\d+)?\s*$/i,
  /^\s*-\s*\d+\s*-\s*$/,
  /^\s*\d+\s*\/\s*\d+\s*$/,
  /^\s*confidential\s*[—|-].*$/i,
  /^\s*©\s*\d{4}.*all rights reserved\.?.*$/i,
];

function createTurndown(): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
  });

  td.addRule('cleanTable', {
    filter: 'table',
    replacement(_content, node) {
      const table = node as HTMLTableElement;
      const rows = Array.from(table.querySelectorAll('tr'));
      if (rows.length === 0) return '';

      const matrix = rows.map((row) =>
        Array.from(row.querySelectorAll('th, td')).map((cell) =>
          (cell.textContent ?? '').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|')
        )
      );

      const colCount = Math.max(...matrix.map((r) => r.length));
      if (colCount === 0) return '';

      const padRow = (cells: string[]) => {
        const filled = [...cells];
        while (filled.length < colCount) filled.push('');
        return `| ${filled.join(' | ')} |`;
      };

      const header = padRow(matrix[0]);
      const divider = `| ${Array(colCount).fill('---').join(' | ')} |`;
      const body = matrix.slice(1).map(padRow);

      return `\n\n${[header, divider, ...body].join('\n')}\n\n`;
    },
  });

  // Embedded images (e.g. base64 from Word) would cost far more tokens than the
  // document text, so they become short placeholders. Linked images stay as links.
  td.addRule('embeddedImage', {
    filter: (node) =>
      node.nodeName.toLowerCase() === 'img' &&
      (node.getAttribute('src') ?? '').startsWith('data:'),
    replacement: (_content, node) => {
      const alt = ((node as HTMLElement).getAttribute('alt') ?? '').replace(/\s+/g, ' ').trim();
      return alt ? `[Image omitted: ${alt}]` : '[Image omitted]';
    },
  });

  td.remove(['script', 'style', 'noscript']);
  td.addRule('stripSvg', {
    filter: (node) => node.nodeName.toLowerCase() === 'svg',
    replacement: () => '',
  });
  return td;
}

export interface OptimizeOptions {
  /** PDF only: drop running headers/footers and rebuild wrapped paragraphs. */
  pdf?: boolean;
}

export function htmlToOptimizedMarkdown(html: string): string {
  const td = createTurndown();
  const rawMd = td.turndown(html);
  return optimizeMarkdown(rawMd);
}

/**
 * Normalizes text or Markdown into token-lean Markdown:
 * - Strips zero-width characters, trailing whitespace and blank-line runs
 *
 * With `pdf: true`, also applies the lossy cleanup that only makes sense for
 * text extracted from page layouts: removes repeated headers/footers and page
 * numbers, and rejoins wrapped or hyphenated lines. Never enable it for text,
 * CSV, JSON or Office content, where repeated or lowercase lines are data.
 */
export function optimizeMarkdown(input: string, { pdf = false }: OptimizeOptions = {}): string {
  const cleaned = input
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ');

  const lines = cleaned.split('\n');

  // Identify short lines repeated >= 3 times (typical running headers/footers)
  const lineFreq = new Map<string, number>();
  for (const line of pdf ? lines : []) {
    const trimmed = line.trim();
    if (trimmed.length >= 4 && trimmed.length <= 100 && !trimmed.startsWith('|') && !trimmed.startsWith('#')) {
      lineFreq.set(trimmed, (lineFreq.get(trimmed) ?? 0) + 1);
    }
  }

  const filteredLines: string[] = [];
  let inCodeFence = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (/^```/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      filteredLines.push(rawLine.replace(/\s+$/, ''));
      continue;
    }

    if (inCodeFence) {
      filteredLines.push(rawLine.replace(/\s+$/, ''));
      continue;
    }

    if (pdf && trimmed.length > 0) {
      const isRepeatedArtifact = (lineFreq.get(trimmed) ?? 0) >= 3;
      const matchesPageNoise = PAGE_ARTIFACT_PATTERNS.some((re) => re.test(trimmed));
      if (isRepeatedArtifact || matchesPageNoise) {
        continue;
      }
    }

    // Collapse runs of 3+ spaces inside non-table, non-indented-code prose
    const isTableOrCode = trimmed.startsWith('|') || /^\s{4,}/.test(rawLine);
    const normalized = !pdf || isTableOrCode
      ? rawLine.replace(/\s+$/, '')
      : rawLine.replace(/[ \t]{2,}/g, ' ').replace(/\s+$/, '');

    filteredLines.push(normalized);
  }

  // Rejoin hyphenated PDF line breaks and collapse >2 consecutive blank lines
  const output: string[] = [];
  let blankCount = 0;

  for (let i = 0; i < filteredLines.length; i++) {
    const line = filteredLines[i];
    if (line.trim() === '') {
      blankCount += 1;
      if (blankCount <= 1) {
        output.push('');
      }
      continue;
    }

    blankCount = 0;

    if (!pdf) {
      output.push(line);
      continue;
    }

    // Fix word-wrap hyphenation when next line starts with a lowercase letter
    if (
      output.length > 0 &&
      /[a-zA-Z]-$/.test(output[output.length - 1]) &&
      /^[a-z]/.test(line.trim())
    ) {
      output[output.length - 1] = output[output.length - 1].slice(0, -1) + line.trim();
      continue;
    }

    const previousLine = output[output.length - 1]?.trim() ?? '';
    const isParagraphContinuation =
      previousLine.length > 0 &&
      !/[.!?]["')\]]?$/.test(previousLine) &&
      /^[a-z]/.test(line.trim()) &&
      !/^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```|\|)/.test(previousLine) &&
      !/^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```|\|)/.test(line.trim());
    if (isParagraphContinuation) {
      output[output.length - 1] = `${previousLine} ${line.trim()}`;
      continue;
    }

    output.push(line);
  }

  return output.join('\n').replace(/^\n+/, '').replace(/\n+$/, '') + '\n';
}

export interface PdfTextRun {
  text: string;
  fontSize: number;
  fontFamily: string;
  /** Horizontal start and width in PDF units, when known (used for layout). */
  x?: number;
  width?: number;
  /** The text is already formatted Markdown (e.g. a table) and must not be altered. */
  markdown?: boolean;
}

export interface PdfImageDimensions {
  width: number;
  height: number;
}

export interface ExtractedPdfPage {
  lines: PdfTextRun[][];
  images: PdfImageDimensions[];
}

export interface PdfMarkdownResult {
  markdown: string;
  repeatedArtifactsRemoved: number;
}

function isMonospaceFont(fontFamily: string): boolean {
  return /mono|courier|typewriter|consolas/i.test(fontFamily);
}

function joinPdfRuns(runs: PdfTextRun[]): string {
  return runs.map((run) => run.text).join('').trim();
}

function formatPdfLine(runs: PdfTextRun[], medianFontSize: number): string {
  const text = joinPdfRuns(runs);
  if (!text) return '';
  if (runs.length === 1 && runs[0].markdown) return `\n${text}\n`;

  const isCodeLine = runs.every((run) => isMonospaceFont(run.fontFamily));
  if (isCodeLine) return `\u0000CODE\u0000${text}`;

  const lineFontSizes = runs
    .map((run) => run.fontSize)
    .filter((size) => Number.isFinite(size) && size > 0)
    .sort((a, b) => a - b);
  const fontSize =
    lineFontSizes.length === 0
      ? 0
      : lineFontSizes.length % 2 === 0
        ? (lineFontSizes[lineFontSizes.length / 2 - 1] +
            lineFontSizes[lineFontSizes.length / 2]) /
          2
        : lineFontSizes[Math.floor(lineFontSizes.length / 2)];
  let formattedText = text;
  if (fontSize >= medianFontSize * 1.4) {
    formattedText = `# ${formattedText}`;
  } else if (fontSize >= medianFontSize * 1.15 && fontSize < medianFontSize * 1.4) {
    formattedText = `## ${formattedText}`;
  } else if (/^[•▪◦]\s*/.test(formattedText)) {
    formattedText = `- ${formattedText.replace(/^[•▪◦]\s*/, '')}`;
  }

  const codeRuns = runs.filter((run) => isMonospaceFont(run.fontFamily));
  if (codeRuns.length === 0) return formattedText;

  let remaining = formattedText;
  for (const run of codeRuns) {
    const runText = run.text.trim();
    if (!runText || !remaining.includes(runText)) continue;
    remaining = remaining.replace(
      runText,
      `\n\n\`\`\`\n${runText}\n\`\`\`\n\n`
    );
  }
  return remaining;
}

export function extractedPdfPagesToMarkdown(pages: ExtractedPdfPage[]): PdfMarkdownResult {
  const sizes = pages
    .flatMap((page) => page.lines.flatMap((line) => line.map((run) => run.fontSize)))
    .filter((size) => Number.isFinite(size) && size > 0)
    .sort((a, b) => a - b);
  const medianFontSize =
    sizes.length === 0
      ? 0
      : sizes.length % 2 === 0
        ? (sizes[sizes.length / 2 - 1] + sizes[sizes.length / 2]) / 2
        : sizes[Math.floor(sizes.length / 2)];

  const boundaryLineCounts = new Map<string, number>();
  const boundaryLines = pages.map((page) => {
    const nonEmptyLines = page.lines
      .map((line) => joinPdfRuns(line))
      .filter(Boolean);
    const boundaries = [
      ...nonEmptyLines.slice(0, 2),
      ...nonEmptyLines.slice(-2),
    ];
    const uniqueBoundaries = new Set(boundaries.map((line) => line.trim().toLowerCase()));
    for (const line of uniqueBoundaries) {
      boundaryLineCounts.set(line, (boundaryLineCounts.get(line) ?? 0) + 1);
    }
    return uniqueBoundaries;
  });
  const repeatedBoundaryLines = new Set(
    [...boundaryLineCounts]
      .filter(([, count]) => count >= 2)
      .map(([line]) => line)
  );

  let repeatedArtifactsRemoved = 0;
  const pageMarkdown = pages.map((page, pageIndex) => {
    const lines: string[] = [];
    let inCodeBlock = false;
    const boundarySet = boundaryLines[pageIndex];

    const nonEmptyLines = page.lines
      .map((runs) => ({ runs, text: joinPdfRuns(runs) }))
      .filter(({ text }) => text.length > 0);

    for (let lineIndex = 0; lineIndex < nonEmptyLines.length; lineIndex++) {
      const { runs, text } = nonEmptyLines[lineIndex];

      const normalized = text.trim().toLowerCase();
      if (boundarySet.has(normalized) && repeatedBoundaryLines.has(normalized)) {
        repeatedArtifactsRemoved += 1;
        continue;
      }
      if (
        (lineIndex < 2 || lineIndex >= nonEmptyLines.length - 2) &&
        /^\d{1,4}$/.test(text.trim())
      ) {
        continue;
      }

      const formatted = formatPdfLine(runs, medianFontSize);
      const isCodeLine = formatted.startsWith('\u0000CODE\u0000');
      if (isCodeLine && !inCodeBlock) {
        lines.push('```');
        inCodeBlock = true;
      } else if (!isCodeLine && inCodeBlock) {
        lines.push('```');
        inCodeBlock = false;
      }
      lines.push(isCodeLine ? formatted.slice('\u0000CODE\u0000'.length) : formatted);
    }

    if (inCodeBlock) lines.push('```');
    for (const image of page.images) {
      lines.push(
        `> [Image omitted — Page ${pageIndex + 1} (${Math.round(image.width)}×${Math.round(image.height)})]`
      );
    }
    return lines.join('\n');
  });

  const markdown = optimizeMarkdown(pageMarkdown.join('\n\n'), { pdf: true });
  return { markdown, repeatedArtifactsRemoved };
}

/**
 * Converts plain extracted PDF text lines into structured, token-lean Markdown
 * by detecting spaced headings, bullet lists, and repeated boilerplate.
 */
export function extractedTextToMarkdown(rawPages: string[]): string {
  const joined = rawPages.join('\n\n');
  const lines = joined.split('\n');

  const structured = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';

    // Collapse spaced-out PDF header lettering like "2 . 1  H y b r i d" if present
    const despaced = /^([A-Za-z0-9]\s){4,}[A-Za-z0-9]/.test(trimmed)
      ? trimmed.replace(/(?<=\S)\s(?=\S)/g, '')
      : trimmed;

    // Numbered section heading heuristic (e.g. "2.1 Hybrid Retrieval Pipeline")
    if (/^\d+\.\d+(\.\d+)?\s+[A-Z].{2,80}$/.test(despaced) && !despaced.endsWith('.')) {
      return `## ${despaced}`;
    }

    // Bullet normalization
    if (/^[•▪◦●‣]\s*/.test(despaced)) {
      return `- ${despaced.replace(/^[•▪◦●‣]\s*/, '')}`;
    }

    return despaced;
  });

  return optimizeMarkdown(structured.join('\n'), { pdf: true });
}
