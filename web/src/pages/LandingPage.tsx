import { ArrowRight, BookHeart, CalendarClock, HeartHandshake, ShieldCheck, Sparkles, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { PublicHeader } from "../components/PublicHeader";

const supportAreas = [
  {
    icon: BookHeart,
    title: "Keep meaningful memories close",
    description: "Save notes, photos, and voice memories in one personal space.",
    tone: "sage",
  },
  {
    icon: CalendarClock,
    title: "Make the day easier to follow",
    description: "Create reminders with a time, a repeat schedule, and a clear next step.",
    tone: "sand",
  },
  {
    icon: UsersRound,
    title: "Bring trusted caregivers together",
    description: "Connect a patient and caregiver with the care-network tools already in SmritiCare.",
    tone: "blue",
  },
];

export function LandingPage() {
  return (
    <div className="landing-page">
      <PublicHeader />
      <main>
        <section className="hero-section">
          <div className="hero-content">
            <div className="eyebrow"><span className="eyebrow-dot" /> Support for everyday memory care</div>
            <h1>Care feels lighter<br /><em>when it’s shared.</em></h1>
            <p className="hero-description">SmritiCare brings personal memories, gentle reminders, and caregiver support into one calm space for patients and the people who care for them.</p>
            <div className="hero-actions">
              <Link to="/register" className="button button-primary button-large">Create your care space <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <Link to="/login" className="button button-text">I already have an account</Link>
            </div>
            <div className="hero-assurance"><ShieldCheck className="h-4 w-4" aria-hidden="true" /><span>Private accounts, with access based on your care connection</span></div>
          </div>

          <div className="hero-art" aria-label="Illustration of memories, reminders, and care connections">
            <div className="hero-art-orbit orbit-one" />
            <div className="hero-art-orbit orbit-two" />
            <div className="hero-art-leaf leaf-one" />
            <div className="hero-art-leaf leaf-two" />
            <div className="memory-photo-card">
              <div className="photo-shape"><span className="photo-sun" /><span className="photo-hill hill-back" /><span className="photo-hill hill-front" /></div>
              <div className="photo-card-label"><span className="photo-label-icon"><BookHeart className="h-4 w-4" aria-hidden="true" /></span><span><strong>A memory to keep</strong><small>Stories, photos & voice notes</small></span></div>
            </div>
            <div className="floating-note note-reminder"><span className="floating-note-icon note-icon-peach"><CalendarClock className="h-4 w-4" aria-hidden="true" /></span><span><strong>Today, at your pace</strong><small>Clear steps for the day</small></span></div>
            <div className="floating-note note-care"><span className="floating-note-icon note-icon-green"><HeartHandshake className="h-4 w-4" aria-hidden="true" /></span><span><strong>Care, connected</strong><small>Patient + caregiver space</small></span><span className="care-dot" aria-hidden="true" /></div>
            <div className="hero-sparkle sparkle-one"><Sparkles aria-hidden="true" /></div>
            <div className="hero-sparkle sparkle-two"><span aria-hidden="true">✳</span></div>
          </div>
          <div className="hero-bottom-rule" />
        </section>

        <section id="care-tools" className="support-section">
          <div className="section-intro">
            <span className="section-kicker">A little more peace of mind</span>
            <h2>Helpful tools for the moments<br className="desktop-break" /> that make up a day.</h2>
            <p>Start with what SmritiCare already supports, and keep the experience simple for everyone involved.</p>
          </div>
          <div className="support-grid">
            {supportAreas.map(({ icon: Icon, title, description, tone }, index) => (
              <article className="support-card" key={title}>
                <div className={`support-icon support-icon-${tone}`}><Icon aria-hidden="true" strokeWidth={1.8} /></div>
                <div className="support-number">0{index + 1}</div>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="closing-section">
          <div className="closing-icon"><HeartHandshake aria-hidden="true" /></div>
          <div className="closing-copy"><span className="section-kicker">Together, one step at a time</span><h2>Make room for the moments<br className="desktop-break" /> that matter most.</h2><p>Set up a patient or caregiver account to explore your SmritiCare space.</p></div>
          <Link to="/register" className="button button-dark button-large">Get started <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
        </section>
      </main>
      <footer className="site-footer"><span>© {new Date().getFullYear()} SmritiCare</span><span>Thoughtful support for memory care.</span><Link to="/login">Sign in</Link></footer>
    </div>
  );
}
