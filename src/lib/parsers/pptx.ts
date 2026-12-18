import { optimizeMarkdown } from '../markdownOptimizer';
import { computeTokenMetrics } from '../tokens';
import { toOutputFileName } from '../format';
import {
  IMAGE_TOKEN_ESTIMATE,
  throwIfCancelled,
  yieldToUi,
  type ConversionResult,
  type ConvertContext,
} from '../types';
import { naturalPartOrder, relsPathFor, resolvePartPath } from './zipUtils';

type Block =
  | { kind: 'title' | 'text'; lines: string[] }
  | { kind: 'table'; markdown: string }
  | { kind: 'image' };

const IGNORED_PLACEHOLDERS = new Set(['sldNum', 'dt', 'ftr', 'hdr']);

const paragraphText = (p: Element) =>
  Array.from(p.getElementsByTagName('a:t'))
    .map((node) => node.textContent ?? '')
    .join('')
    .trim();

const paragraphsOf = (el: Element) =>
  Array.from(el.getElementsByTagName('a:p')).map(paragraphText).filter(Boolean);

function tableToMarkdown(table: Element): string {
  const rows = Array.from(table.getElementsByTagName('a:tr')).map((tr) =>
    Array.from(tr.getElementsByTagName('a:tc')).map((tc) =>
      paragraphsOf(tc).join(' ').replace(/\|/g, '\\|')
    )
  );
  const columns = Math.max(0, ...rows.map((r) => r.length));
  if (rows.length === 0 || columns === 0) return '';
  const pad = (r: string[]) => `| ${[...r, ...Array(columns - r.length).fill('')].join(' | ')} |`;
  return [pad(rows[0]), `| ${Array(columns).fill('---').join(' | ')} |`, ...rows.slice(1).map(pad)].join('\n');
}

function collectBlocks(node: Element, blocks: Block[]): void {
  for (const child of Array.from(node.children)) {
    switch (child.nodeName) {
      case 'p:sp': {
        const type = child.getElementsByTagName('p:ph')[0]?.getAttribute('type') ?? '';
        if (IGNORED_PLACEHOLDERS.has(type)) break;
        const lines = paragraphsOf(child);
        if (lines.length === 0) break;
        blocks.push({ kind: type === 'title' || type === 'ctrTitle' ? 'title' : 'text', lines });
        break;
      }
      case 'p:graphicFrame': {
        const table = child.getElementsByTagName('a:tbl')[0];
        if (table) {
          const markdown = tableToMarkdown(table);
          if (markdown) blocks.push({ kind: 'table', markdown });
        } else if (child.getElementsByTagName('c:chart').length > 0) {
          blocks.push({ kind: 'image' });
        }
        break;
      }
      case 'p:pic':
        blocks.push({ kind: 'image' });
        break;
      case 'p:grpSp':
        collectBlocks(child, blocks);
        break;
    }
  }
}

function notesText(xml: string, parser: DOMParser): string {
  const doc = parser.parseFromString(xml, 'application/xml');
  return Array.from(doc.getElementsByTagName('p:sp'))
    .filter((sp) => sp.getElementsByTagName('p:ph')[0]?.getAttribute('type') === 'body')
    .flatMap(paragraphsOf)
    .join(' ');
}

async function orderedSlidePaths(zip: import('jszip'), parser: DOMParser): Promise<string[]> {
  const found = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort(naturalPartOrder);
  const presentation = zip.files['ppt/presentation.xml'];
  const rels = zip.files['ppt/_rels/presentation.xml.rels'];
  if (!presentation || !rels) return found;

  const targets = new Map<string, string>();
  const relsDoc = parser.parseFromString(await rels.async('text'), 'application/xml');
  for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
    targets.set(
      rel.getAttribute('Id') ?? '',
      resolvePartPath('ppt/presentation.xml', rel.getAttribute('Target') ?? '')
    );
  }
  const presDoc = parser.parseFromString(await presentation.async('text'), 'application/xml');
  const ordered = Array.from(presDoc.getElementsByTagName('p:sldId'))
    .map((id) => targets.get(id.getAttribute('r:id') ?? '') ?? '')
    .filter((path) => zip.files[path]);
  return ordered.length > 0 ? ordered : found;
}

export async function parsePptx(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  { onProgress, signal }: ConvertContext
): Promise<ConversionResult> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();
  const slidePaths = await orderedSlidePaths(zip, parser);

  if (slidePaths.length === 0) {
    throw new Error('No slides found in PPTX archive.');
  }

  const rawSlideXml: string[] = [];
  const sections: string[] = [];
  let imageCount = 0;

  for (let idx = 0; idx < slidePaths.length; idx++) {
    throwIfCancelled(signal);
    onProgress(0.15 + 0.7 * (idx / slidePaths.length), `Reading slide ${idx + 1} of ${slidePaths.length}`);
    await yieldToUi();
    const slidePath = slidePaths[idx];
    const slideXml = await zip.files[slidePath].async('text');
    rawSlideXml.push(slideXml);

    const doc = parser.parseFromString(slideXml, 'application/xml');
    const tree = doc.getElementsByTagName('p:spTree')[0];
    const blocks: Block[] = [];
    if (tree) collectBlocks(tree, blocks);

    let notes = '';
    const relsFile = zip.files[relsPathFor(slidePath)];
    if (relsFile) {
      const relsDoc = parser.parseFromString(await relsFile.async('text'), 'application/xml');
      const notesRel = Array.from(relsDoc.getElementsByTagName('Relationship')).find((rel) =>
        (rel.getAttribute('Type') ?? '').endsWith('/notesSlide')
      );
      const notesPath = notesRel
        ? resolvePartPath(slidePath, notesRel.getAttribute('Target') ?? '')
        : '';
      if (notesPath && zip.files[notesPath]) {
        notes = notesText(await zip.files[notesPath].async('text'), parser);
      }
    }

    const titleBlock = blocks.find((b) => b.kind === 'title') as
      | { kind: 'title'; lines: string[] }
      | undefined;
    const firstText = blocks.find((b) => b.kind === 'text') as
      | { kind: 'text'; lines: string[] }
      | undefined;
    const title = titleBlock ? titleBlock.lines.join(' ') : (firstText?.lines[0] ?? '');
    const bodyBlocks = blocks.filter((b) => b !== titleBlock);

    const parts: string[] = [];
    let slideImages = 0;
    for (const block of bodyBlocks) {
      if (block.kind === 'text') {
        const lines = block === firstText && !titleBlock ? block.lines.slice(1) : block.lines;
        if (lines.length) parts.push(lines.map((line) => `- ${line}`).join('\n'));
      } else if (block.kind === 'table') {
        parts.push(block.markdown);
      } else {
        slideImages += 1;
      }
    }
    if (slideImages > 0) {
      imageCount += slideImages;
      parts.push(`> [${slideImages === 1 ? 'Image' : `${slideImages} images`} omitted — Slide ${idx + 1}]`);
    }
    if (notes) parts.push(`Speaker notes: ${notes}`);

    if (!title && parts.length === 0) continue;
    sections.push([`## Slide ${idx + 1}${title ? `: ${title}` : ''}`, ...parts].join('\n\n'));
  }

  onProgress(0.9, 'Cleaning up Markdown');
  const markdown = optimizeMarkdown(sections.join('\n\n'));

  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'pptx',
    pageOrSectionLabel: `${slidePaths.length} ${slidePaths.length === 1 ? 'slide' : 'slides'}`,
    markdown,
    metrics: computeTokenMetrics(rawSlideXml.join('\n'), markdown, {
      imageCount,
      imageTokensSaved: imageCount * IMAGE_TOKEN_ESTIMATE,
    }),
  };
}
