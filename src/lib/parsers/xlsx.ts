import { optimizeMarkdown } from '../markdownOptimizer';
import { computeTokenMetrics } from '../tokens';
import { toOutputFileName } from '../format';
import {
  throwIfCancelled,
  yieldToUi,
  type ConversionResult,
  type ConvertContext,
} from '../types';
import { naturalPartOrder, resolvePartPath } from './zipUtils';

function colLettersToIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, '').toUpperCase();
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function isDateFormatCode(code: string): boolean {
  const stripped = code.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
  return /[dmyhs]/i.test(stripped) && !/^\s*(general|0|#)/i.test(stripped);
}

/** Cell style index -> whether numbers in that style are dates. */
function dateStyles(stylesXml: string | null, parser: DOMParser): Set<number> {
  const result = new Set<number>();
  if (!stylesXml) return result;
  const doc = parser.parseFromString(stylesXml, 'application/xml');
  const custom = new Map<number, string>();
  for (const fmt of Array.from(doc.getElementsByTagName('numFmt'))) {
    custom.set(Number(fmt.getAttribute('numFmtId')), fmt.getAttribute('formatCode') ?? '');
  }
  const cellXfs = doc.getElementsByTagName('cellXfs')[0];
  const xfs = cellXfs ? Array.from(cellXfs.getElementsByTagName('xf')) : [];
  xfs.forEach((xf, index) => {
    const id = Number(xf.getAttribute('numFmtId'));
    if (BUILTIN_DATE_FORMATS.has(id) || (custom.has(id) && isDateFormatCode(custom.get(id)!))) {
      result.add(index);
    }
  });
  return result;
}

export function excelSerialToIso(serial: number, date1904 = false): string {
  const epoch = Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30);
  const date = new Date(epoch + Math.round(serial * 86_400_000));
  const iso = date.toISOString();
  return serial % 1 === 0 ? iso.slice(0, 10) : iso.slice(0, 16).replace('T', ' ');
}

export async function parseXlsx(
  buffer: ArrayBuffer,
  fileName: string,
  fileSizeBytes: number,
  { onProgress, signal }: ConvertContext
): Promise<ConversionResult> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();
  const read = async (path: string) => (zip.files[path] ? zip.files[path].async('text') : null);

  const sharedStrings: string[] = [];
  const sharedXml = await read('xl/sharedStrings.xml');
  if (sharedXml) {
    const sharedDoc = parser.parseFromString(sharedXml, 'application/xml');
    for (const si of Array.from(sharedDoc.getElementsByTagName('si'))) {
      sharedStrings.push(
        Array.from(si.getElementsByTagName('t'))
          .map((t) => t.textContent ?? '')
          .join('')
      );
    }
  }
  const isDateStyle = dateStyles(await read('xl/styles.xml'), parser);

  // Sheets in workbook order, resolved through relationships (file numbers can differ).
  const sheets: Array<{ path: string; name: string }> = [];
  let date1904 = false;
  const workbookXml = await read('xl/workbook.xml');
  const relsXml = await read('xl/_rels/workbook.xml.rels');
  if (workbookXml && relsXml) {
    const targets = new Map<string, string>();
    const relsDoc = parser.parseFromString(relsXml, 'application/xml');
    for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
      targets.set(
        rel.getAttribute('Id') ?? '',
        resolvePartPath('xl/workbook.xml', rel.getAttribute('Target') ?? '')
      );
    }
    const wbDoc = parser.parseFromString(workbookXml, 'application/xml');
    date1904 = wbDoc.getElementsByTagName('workbookPr')[0]?.getAttribute('date1904') === '1';
    for (const sheet of Array.from(wbDoc.getElementsByTagName('sheet'))) {
      const path = targets.get(sheet.getAttribute('r:id') ?? '') ?? '';
      if (zip.files[path]) {
        sheets.push({ path, name: sheet.getAttribute('name') ?? `Sheet ${sheets.length + 1}` });
      }
    }
  }
  if (sheets.length === 0) {
    Object.keys(zip.files)
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
      .sort(naturalPartOrder)
      .forEach((path, i) => sheets.push({ path, name: `Sheet ${i + 1}` }));
  }
  if (sheets.length === 0) {
    throw new Error('No worksheets found in XLSX archive.');
  }

  const rawSheets: string[] = [];
  const mdSheets: string[] = [];

  for (let idx = 0; idx < sheets.length; idx++) {
    throwIfCancelled(signal);
    onProgress(0.15 + 0.7 * (idx / sheets.length), `Reading sheet ${idx + 1} of ${sheets.length}`);
    await yieldToUi();
    const xml = await zip.files[sheets[idx].path].async('text');
    rawSheets.push(xml);

    const doc = parser.parseFromString(xml, 'application/xml');
    const matrix: string[][] = [];

    for (const rowNode of Array.from(doc.getElementsByTagName('row'))) {
      const rowCells: string[] = [];
      for (const cell of Array.from(rowNode.getElementsByTagName('c'))) {
        const ref = cell.getAttribute('r') ?? '';
        const type = cell.getAttribute('t') ?? '';
        const colIdx = ref ? colLettersToIndex(ref) : rowCells.length;
        const raw = cell.getElementsByTagName('v')[0]?.textContent ?? '';

        let val: string;
        if (type === 's') {
          val = sharedStrings[Number(raw)] ?? '';
        } else if (type === 'inlineStr') {
          val = Array.from(cell.getElementsByTagName('t'))
            .map((t) => t.textContent ?? '')
            .join('');
        } else if (type === 'b') {
          val = raw === '1' ? 'TRUE' : 'FALSE';
        } else if (
          (type === '' || type === 'n') &&
          raw !== '' &&
          isDateStyle.has(Number(cell.getAttribute('s') ?? -1)) &&
          Number.isFinite(Number(raw))
        ) {
          val = excelSerialToIso(Number(raw), date1904);
        } else {
          val = raw;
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

    const divider = `| ${Array(colCount).fill('---').join(' | ')} |`;
    mdSheets.push(
      `## ${sheets[idx].name}\n\n${[padRow(matrix[0]), divider, ...matrix.slice(1).map(padRow)].join('\n')}`
    );
  }

  onProgress(0.9, 'Cleaning up Markdown');
  const markdown = optimizeMarkdown(mdSheets.join('\n\n'));
  return {
    fileName: toOutputFileName(fileName),
    fileSizeBytes,
    format: 'xlsx',
    pageOrSectionLabel: `${sheets.length} ${sheets.length === 1 ? 'sheet' : 'sheets'}`,
    markdown,
    metrics: computeTokenMetrics(rawSheets.join('\n'), markdown),
  };
}
