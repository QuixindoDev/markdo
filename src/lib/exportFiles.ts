import type { ConversionResult } from './types';

function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadMarkdown(fileName: string, markdown: string): void {
  triggerDownload(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }), fileName);
}

/** File names for a zip: unsafe characters removed, duplicates numbered. */
export function zipEntryNames(fileNames: string[]): string[] {
  const used = new Set<string>();
  return fileNames.map((name) => {
    const safe = name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'document.md';
    const dot = safe.lastIndexOf('.');
    const stem = dot > 0 ? safe.slice(0, dot) : safe;
    const ext = dot > 0 ? safe.slice(dot) : '';
    let candidate = safe;
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem}-${n}${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

export async function downloadZip(results: ConversionResult[]): Promise<void> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const names = zipEntryNames(results.map((r) => r.fileName));
  results.forEach((r, i) => zip.file(names[i], r.markdown));
  triggerDownload(await zip.generateAsync({ type: 'blob' }), 'markdo-export.zip');
}
