import { useEffect, useRef } from 'react';
import { formatBytes, type ConversionResult } from '../lib/converters';

interface SavingsDialogProps {
  open: boolean;
  onClose: () => void;
  result: ConversionResult;
  metrics: {
    originalTokens: number;
    cleanTokens: number;
    savedTokens: number;
    savedPercent: number;
  };
  presetLabel: string;
}

export function SavingsDialog({ open, onClose, result, metrics, presetLabel }: SavingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const { originalTokens, cleanTokens, savedTokens, savedPercent } = metrics;
  const { pdfOverheadTokens, imageCount, imageTokensSaved, repeatedArtifactsRemoved } =
    result.metrics;
  const afterWidth =
    originalTokens > 0 ? Math.max(1.5, (cleanTokens / originalTokens) * 100) : 0;

  const rows: Array<[string, string]> = [
    [
      result.format === 'pdf' ? 'Direct PDF upload estimate' : 'Original input',
      `${originalTokens.toLocaleString()} tokens`,
    ],
  ];
  if (pdfOverheadTokens > 0) {
    rows.push([
      'PDF structural/page overhead (~1,200 tokens per page)',
      `${pdfOverheadTokens.toLocaleString()} tokens`,
    ]);
  }
  if (imageCount > 0) {
    rows.push([
      'Omitted images',
      `${imageCount} (~${imageTokensSaved.toLocaleString()} tokens)`,
    ]);
  }
  if (repeatedArtifactsRemoved > 0) {
    rows.push(['Repeated headers/footers stripped', `${repeatedArtifactsRemoved} lines`]);
  }
  rows.push(['Clean Markdown', `${cleanTokens.toLocaleString()} tokens`]);
  rows.push(['Target model', presetLabel]);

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
            {result.fileName} · {formatBytes(result.fileSizeBytes)} · {result.pageOrSectionLabel}
          </p>
          <h2 id="savings-title" className="savings-dialog-title">
            Saved {savedTokens.toLocaleString()} tokens
          </h2>
          <p className="savings-dialog-sub">
            {originalTokens.toLocaleString()} → {cleanTokens.toLocaleString()} tokens · -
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
            <span className="savings-compare-value">{cleanTokens.toLocaleString()}</span>
          </div>
        </div>

        {result.warning && (
          <p className="conversion-warning" role="alert">
            {result.warning}
          </p>
        )}

        <dl className="savings-details">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>

        <div className="savings-dialog-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Open Markdown
          </button>
        </div>
      </div>
    </dialog>
  );
}
