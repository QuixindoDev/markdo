import { useRef, useState, type CSSProperties, type DragEvent, type PointerEvent } from 'react';
import { MarkdownTyper } from './MarkdownTyper';

interface DropzoneProps {
  errorMessage: string | null;
  onDismissError: () => void;
  onFilesSelected: (files: File[]) => void;
  onLoadSample: () => void;
}

const TITLE = 'Drop documents, click to browse, or press Ctrl+V';
const ACCEPTED_EXTENSIONS = '.pdf,.docx,.pptx,.xlsx,.html,.htm,.md,.markdown,.txt,.csv,.json';

export function Dropzone({
  errorMessage,
  onDismissError,
  onFilesSelected,
  onLoadSample,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);

  // Drafting-sheet guides: two hairlines and a coordinate label follow the mouse.
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    const box = boxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const x = Math.round(event.clientX - rect.left);
    const y = Math.round(event.clientY - rect.top);
    box.style.setProperty('--x', `${x}px`);
    box.style.setProperty('--y', `${y}px`);
    box.dataset.guides = 'on';
    if (readoutRef.current) {
      readoutRef.current.textContent = `X ${String(x).padStart(4, '0')} · Y ${String(y).padStart(4, '0')}`;
    }
  };

  const handlePointerLeave = () => {
    if (boxRef.current) boxRef.current.dataset.guides = 'off';
  };

  const reveal = (i: number) => ({ '--i': i }) as CSSProperties;

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isDragActive) setIsDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragActive(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) onFilesSelected(files);
  };

  return (
    <section className="dropzone-stage" aria-label="Document input">
      <div
        ref={boxRef}
        className={`dropzone-box ${isDragActive ? 'is-drag-active' : ''}`}
        data-guides="off"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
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

        <svg className="dz-outline dz-fx" aria-hidden="true">
          <rect />
        </svg>
        <div className="dz-guide dz-guide-x dz-fx" aria-hidden="true" />
        <div className="dz-guide dz-guide-y dz-fx" aria-hidden="true" />
        <span ref={readoutRef} className="dz-readout dz-fx" aria-hidden="true" />

        <div className="dropzone-icon-box reveal" style={reveal(0)} aria-hidden="true">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#FF4D00"
            strokeWidth="1.5"
            strokeLinecap="square"
            strokeLinejoin="miter"
          >
            <path className="dz-arrow" d="M12 16V4M12 4L7 9M12 4L17 9" />
            <path d="M4 17V20H20V17" />
          </svg>
        </div>

        <div className="dropzone-copy">
          <h1 className="dropzone-title">
            {TITLE.split(' ').map((word, i) => (
              <span key={i}>
                <span className="word-mask">
                  <span
                    className={`word ${word.startsWith('documents') ? 'word-mark' : ''}`}
                    style={reveal(i + 1)}
                  >
                    {word}
                  </span>
                </span>{' '}
              </span>
            ))}
          </h1>
          <p className="dropzone-subtitle reveal" style={reveal(9)}>
            100% client-side • Files never leave your browser
          </p>
        </div>

        {errorMessage && (
          <div className="inline-error-banner" role="alert">
            <span>{errorMessage}</span>
            <button
              type="button"
              className="btn btn-compact btn-muted"
              onClick={onDismissError}
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="dropzone-actions reveal" style={reveal(10)}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => inputRef.current?.click()}
          >
            Select files
          </button>
          <button
            type="button"
            className="btn btn-muted"
            onClick={onLoadSample}
          >
            <span>Try sample doc</span>
            <span className="btn-accent-tag">.pdf</span>
          </button>
        </div>

        <div className="supported-formats" aria-label="Supported formats">
          <span className="supported-label reveal" style={reveal(10)}>SUPPORTED:</span>
          {['.PDF', '.DOCX', '.PPTX', '.XLSX', 'CLIPBOARD'].map((label, i) => (
            <span
              key={label}
              className="format-chip reveal"
              data-format={label.replace('.', '').toLowerCase()}
              style={reveal(11 + i)}
            >
              {label}
            </span>
          ))}
        </div>

        <MarkdownTyper />
      </div>
    </section>
  );
}
