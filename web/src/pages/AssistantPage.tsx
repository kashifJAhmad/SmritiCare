import { ArrowRight, BookHeart, Brain, CalendarClock, CircleHelp, LockKeyhole } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeading } from "../components/PageHeading";

export function AssistantPage() {
  return (
    <div className="page-stack">
      <PageHeading eyebrow="IN DEVELOPMENT" title="AI assistance" description="A clear view of what is available today, and what still needs a backend connection." />
      <section className="assistant-coming panel">
        <div className="assistant-glow" aria-hidden="true" />
        <div className="assistant-illustration"><Brain aria-hidden="true" /><span><CircleHelp aria-hidden="true" /></span></div>
        <div className="assistant-copy"><span className="status-chip status-preview"><LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" /> NOT CONNECTED</span><h2>There isn’t an AI assistant API yet.</h2><p>The existing Express backend has no AI chat or assistance route. This page is a transparent placeholder; it does not send your health information to an external AI service or imply that answers are available.</p><p>To enable this safely, the backend needs an authenticated endpoint, an approved AI provider, data-handling rules, and clear clinical safety boundaries.</p><div className="assistant-actions"><Link className="button button-primary" to="/app/memories">Open memory book <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link><Link className="button button-outline" to="/app/reminders">Review reminders</Link></div></div>
      </section>
      <div className="assistant-support-grid"><article className="panel assistant-support-card"><span className="support-icon support-icon-sage"><BookHeart aria-hidden="true" /></span><div><span className="section-kicker">AVAILABLE NOW</span><h3>Organize memories</h3><p>Save text notes, photos, and voice memories using the existing API.</p></div></article><article className="panel assistant-support-card"><span className="support-icon support-icon-sand"><CalendarClock aria-hidden="true" /></span><div><span className="section-kicker">AVAILABLE NOW</span><h3>Plan reminders</h3><p>Create, repeat, and complete reminders in your care space.</p></div></article></div>
    </div>
  );
}
