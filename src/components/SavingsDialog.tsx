import { useEffect, useRef } from 'react';
import { formatBytes } from '../lib/format';
import { useCountUp } from '../lib/useCountUp';
import type { ConversionResult } from '../lib/types';

interface SavingsDialogProps {
  open: boolean;
  onClose: () => void;
  results: ConversionResult[];
  /** Live token count of each result's Markdown (reflects edits). */
  cleanTokens: number[];
  presetLabel: string;
}

const percentOf = (saved: number, original: number) =>
  original > 0 ? Math.round((saved / original) * 100) : 0;

export function SavingsDialog({
  open,
  onClose,
  results,
  cleanTokens,
  presetLabel,
}: SavingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const per = results.map((r, i) => {
    const clean = cleanTokens[i] ?? r.metrics.cleanTokens;
    const saved = Math.max(0, r.metrics.originalTokens - clean);
    return { result: r, clean, saved };
  });
  const sum = (pick: (r: ConversionResult) => number) =>
    results.reduce((total, r) => total + pick(r), 0);

  const originalTokens = sum((r) => r.metrics.originalTokens);
  const cleanTotal = per.reduce((total, p) => total + p.clean, 0);
  const savedTokens = per.reduce((total, p) => total + p.saved, 0);
  const savedPercent = percentOf(savedTokens, originalTokens);
  const overhead = sum((r) => r.metrics.pdfOverheadTokens);
  const imageCount = sum((r) => r.metrics.imageCount);
  const imageTokens = sum((r) => r.metrics.imageTokensSaved);
  const repeated = sum((r) => r.metrics.repeatedArtifactsRemoved);
  const textOnlyOriginal = originalTokens - overhead - imageTokens;
  const textOnlySaved = Math.max(0, textOnlyOriginal - cleanTotal);
  const afterWidth = originalTokens > 0 ? Math.max(1.5, (cleanTotal / originalTokens) * 100) : 0;
  const single = results.length === 1 ? results[0] : null;
  const allPdf = results.every((r) => r.format === 'pdf');
  // Replays from zero every time the dialog opens.
  const animatedSaved = useCountUp(savedTokens, 1100, open);

  if (results.length === 0) return null;

  const rows: Array<[string, string]> = [
    [
      allPdf ? 'Direct PDF upload estimate' : 'Original input',
      `${originalTokens.toLocaleString()} tokens`,
    ],
  ];
  if (overhead > 0) {
    rows.push([
      'PDF structural/page overhead (~1,200 tokens per page)',
      `${overhead.toLocaleString()} tokens`,
    ]);
  }
  if (imageCount > 0) {
    rows.push([
      'Omitted images (~1,200 tokens each)',
      `${imageCount} (~${imageTokens.toLocaleString()} tokens)`,
    ]);
  }
  if (repeated > 0) rows.push(['Repeated headers/footers stripped', `${repeated} lines`]);
  rows.push(['Clean Markdown', `${cleanTotal.toLocaleString()} tokens`]);
  if (overhead > 0 || imageTokens > 0) {
    rows.push([
      'Text-only savings (without page and image estimates)',
      `${textOnlySaved.toLocaleString()} tokens (-${percentOf(textOnlySaved, textOnlyOriginal)}%)`,
    ]);
  }
  rows.push(['Compared against', presetLabel]);

  const warnings = results.filter((r) => r.warning);

  return (
    <dialog
      ref={dialogRef}
      className="savings-dialog"
      aria-labelledby="savings-title"
      onClose={onClose}
      onClick={(event) => {
        // Clicks on the backdrop land on the dialog element itself.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="savings-dialog-body">
        <header>
          <p className="savings-dialog-file">
            {single
              ? `${single.fileName} · ${formatBytes(single.fileSizeBytes)} · ${single.pageOrSectionLabel}`
              : `${results.length} files · ${formatBytes(sum((r) => r.fileSizeBytes))}`}
          </p>
          <h2 id="savings-title" className="savings-dialog-title">
            Saved {animatedSaved.toLocaleString()} tokens
          </h2>
          <p className="savings-dialog-sub">
            {originalTokens.toLocaleString()} → {cleanTotal.toLocaleString()} tokens · -
            {savedPercent}%
          </p>
        </header>

        <div className="savings-compare" aria-hidden="true">
          <div className="savings-compare-row">
            <span>Before</span>
            <div className="savings-bar-track">
              <div className="savings-bar" style={{ width: originalTokens > 0 ? '100%' : 0 }} />
            </div>
            <span className="savings-compare-value">{originalTokens.toLocaleString()}</span>
          </div>
          <div className="savings-compare-row">
            <span>After</span>
            <div className="savings-bar-track">
              <div className="savings-bar savings-bar--after" style={{ width: `${afterWidth}%` }} />
            </div>
            <span className="savings-compare-value">{cleanTotal.toLocaleString()}</span>
          </div>
        </div>

        {warnings.map((r) => (
          <p key={r.id ?? r.fileName} className="conversion-warning" role="alert">
            {single ? '' : `${r.fileName}: `}
            {r.warning}
          </p>
        ))}

        <dl className="savings-details">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        {!single && (
          <ul className="savings-files" aria-label="Savings per file">
            {per.map(({ result, saved }) => (
              <li key={result.id ?? result.fileName}>
                <span>{result.fileName}</span>
                <span>
                  {saved.toLocaleString()} tokens (-{percentOf(saved, result.metrics.originalTokens)}%)
                </span>
              </li>
            ))}
          </ul>
        )}

        <p className="savings-footnote">
          Estimates: tokens are counted with a GPT-style tokenizer, and page overhead and images
          use fixed per-item assumptions. Other models count differently. For Office files the
          original is the extracted XML or HTML text, not the file size.
        </p>

        <div className="savings-dialog-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Open Markdown
          </button>
        </div>
      </div>
    </dialog>
  );
}
