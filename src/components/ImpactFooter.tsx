import { formatBytes } from '../lib/format';
import { useCountUp } from '../lib/useCountUp';
import { useOutboundRequests } from '../lib/useOutboundRequests';
import { RollingNumber } from './RollingNumber';

interface ImpactFooterProps {
  tokensSaved: number;
  docsProcessed: number;
  /** Bytes of documents converted in this tab (memory only, never stored). */
  sessionBytes: number;
  onReset: () => void;
}

export function ImpactFooter({
  tokensSaved,
  docsProcessed,
  sessionBytes,
  onReset,
}: ImpactFooterProps) {
  const outbound = useOutboundRequests();
  const animatedBytes = useCountUp(sessionBytes, 900);

  return (
    <footer className="impact-footer">
      <div className="impact-counters">
        <div className="impact-counter-item impact-counter-item--bordered">
          <span className="impact-number"><RollingNumber value={tokensSaved} /></span>
          <span className="impact-label">TOKENS SAVED</span>
        </div>
        <div className="impact-counter-item">
          <span className="impact-number"><RollingNumber value={docsProcessed} /></span>
          <span className="impact-label">DOCS PROCESSED</span>
        </div>
      </div>

      <div className="footer-status-note">
        <span
          className={`footer-status-square ${outbound > 0 ? 'is-alert' : ''}`}
          aria-hidden="true"
        />
        <span className="footer-status-text" aria-live="polite">
          {formatBytes(animatedBytes).toUpperCase()} PROCESSED HERE ·{' '}
          {outbound === 0
            ? '0 KB UPLOADED'
            : `${outbound} EXTERNAL REQUEST${outbound > 1 ? 'S' : ''} DETECTED`}
        </span>
        {(tokensSaved > 0 || docsProcessed > 0) && (
          <button
            type="button"
            className="footer-reset"
            onClick={() => {
              if (window.confirm('Reset the totals stored in this browser?')) onReset();
            }}
          >
            Reset
          </button>
        )}
      </div>
    </footer>
  );
}
