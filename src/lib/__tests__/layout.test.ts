import { describe, expect, it } from 'vitest';
import { extractedPdfPagesToMarkdown, type PdfTextRun } from '../markdownOptimizer';
import { layoutPdfPage } from '../pdf/layout';

const run = (text: string, x: number, width: number): PdfTextRun => ({
  text,
  x,
  width,
  fontSize: 10,
  fontFamily: 'sans-serif',
});

describe('layoutPdfPage', () => {
  it('turns aligned multi-cell rows into a Markdown table', () => {
    const lines = [
      [run('Intro paragraph.', 50, 80)],
      [run('Region', 50, 35), run(' ', 85, 100), run('Revenue', 185, 40)],
      [run('Luanda', 50, 35), run(' ', 85, 100), run('1200', 185, 25)],
      [run('Huambo', 50, 38), run(' ', 88, 97), run('450', 185, 18)],
      [run('Closing line.', 50, 60)],
    ];
    const { markdown } = extractedPdfPagesToMarkdown([{ lines: layoutPdfPage(lines, 500), images: [] }]);
    expect(markdown).toContain('| Region | Revenue |');
    expect(markdown).toContain('| --- | --- |');
    expect(markdown).toContain('| Huambo | 450 |');
    expect(markdown).toContain('Closing line.');
  });

  it('reads two-column pages left column first, keeping full-width lines in place', () => {
    const lines = [[run('Wide title across the page', 50, 400)]];
    for (let i = 0; i < 10; i++) {
      lines.push([run(`left ${i}`, 50, 200), run(' ', 250, 20), run(`right ${i}`, 270, 200)]);
    }
    const out = layoutPdfPage(lines, 520).map((l) => l.map((r) => r.text).join('').trim());
    expect(out[0]).toBe('Wide title across the page');
    expect(out.slice(1, 11)).toEqual(Array.from({ length: 10 }, (_, i) => `left ${i}`));
    expect(out.slice(11)).toEqual(Array.from({ length: 10 }, (_, i) => `right ${i}`));
  });

  it('leaves single-column prose and position-less lines untouched', () => {
    const prose = Array.from({ length: 10 }, (_, i) => [run(`Line ${i} of ordinary prose here`, 50, 400)]);
    expect(layoutPdfPage(prose, 520)).toHaveLength(10);
    const bare = [[{ text: 'no position', fontSize: 10, fontFamily: 'x' }]];
    expect(layoutPdfPage(bare, 520)).toBe(bare);
  });

  it('does not treat a single multi-cell row as a table', () => {
    const lines = [[run('Chapter 1', 50, 50), run(' ', 100, 200), run('5', 300, 6)]];
    const out = layoutPdfPage(lines, 520);
    expect(out[0].some((r) => r.markdown)).toBe(false);
  });
});
