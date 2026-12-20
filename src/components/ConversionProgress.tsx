interface ConversionProgressProps {
  title: string;
  fileName: string;
  fraction: number;
  label: string;
  onCancel: () => void;
}

export function ConversionProgress({
  title,
  fileName,
  fraction,
  label,
  onCancel,
}: ConversionProgressProps) {
  const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);

  return (
    <section className="progress-stage" aria-label="Conversion progress">
      <div className="progress-panel">
        <p className="progress-file">
          <span className="progress-status" aria-hidden="true" />
          {fileName}
        </p>
        <h1 className="progress-title">{title}</h1>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`${title}: ${fileName}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={`${label}, ${percent}%`}
        >
          <div className="progress-fill" style={{ width: `${percent}%` }} />
        </div>
        <div className="progress-meta">
          <span>{label}</span>
          <span>{percent}%</span>
        </div>
        <div className="progress-actions">
          <button type="button" className="btn btn-compact btn-muted" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </section>
  );
}
