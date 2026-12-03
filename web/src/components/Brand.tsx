import { Link } from "react-router-dom";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      to={compact ? "/app" : "/"}
      className={`brand${compact ? " brand-compact" : ""}`}
      aria-label="SmritiCare home"
    >
      <span className="brand-mark" aria-hidden="true">S</span>
      <span className="brand-copy">
        <span className="brand-word">SmritiCare</span>
        <span className="brand-subtitle">Your care companion</span>
      </span>
    </Link>
  );
}
