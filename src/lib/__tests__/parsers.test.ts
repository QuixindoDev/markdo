// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { convertFile } from '../converters';
import { zipEntryNames } from '../exportFiles';
import { csvToMarkdown } from '../parsers/csv';
import { parsePptx } from '../parsers/pptx';
import { excelSerialToIso, parseXlsx } from '../parsers/xlsx';

const fixturePath = (name: string) => join(process.cwd(), 'src/lib/__tests__/fixtures', name);

const fixture = (name: string) => {
  const bytes = readFileSync(fixturePath(name));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};
const ctx = { onProgress: () => {} };

describe('Office parsers', () => {
  it('reads PowerPoint titles, bullets, tables, images and speaker notes', async () => {
    const result = await parsePptx(fixture('rich.pptx'), 'rich.pptx', 1, ctx);
    expect(result.markdown).toContain('## Slide 1: Plan');
    expect(result.markdown).toContain('- first point');
    expect(result.markdown).toContain('Speaker notes: Say this out loud');
    expect(result.markdown).toContain('| k | v |');
    expect(result.markdown).toContain('| a | 1 |');
    expect(result.markdown).toContain('[Image omitted — Slide 2]');
    expect(result.metrics.imageCount).toBe(1);
  });

  it('reads Excel dates and booleans as readable values', async () => {
    const result = await parseXlsx(fixture('dates.xlsx'), 'dates.xlsx', 1, ctx);
    expect(result.markdown).toContain('## Sales');
    expect(result.markdown).toContain('| 2026-03-05 | 10.5 | TRUE |');
  });

  it('converts Excel serial numbers to ISO dates', () => {
    expect(excelSerialToIso(25569)).toBe('1970-01-01');
    expect(excelSerialToIso(25569.5)).toBe('1970-01-01 12:00');
    expect(excelSerialToIso(0, true)).toBe('1904-01-01');
  });
});

describe('CSV and files', () => {
  it('turns CSV into a table, handling quotes and semicolons', () => {
    const md = csvToMarkdown(readFileSync(fixturePath('data.csv'), 'utf8'));
    expect(md).toContain('| name | qty |');
    expect(md).toContain('| rui, jr | 3 |');
  });

  it('keeps single-column text as text', () => {
    expect(csvToMarkdown('just one column\nsecond line')).toBeNull();
  });

  it('numbers duplicate and unsafe zip entry names', () => {
    expect(zipEntryNames(['a.md', 'A.md', 'b/c.md', 'a.md'])).toEqual([
      'a.md',
      'A-2.md',
      'b-c.md',
      'a-3.md',
    ]);
  });

  it('explains how to handle unsupported and oversized files', async () => {
    await expect(convertFile(new File(['x'], 'archive.zip'))).rejects.toThrow('Unsupported format ".zip"');
    const big = new File([new Uint8Array(1)], 'huge.pdf');
    Object.defineProperty(big, 'size', { value: 60 * 1024 * 1024 });
    await expect(convertFile(big)).rejects.toThrow('over the 50 MB limit');
  });

  it('stops when cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(convertFile(new File(['a'], 'a.txt'), { signal: controller.signal })).rejects.toThrow(
      'cancelled'
    );
  });
});
