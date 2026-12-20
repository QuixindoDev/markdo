import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { downloadMarkdown, downloadZip } from '../lib/exportFiles';
import { formatBytes } from '../lib/format';
import { CONTEXT_PRESETS, formatContextShare } from '../lib/presets';
import type { ConversionResult } from '../lib/types';
import { useTokenCounter } from '../lib/useTokenCounter';
import { SavingsDialog } from './SavingsDialog';

interface MarkdownWorkspaceProps {
  results: ConversionResult[];
  activeIndex: number;
  onSelect: (index: number) => void;
  summaryOpen: boolean;
  onOpenSummary: () => void;
  onCloseSummary: () => void;
  errorMessage: string | null;
  onDismissError: () => void;
  onChangeMarkdown: (index: number, nextMarkdown: string) => void;
  onResetToDropzone: () => void;
  onFilesSelected: (files: File[]) => void;
  onRunOcr: (index: number) => void;
}

type ViewMode = 'markdown' | 'preview';

const ACCEPTED_EXTENSIONS = '.pdf,.docx,.pptx,.xlsx,.html,.htm,.md,.markdown,.txt,.csv,.json';

export function MarkdownWorkspace({
  results,
  activeIndex,
  onSelect,
  summaryOpen,
  onOpenSummary,
  onCloseSummary,
  errorMessage,
  onDismissError,
  onChangeMarkdown,
  onResetToDropzone,
  onFilesSelected,
  onRunOcr,
}: MarkdownWorkspaceProps) {
  const result = results[activeIndex];
  const [viewMode, setViewMode] = useState<ViewMode>('markdown');
  const [presetId, setPresetId] = useState<string>(CONTEXT_PRESETS[0].id);
  const [copied, setCopied] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const scrollRatio = useRef<number | null>(null);
  const cache = useRef(new Map<string, number>());
  const counter = useTokenCounter();

  const selectedPreset = CONTEXT_PRESETS.find((p) => p.id === presetId) ?? CONTEXT_PRESETS[0];
  const deferredMarkdown = useDeferredValue(result.markdown);

  const countCached = useCallback(
    (text: string, fallback: number) => {
      if (!counter) return fallback;
      const hit = cache.current.get(text);
      if (hit !== undefined) return hit;
      const value = counter(text);
      if (cache.current.size > 80) cache.current.clear();
      cache.current.set(text, value);
      return value;
    },
    [counter]
  );

  const cleanTokensList = useMemo(
    () =>
      results.map((r, i) =>
        countCached(i === activeIndex ? deferredMarkdown : r.markdown, r.metrics.cleanTokens)
      ),
    [results, activeIndex, deferredMarkdown, countCached]
  );

  const cleanTokens = cleanTokensList[activeIndex];
  const savedPercent = useMemo(() => {
    const original = results.reduce((total, r) => total + r.metrics.originalTokens, 0);
    const saved = results.reduce(
      (total, r, i) => total + Math.max(0, r.metrics.originalTokens - cleanTokensList[i]),
      0
    );
    return original > 0 ? Math.round((saved / original) * 100) : 0;
  }, [results, cleanTokensList]);

  // The preview libraries load only when the preview is first opened.
  useEffect(() => {
    if (viewMode !== 'preview') return;
    let alive = true;
    void Promise.all([import('marked'), import('dompurify')]).then(
      ([{ marked }, { default: DOMPurify }]) => {
        if (!alive) return;
        const parsed = marked.parse(deferredMarkdown, { gfm: true, breaks: false });
        setPreviewHtml(DOMPurify.sanitize(typeof parsed === 'string' ? parsed : ''));
      }
    );
    return () => {
      alive = false;
    };
  }, [viewMode, deferredMarkdown]);

  const scroller = useCallback(
    () => (viewMode === 'markdown' ? editorRef.current : previewRef.current),
    [viewMode]
  );

  const switchView = (next: ViewMode) => {
    const el = scroller();
    if (el) {
      const room = el.scrollHeight - el.clientHeight;
      scrollRatio.current = room > 0 ? el.scrollTop / room : 0;
    }
    setViewMode(next);
  };

  // Keep the reading position when toggling between the editor and the preview.
  useLayoutEffect(() => {
    const el = scroller();
    if (el && scrollRatio.current !== null) {
      el.scrollTop = scrollRatio.current * (el.scrollHeight - el.clientHeight);
    }
  }, [viewMode, previewHtml, scroller]);

  useEffect(() => {
    scrollRatio.current = null;
    if (editorRef.current) editorRef.current.scrollTop = 0;
    if (previewRef.current) previewRef.current.scrollTop = 0;
  }, [activeIndex]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(result.markdown);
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
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }, [result.markdown]);

  const handleDownload = useCallback(
    () => downloadMarkdown(result.fileName, result.markdown),
    [result.fileName, result.markdown]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === 'c') {
        event.preventDefault();
        void handleCopy();
      } else if (key === 'd') {
        event.preventDefault();
        handleDownload();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCopy, handleDownload]);

  return (
    <section className="converted-workspace" aria-label="Markdown output workspace">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_EXTENSIONS}
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) onFilesSelected(files);
          event.target.value = '';
        }}
      />

      <div className="savings-banner" data-format={result.format}>
        <div className="savings-banner-copy">
          <button type="button" className="btn btn-compact" onClick={onOpenSummary}>
            View savings (-{savedPercent}%)
          </button>
          {result.needsOcr && result.source && (
            <button
              type="button"
              className="btn btn-compact btn-muted"
              onClick={() => onRunOcr(activeIndex)}
              title="Reads the text from the page images, entirely on this device"
            >
              Run OCR
            </button>
          )}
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
            onClick={() => void handleCopy()}
            title="Copy (Ctrl/⌘+Shift+C)"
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
            title="Download (Ctrl/⌘+Shift+D)"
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
          {results.length > 1 && (
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => void downloadZip(results)}
            >
              Download all (.zip)
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="inline-error-banner workspace-error" role="alert">
          <span>{errorMessage}</span>
          <button type="button" className="btn btn-compact btn-muted" onClick={onDismissError}>
            Dismiss
          </button>
        </div>
      )}

      {results.length > 1 && (
        <div className="file-tabs" role="tablist" aria-label="Converted files">
          {results.map((r, i) => (
            <button
              key={r.id ?? r.fileName}
              type="button"
              role="tab"
              aria-selected={i === activeIndex}
              className={`file-tab ${i === activeIndex ? 'is-active' : ''}`}
              data-format={r.format}
              onClick={() => onSelect(i)}
              title={r.fileName}
            >
              {r.fileName}
            </button>
          ))}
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
            onClick={() => fileInputRef.current?.click()}
            title="Convert more files, or press Ctrl+V anywhere to paste"
          >
            + Add files
          </button>
          <button type="button" className="btn btn-compact btn-muted" onClick={onResetToDropzone}>
            Start over
          </button>
          <label className="model-select-wrap">
            <span>
              ~{cleanTokens.toLocaleString()} tokens ·{' '}
              {formatContextShare(cleanTokens, selectedPreset.contextWindow)} of
            </span>
            <select
              className="model-select"
              aria-label="Context budget to compare against"
              value={presetId}
              onChange={(event) => setPresetId(event.target.value)}
            >
              {CONTEXT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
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
              onClick={() => switchView('markdown')}
            >
              Markdown
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'preview'}
              className={`segmented-btn ${viewMode === 'preview' ? 'is-active' : ''}`}
              onClick={() => switchView('preview')}
            >
              Preview
            </button>
          </div>
        </div>
      </div>

      <div className="markdown-pane-body">
        {viewMode === 'markdown' ? (
          <textarea
            ref={editorRef}
            className="markdown-editor"
            aria-label="Clean Markdown output"
            spellCheck={false}
            value={result.markdown}
            onChange={(event) => onChangeMarkdown(activeIndex, event.target.value)}
          />
        ) : (
          <div ref={previewRef} className="markdown-preview" aria-label="Rendered Markdown preview">
            <div
              className="markdown-preview-inner"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        )}
      </div>

      <SavingsDialog
        open={summaryOpen}
        onClose={onCloseSummary}
        results={results}
        cleanTokens={cleanTokensList}
        presetLabel={selectedPreset.label}
      />
    </section>
  );
}
