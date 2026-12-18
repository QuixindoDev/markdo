import { describe, expect, it } from 'vitest';
import { convertPastedContent } from '../converters';
import {
  extractedPdfPagesToMarkdown,
  extractedTextToMarkdown,
  optimizeMarkdown,
} from '../markdownOptimizer';
import { loadSampleDocument } from '../sampleDoc';
import { formatContextShare } from '../presets';
import { computeTokenMetrics } from '../tokens';

describe('markdownOptimizer', () => {
  it('strips repeated running headers, page footers, and rejoins hyphenated wraps', () => {
    const raw = [
      'ACME CORP INTERNAL',
      '1.1 Hybrid Search',
      'Combines lexi-',
      'cal and dense retrieval.',
      'Page 1 of 4',
      'ACME CORP INTERNAL',
      'More details here.',
      'Page 2 of 4',
      'ACME CORP INTERNAL',
      'Final section.',
      'Page 3 of 4',
    ].join('\n');

    const cleaned = optimizeMarkdown(raw, { pdf: true });
    expect(cleaned).not.toContain('ACME CORP INTERNAL');
    expect(cleaned).not.toContain('Page 1 of 4');
    expect(cleaned).toContain('lexical and dense retrieval.');
  });

  it('promotes numbered headings and normalizes bullets in extracted PDF text', () => {
    const md = extractedTextToMarkdown([
      '2.1 Hybrid Retrieval Pipeline\n• First bullet\n• Second bullet',
    ]);
    expect(md).toContain('## 2.1 Hybrid Retrieval Pipeline');
    expect(md).toContain('- First bullet');
    expect(md).toContain('- Second bullet');
  });

  it('uses PDF font hierarchy, unwraps prose, and fences monospace runs', () => {
    const { markdown } = extractedPdfPagesToMarkdown([
      {
        lines: [
          [{ text: 'Document title', fontSize: 20, fontFamily: 'sans-serif' }],
          [{ text: 'Section heading', fontSize: 15, fontFamily: 'sans-serif' }],
          [{ text: 'This paragraph', fontSize: 12, fontFamily: 'sans-serif' }],
          [{ text: 'continues on a lowercase line.', fontSize: 12, fontFamily: 'sans-serif' }],
          [{ text: '• First item', fontSize: 12, fontFamily: 'sans-serif' }],
          [{ text: 'const answer = 42;', fontSize: 12, fontFamily: 'monospace' }],
        ],
        images: [],
      },
    ]);

    expect(markdown).toContain('# Document title');
    expect(markdown).toContain('## Section heading');
    expect(markdown).toContain('This paragraph continues on a lowercase line.');
    expect(markdown).toContain('- First item');
    expect(markdown).toContain('```\nconst answer = 42;\n```');
  });

  it('inserts image placeholders and removes repeated page-boundary text', () => {
    const { markdown, repeatedArtifactsRemoved } = extractedPdfPagesToMarkdown([
      {
        lines: [
          [{ text: 'Repeated report header', fontSize: 12, fontFamily: 'sans-serif' }],
          [{ text: 'Page one content.', fontSize: 12, fontFamily: 'sans-serif' }],
        ],
        images: [{ width: 640, height: 480 }],
      },
      {
        lines: [
          [{ text: 'Repeated report header', fontSize: 12, fontFamily: 'sans-serif' }],
          [{ text: 'Page two content.', fontSize: 12, fontFamily: 'sans-serif' }],
        ],
        images: [],
      },
    ]);

    expect(markdown).not.toContain('Repeated report header');
    expect(markdown).toContain('> [Image omitted — Page 1 (640×480)]');
    expect(repeatedArtifactsRemoved).toBe(2);
  });

  it('unwraps lowercase continuations without discarding standalone content numbers', () => {
    expect(optimizeMarkdown('A sentence without punctuation\ncontinues here\n12', { pdf: true })).toBe(
      'A sentence without punctuation continues here\n12\n'
    );
  });

  it('never drops or merges lines of plain data (CSV, JSON, lists)', () => {
    const csv = 'name,status\nana,done\nrui,done\n';
    expect(optimizeMarkdown(csv)).toBe(csv);
    const json = '[\n  {\n    "ok": true\n  },\n  {\n    "ok": true\n  },\n  {\n    "ok": true\n  }\n]\n';
    expect(optimizeMarkdown(json)).toBe(json);
    const nested = '- one\n  - two\n  - same\n  - same\n  - same\n';
    expect(optimizeMarkdown(nested)).toBe(nested);
  });

  it('strips standalone page numbers from PDF page boundaries', () => {
    const { markdown } = extractedPdfPagesToMarkdown([
      {
        lines: [
          [{ text: 'First page content.', fontSize: 12, fontFamily: 'sans-serif' }],
          [{ text: '1', fontSize: 8, fontFamily: 'sans-serif' }],
        ],
        images: [],
      },
      {
        lines: [
          [{ text: 'Second page content.', fontSize: 12, fontFamily: 'sans-serif' }],
          [{ text: '2', fontSize: 8, fontFamily: 'sans-serif' }],
        ],
        images: [],
      },
    ]);

    expect(markdown).not.toMatch(/(?:^|\n)[12](?:\n|$)/);
  });
});

describe('tokens & sampleDoc', () => {
  it('computes realistic token savings for the sample PDF document', async () => {
    const sample = await loadSampleDocument();
    expect(sample.metrics.originalTokens).toBeGreaterThan(sample.metrics.cleanTokens);
    expect(sample.metrics.savedTokens).toBeGreaterThan(0);
    expect(sample.metrics.savedPercent).toBeGreaterThanOrEqual(50);
  });

  it('handles pasted HTML and plain text cleanly', async () => {
    const res = await convertPastedContent({
      html: '<h1>Title</h1><p>Hello   <strong>world</strong></p><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>',
    });
    expect(res.markdown).toContain('# Title');
    expect(res.markdown).toContain('**world**');
    expect(res.markdown).toContain('| A | B |');
  });

  it('formats context window share accurately', () => {
    expect(formatContextShare(4800, 200_000)).toBe('2.4%');
    expect(formatContextShare(50, 1_000_000)).toBe('<0.1%');
    expect(computeTokenMetrics('', '').savedPercent).toBe(0);
  });

  it('includes PDF page overhead and omitted-image estimates in direct upload cost', () => {
    const metrics = computeTokenMetrics('Raw PDF text', '# Clean text', {
      pdfOverheadTokens: 2400,
      imageTokensSaved: 1200,
      imageCount: 1,
      repeatedArtifactsRemoved: 2,
    });

    expect(metrics.originalTokens).toBe(
      computeTokenMetrics('Raw PDF text', '# Clean text').originalTokens + 3600
    );
    expect(metrics.pdfOverheadTokens).toBe(2400);
    expect(metrics.imageTokensSaved).toBe(1200);
    expect(metrics.imageCount).toBe(1);
    expect(metrics.repeatedArtifactsRemoved).toBe(2);
  });
});

describe('convertFile progress', () => {
  it('reports increasing progress and returns the result', async () => {
    const { convertFile } = await import('../converters');
    const steps: number[] = [];
    const result = await convertFile(new File(['a\nb\n'], 'notes.txt'), { onProgress: (fraction) => steps.push(fraction) }
    );
    expect(result.markdown).toBe('a\nb\n');
    expect(steps.length).toBeGreaterThan(1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(Math.max(...steps)).toBeLessThanOrEqual(1);
  });
});
