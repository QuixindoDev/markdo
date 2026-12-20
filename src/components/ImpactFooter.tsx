import { RollingNumber } from './RollingNumber';

interface ImpactFooterProps {
  tokensSaved: number;
  docsProcessed: number;
  onReset: () => void;
}

export function ImpactFooter({
  tokensSaved,
  docsProcessed,
  onReset,
}: ImpactFooterProps) {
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
        <span className="footer-status-square" aria-hidden="true" />
        <span className="footer-status-text">
          SAVED IN THIS BROWSER · 0 KB UPLOADED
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
