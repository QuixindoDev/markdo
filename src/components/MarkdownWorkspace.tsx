import { useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { formatBytes, type ConversionResult } from '../lib/converters';
import {
  countTokens,
  formatContextShare,
  MODEL_PRESETS,
} from '../lib/tokens';

interface MarkdownWorkspaceProps {
  result: ConversionResult;
  isProcessing: boolean;
  processingLabel: string;
  errorMessage: string | null;
  onDismissError: () => void;
  onChangeMarkdown: (nextMarkdown: string) => void;
  onResetToDropzone: () => void;
  onFileSelected: (file: File) => void;
}

type ViewMode = 'markdown' | 'preview';

function formatSavingsBreakdown(
  metrics: ConversionResult['metrics'],
  format: ConversionResult['format'],
  presetLabel: string
): string[] {
  const details = [
    `${format === 'pdf' ? 'Direct PDF upload estimate' : 'Original input'}: ${metrics.originalTokens.toLocaleString()} tokens`,
  ];

  if (metrics.pdfOverheadTokens > 0) {
    details.push(
      `PDF structural/page overhead (~1,200 tokens per page): ${metrics.pdfOverheadTokens.toLocaleString()} tokens`
    );
  }
  if (metrics.imageCount > 0) {
    details.push(
      `Omitted images: ${metrics.imageCount} (~${metrics.imageTokensSaved.toLocaleString()} estimated tokens)`
    );
  }
  if (metrics.repeatedArtifactsRemoved > 0) {
    details.push(
      `Repeated headers/footers stripped: ${metrics.repeatedArtifactsRemoved} lines`
    );
  }

  details.push(`Clean Markdown: ${metrics.cleanTokens.toLocaleString()} tokens`);
  details.push(`Target model: ${presetLabel}`);
  return details;
}

export function MarkdownWorkspace({
  result,
  isProcessing,
  processingLabel,
  errorMessage,
  onDismissError,
  onChangeMarkdown,
  onResetToDropzone,
  onFileSelected,
}: MarkdownWorkspaceProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('markdown');
  const [presetId, setPresetId] = useState<string>(MODEL_PRESETS[0].id);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedPreset =
    MODEL_PRESETS.find((p) => p.id === presetId) ?? MODEL_PRESETS[0];

  const liveMetrics = useMemo(() => {
    const cleanTokens = countTokens(result.markdown);
    const originalTokens = result.metrics.originalTokens;
    const savedTokens = Math.max(0, originalTokens - cleanTokens);
    const savedPercent =
      originalTokens > 0 ? Math.round((savedTokens / originalTokens) * 100) : 0;
    return { originalTokens, cleanTokens, savedTokens, savedPercent };
  }, [result.markdown, result.metrics.originalTokens]);

  const previewHtml = useMemo(() => {
    if (viewMode !== 'preview') return '';
    const parsed = marked.parse(result.markdown, { gfm: true, breaks: false });
    return DOMPurify.sanitize(typeof parsed === 'string' ? parsed : '');
  }, [result.markdown, viewMode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(result.markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const el = document.createElement('textarea');
      el.value = result.markdown;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = result.fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const savingsHeadline = `Saved ${liveMetrics.savedTokens.toLocaleString()} tokens (-${liveMetrics.savedPercent}%) · ${liveMetrics.originalTokens.toLocaleString()} → ${liveMetrics.cleanTokens.toLocaleString()}`;
  const savingsBreakdown = formatSavingsBreakdown(
    { ...result.metrics, ...liveMetrics },
    result.format,
    selectedPreset.label
  );

  return (
    <section className="converted-workspace" aria-label="Markdown output workspace">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.docx,.pptx,.xlsx,.html,.htm,.md,.markdown,.txt,.csv,.json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFileSelected(file);
          event.target.value = '';
        }}
      />

      <div className="savings-banner" role="status" aria-live="polite">
        <div className="savings-banner-copy">
          <p className="savings-summary">{savingsHeadline}</p>
          <details className="savings-breakdown">
            <summary>Breakdown</summary>
            <ul>
              {savingsBreakdown.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          </details>
          {result.warning && (
            <p className="conversion-warning" role="alert">
              {result.warning}
            </p>
          )}
        </div>

        <div className="workspace-actions">
          <button
            type="button"
            className="btn btn-compact"
            onClick={handleCopy}
          >
            {copied ? (
              <>
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#FF4D00"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M5 13L9 17L19 7" />
                </svg>
                <span>Copied</span>
              </>
            ) : (
              <>
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <rect x="9" y="9" width="13" height="13" />
                  <path d="M5 15H4V4H15V5" />
                </svg>
                <span>Copy .md</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="btn btn-compact btn-primary"
            onClick={handleDownload}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#FF4D00"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path d="M12 4V16M12 16L7 11M12 16L17 11" />
              <path d="M4 20H20" />
            </svg>
            <span>Download .md</span>
          </button>
        </div>
      </div>

      {isProcessing && (
        <p className="workspace-notice" role="status">
          {processingLabel}
        </p>
      )}
      {errorMessage && (
        <div className="inline-error-banner workspace-error" role="alert">
          <span>{errorMessage}</span>
          <button type="button" className="btn btn-compact btn-muted" onClick={onDismissError}>
            Dismiss
          </button>
        </div>
      )}

      <div className="pane-toolbar">
        <div className="pane-toolbar-meta">
          <span className="pane-section-label">CLEAN MARKDOWN OUTPUT</span>
          <span className="pane-file-meta">
            {result.fileName} · {formatBytes(result.fileSizeBytes)} · {result.pageOrSectionLabel}
          </span>
        </div>

        <div className="pane-toolbar-controls">
          <button
            type="button"
            className="btn btn-compact btn-muted"
            onClick={onResetToDropzone}
            title="Return to dropzone or press Ctrl+V anywhere to convert another file"
          >
            + Drop / new file
          </button>
          <label className="model-select-wrap">
            <span>
              {liveMetrics.cleanTokens.toLocaleString()} tokens ·{' '}
              {formatContextShare(liveMetrics.cleanTokens, selectedPreset.contextWindow)} of
            </span>
            <select
              className="model-select"
              aria-label="Target LLM context budget"
              value={presetId}
              onChange={(event) => setPresetId(event.target.value)}
            >
              {MODEL_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.shortLabel}
                </option>
              ))}
            </select>
          </label>

          <div className="segmented-toggle" role="tablist" aria-label="Markdown view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'markdown'}
              className={`segmented-btn ${viewMode === 'markdown' ? 'is-active' : ''}`}
              onClick={() => setViewMode('markdown')}
            >
              Markdown
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'preview'}
              className={`segmented-btn ${viewMode === 'preview' ? 'is-active' : ''}`}
              onClick={() => setViewMode('preview')}
            >
              Preview
            </button>
          </div>
        </div>
      </div>

      <div className="markdown-pane-body">
        {viewMode === 'markdown' ? (
          <textarea
            className="markdown-editor"
            aria-label="Clean Markdown output"
            spellCheck={false}
            value={result.markdown}
            onChange={(event) => onChangeMarkdown(event.target.value)}
          />
        ) : (
          <div className="markdown-preview" aria-label="Rendered Markdown preview">
            <div
              className="markdown-preview-inner"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        )}
      </div>
    </section>
  );
}
