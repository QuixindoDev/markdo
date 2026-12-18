/** Minimal RFC 4180 parser. The delimiter is guessed from the first line. */
export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = [',', ';', '\t']
    .map((d) => ({ d, count: firstLine.split(d).length - 1 }))
    .sort((a, b) => b.count - a.count)[0];
  const sep = delimiter.count > 0 ? delimiter.d : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Returns a Markdown table, or null when the text does not look like tabular data. */
export function csvToMarkdown(text: string): string | null {
  const rows = parseCsv(text);
  const columns = Math.max(0, ...rows.map((r) => r.length));
  if (rows.length === 0 || columns < 2) return null;
  const pad = (r: string[]) =>
    `| ${[...r, ...Array(columns - r.length).fill('')]
      .map((c) => c.replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|'))
      .join(' | ')} |`;
  return `${[pad(rows[0]), `| ${Array(columns).fill('---').join(' | ')} |`, ...rows.slice(1).map(pad)].join('\n')}\n`;
}
