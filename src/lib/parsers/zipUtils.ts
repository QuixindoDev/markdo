/** Resolves a relationship target (e.g. "../notesSlides/n1.xml") against its source part. */
export function resolvePartPath(fromPart: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = fromPart.split('/').slice(0, -1);
  for (const segment of target.split('/')) {
    if (segment === '..') parts.pop();
    else if (segment && segment !== '.') parts.push(segment);
  }
  return parts.join('/');
}

export function relsPathFor(part: string): string {
  const index = part.lastIndexOf('/');
  return `${part.slice(0, index + 1)}_rels/${part.slice(index + 1)}.rels`;
}

export function naturalPartOrder(a: string, b: string): number {
  const numA = Number(a.match(/(\d+)\.xml$/)?.[1] ?? 0);
  const numB = Number(b.match(/(\d+)\.xml$/)?.[1] ?? 0);
  return numA - numB;
}
