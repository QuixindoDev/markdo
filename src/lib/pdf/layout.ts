import type { PdfTextRun } from '../markdownOptimizer';

interface Segment {
  runs: PdfTextRun[];
  x0: number;
  x1: number;
}

type Row = Segment[];

function median(values: number[]): number {
  const sorted = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const segmentText = (segment: Segment) =>
  segment.runs.map((run) => run.text).join('').replace(/\s+/g, ' ').trim();

/** Splits a line into segments wherever the horizontal gap is wider than a normal word space. */
function splitSegments(runs: PdfTextRun[], gapThreshold: number): Segment[] {
  const segments: Segment[] = [];
  let current: Segment | null = null;
  for (const run of runs) {
    const x = run.x as number;
    const width = run.width as number;
    if (!run.text.trim()) {
      // PDF.js fills a wide gap with one blank item; a wide one marks a cell/column break.
      if (current && width > gapThreshold) {
        segments.push(current);
        current = null;
      } else if (current) {
        current.runs.push(run);
        current.x1 = Math.max(current.x1, x + width);
      }
      continue;
    }
    if (current && x - current.x1 > gapThreshold) {
      segments.push(current);
      current = null;
    }
    if (!current) current = { runs: [], x0: x, x1: x + width };
    current.runs.push(run);
    current.x1 = Math.max(current.x1, x + width);
  }
  if (current) segments.push(current);
  return segments.filter((segment) => segmentText(segment).length > 0);
}

/** Finds the x position that separates two text columns, or null for single-column pages. */
function findGutter(rows: Row[], pageWidth: number): number | null {
  if (rows.length < 8 || pageWidth <= 0) return null;
  const step = pageWidth / 200;
  let best: { x: number; crossing: number } | null = null;
  for (let x = pageWidth * 0.3; x <= pageWidth * 0.7; x += step) {
    const crossing = rows.filter((row) => row.some((s) => s.x0 < x && s.x1 > x)).length;
    const closer = best && Math.abs(x - pageWidth / 2) < Math.abs(best.x - pageWidth / 2);
    if (!best || crossing < best.crossing || (crossing === best.crossing && closer)) {
      best = { x, crossing };
    }
  }
  if (!best || best.crossing / rows.length > 0.1) return null;

  const longOn = (side: 'left' | 'right') =>
    rows.filter((row) =>
      row.some((s) =>
        side === 'left'
          ? s.x1 <= best!.x && s.x1 - s.x0 > pageWidth * 0.2
          : s.x0 >= best!.x && s.x1 - s.x0 > pageWidth * 0.2
      )
    ).length;
  const left = longOn('left');
  const right = longOn('right');
  const needed = Math.max(4, rows.length * 0.25);
  return left >= needed && right >= needed ? best.x : null;
}

/** Reading order for two-column pages: full-width rows split the page into left/right blocks. */
function orderColumns(rows: Row[], gutter: number): Row[] {
  const ordered: Row[] = [];
  let left: Row[] = [];
  let right: Row[] = [];
  const flush = () => {
    ordered.push(...left, ...right);
    left = [];
    right = [];
  };
  for (const row of rows) {
    if (row.some((s) => s.x0 < gutter && s.x1 > gutter)) {
      flush();
      ordered.push(row);
      continue;
    }
    const l = row.filter((s) => s.x1 <= gutter);
    const r = row.filter((s) => s.x0 >= gutter);
    if (l.length) left.push(l);
    if (r.length) right.push(r);
  }
  flush();
  return ordered;
}

function sameColumns(a: Row, b: Row, tolerance: number): boolean {
  return (
    a.length === b.length &&
    a.every(
      (s, i) => Math.abs(s.x0 - b[i].x0) <= tolerance || Math.abs(s.x1 - b[i].x1) <= tolerance
    )
  );
}

function tableToMarkdown(rows: Row[]): string {
  const cells = rows.map((row) => row.map((s) => segmentText(s).replace(/\|/g, '\\|')));
  const divider = `| ${cells[0].map(() => '---').join(' | ')} |`;
  const lines = cells.map((row) => `| ${row.join(' | ')} |`);
  return [lines[0], divider, ...lines.slice(1)].join('\n');
}

function flatten(row: Row): PdfTextRun[] {
  return row.flatMap((segment, index) =>
    index === 0
      ? segment.runs
      : [{ ...segment.runs[0], text: ' ', width: 0 }, ...segment.runs]
  );
}

/**
 * Reorders two-column pages into reading order and turns aligned multi-cell
 * rows into Markdown tables. Lines without position data pass through unchanged.
 */
export function layoutPdfPage(lines: PdfTextRun[][], pageWidth: number): PdfTextRun[][] {
  const positioned = lines.every((line) =>
    line.every((run) => Number.isFinite(run.x) && Number.isFinite(run.width))
  );
  if (!positioned || lines.length === 0) return lines;

  const fontSize = median(lines.flatMap((line) => line.map((run) => run.fontSize)));
  const gapThreshold = Math.max(9, fontSize * 1.2);
  let rows = lines.map((line) => splitSegments(line, gapThreshold)).filter((r) => r.length > 0);

  const gutter = findGutter(rows, pageWidth);
  if (gutter !== null) rows = orderColumns(rows, gutter);

  const tolerance = Math.max(8, fontSize);
  const out: PdfTextRun[][] = [];
  for (let i = 0; i < rows.length; ) {
    if (rows[i].length >= 2) {
      let j = i + 1;
      while (j < rows.length && sameColumns(rows[i], rows[j], tolerance)) j++;
      if (j - i >= 2) {
        out.push([
          { text: tableToMarkdown(rows.slice(i, j)), fontSize, fontFamily: 'sans-serif', markdown: true },
        ]);
        i = j;
        continue;
      }
    }
    out.push(flatten(rows[i]));
    i++;
  }
  return out;
}
