import { ArrowLeft, Flower2 } from "lucide-react";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <main className="not-found-page">
      <div className="not-found-card"><span className="not-found-mark"><Flower2 aria-hidden="true" /></span><span className="section-kicker">PAGE NOT FOUND</span><h1>This page isn’t in your care space.</h1><p>Check the address or go back to the SmritiCare home page.</p><Link className="button button-primary" to="/"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Go to home</Link></div>
    </main>
  );
}
