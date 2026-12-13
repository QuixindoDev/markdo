import { KineticLogo } from './KineticLogo';

interface HeaderProps {
  onLogoClick?: () => void;
}

export function Header({ onLogoClick }: HeaderProps) {
  return (
    <header className="app-header">
      <KineticLogo onClick={onLogoClick} />
      <div className="header-tagline-group">
        <span className="header-tagline">Clean, token-optimized Markdown for LLMs.</span>
        <span className="header-egress-badge">LOCAL · NO EGRESS</span>
      </div>
    </header>
  );
}
