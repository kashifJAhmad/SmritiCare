import { ChevronRight, Heart, UserRound, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";

export function LandingPage() {
  return (
    <main className="welcome-page">
      <div className="welcome-leaf welcome-leaf-left" aria-hidden="true" />
      <div className="welcome-leaf welcome-leaf-right" aria-hidden="true" />
      <div className="welcome-content">
        <div className="welcome-logo-circle">
          <img src="/smriti-care-logo.png" alt="SmritiCare" />
        </div>
        <div className="welcome-brand-name">Smriti<span>Care</span></div>
        <p className="welcome-tagline">Brighter Minds<br />Warmer Tomorrows</p>

        <header className="welcome-intro">
          <h1>Welcome to SmritiCare</h1>
          <p>Support today for a brighter tomorrow</p>
        </header>

        <nav className="welcome-options" aria-label="Choose your SmritiCare space">
          <Link to="/login?role=PATIENT" className="welcome-option welcome-option-patient">
            <span className="welcome-option-icon"><UserRound aria-hidden="true" /></span>
            <span className="welcome-option-copy">
              <strong>I’m a Patient</strong>
              <small>Take care of your cognitive health and daily well-being</small>
            </span>
            <ChevronRight className="welcome-chevron" aria-hidden="true" />
          </Link>
          <Link to="/login?role=CAREGIVER" className="welcome-option welcome-option-family">
            <span className="welcome-option-icon"><UsersRound aria-hidden="true" /></span>
            <span className="welcome-option-copy">
              <strong>I’m a Family Member</strong>
              <small>Support and stay connected with your loved one</small>
            </span>
            <ChevronRight className="welcome-chevron" aria-hidden="true" />
          </Link>
        </nav>

        <footer className="welcome-footer">
          <Heart aria-hidden="true" />
          <p>Together for a healthier,<br />happier tomorrow</p>
        </footer>
      </div>
    </main>
  );
}
