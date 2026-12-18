import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parseDocx } from '../parsers/docx';

// Runs without a DOM: Word conversion only needs mammoth and turndown.
const fixture = () => {
  const bytes = readFileSync(join(process.cwd(), 'src/lib/__tests__/fixtures/img.docx'));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};

it('replaces embedded Word images with placeholders instead of base64', async () => {
  const result = await parseDocx(fixture(), 'img.docx', 1, { onProgress: () => {} });
  expect(result.markdown).toContain('[Image omitted]');
  expect(result.markdown).not.toContain('base64');
  expect(result.markdown).toContain('# Report');
  expect(result.metrics.imageCount).toBe(1);
  expect(result.metrics.imageTokensSaved).toBeGreaterThan(0);
});
