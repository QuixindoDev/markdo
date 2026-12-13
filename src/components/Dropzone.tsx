import { useRef, useState, type DragEvent } from 'react';

interface DropzoneProps {
  isProcessing: boolean;
  processingLabel: string;
  errorMessage: string | null;
  onDismissError: () => void;
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
}

const ACCEPTED_EXTENSIONS = '.pdf,.docx,.pptx,.xlsx,.html,.htm,.md,.markdown,.txt,.csv,.json';

export function Dropzone({
  isProcessing,
  processingLabel,
  errorMessage,
  onDismissError,
  onFileSelected,
  onLoadSample,
}: DropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = useState(false);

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
    const file = event.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  return (
    <section className="dropzone-stage" aria-label="Document input">
      <div
        className={`dropzone-box ${isDragActive ? 'is-drag-active' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onFileSelected(file);
            event.target.value = '';
          }}
        />

        <div className="dropzone-icon-box" aria-hidden="true">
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
            <path d="M12 16V4M12 4L7 9M12 4L17 9" />
            <path d="M4 17V20H20V17" />
          </svg>
        </div>

        <div className="dropzone-copy">
          <h1 className="dropzone-title">
            {isProcessing
              ? processingLabel
              : 'Drop a document, click to browse, or press Ctrl+V'}
          </h1>
          <p className="dropzone-subtitle">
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

        <div className="dropzone-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={isProcessing}
            onClick={() => inputRef.current?.click()}
          >
            {isProcessing ? 'Converting locally…' : 'Select file'}
          </button>
          <button
            type="button"
            className="btn btn-muted"
            disabled={isProcessing}
            onClick={onLoadSample}
          >
            <span>Try sample doc</span>
            <span className="btn-accent-tag">.pdf</span>
          </button>
        </div>

        <div className="supported-formats" aria-label="Supported formats">
          <span className="supported-label">SUPPORTED:</span>
          <span className="format-chip">.PDF</span>
          <span className="format-chip">.DOCX</span>
          <span className="format-chip">.PPTX</span>
          <span className="format-chip">.XLSX</span>
          <span className="format-chip">CLIPBOARD</span>
        </div>
      </div>
    </section>
  );
}
