interface ConversionProgressProps {
  fileName: string;
  fraction: number;
  label: string;
}

export function ConversionProgress({ fileName, fraction, label }: ConversionProgressProps) {
  const percent = Math.round(Math.min(1, Math.max(0, fraction)) * 100);

  return (
    <section className="progress-stage" aria-label="Conversion progress">
      <div className="progress-panel">
        <p className="progress-file">{fileName}</p>
        <h1 className="progress-title">Converting on this device</h1>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`Converting ${fileName}`}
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
      </div>
    </section>
  );
}
