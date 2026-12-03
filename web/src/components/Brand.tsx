import { Link } from "react-router-dom";
import { Flower2 } from "lucide-react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className={`brand${compact ? " brand-compact" : ""}`} aria-label="SmritiCare home">
      <span className="brand-mark"><Flower2 aria-hidden="true" strokeWidth={1.9} /></span>
      <span className="brand-word">Smriti<span>Care</span></span>
    </Link>
  );
}
