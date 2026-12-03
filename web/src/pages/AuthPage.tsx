import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, ArrowRight, HeartHandshake, ShieldCheck } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import type { UserRole } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { Brand } from "../components/Brand";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<UserRole>("PATIENT");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (isRegister && password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      if (isRegister) {
        await register({ fullName: fullName.trim(), email: email.trim(), password, role, language: "English" });
      } else {
        await login({ email: email.trim(), password, role });
      }
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from?.startsWith("/app") ? from : "/app", { replace: true });
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : "We could not complete your request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-brand-row"><Brand /><Link to="/" className="back-link"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back home</Link></div>
      <div className="auth-layout">
        <section className="auth-aside">
          <div className="auth-aside-mark"><HeartHandshake aria-hidden="true" /></div>
          <span className="section-kicker">A calm space for care</span>
          <h1>{isRegister ? "Begin with a little support." : "Welcome back to your care space."}</h1>
          <p>{isRegister ? "Create an account for yourself or someone you care for. You can connect with a caregiver after signing in." : "Sign in to see your memories, reminders, and the people in your care network."}</p>
          <div className="auth-assurance"><ShieldCheck aria-hidden="true" /><span>Your account is protected by SmritiCare sign-in.</span></div>
          <div className="auth-aside-decoration" aria-hidden="true"><span /><span /><span /></div>
        </section>

        <section className="auth-card">
          <div className="auth-card-heading"><span className="section-kicker">{isRegister ? "GET STARTED" : "YOUR CARE SPACE"}</span><h2>{isRegister ? "Create your account" : "Sign in"}</h2><p>{isRegister ? "A few details to get your account ready." : "Use the email and password linked to your account."}</p></div>
          <form onSubmit={submit} className="form-stack">
            {isRegister ? (
              <label className="form-field"><span>Full name</span><input autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required minLength={2} maxLength={100} placeholder="Your name" /></label>
            ) : null}
            <label className="form-field"><span>Email address</span><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} placeholder="you@example.com" /></label>
            <label className="form-field"><span>Password</span><input type="password" autoComplete={isRegister ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} maxLength={128} placeholder={isRegister ? "At least 6 characters" : "Enter your password"} /><small>At least 6 characters</small></label>
            {isRegister ? <label className="form-field"><span>Confirm password</span><input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={6} maxLength={128} placeholder="Enter your password again" /></label> : null}

            <fieldset className="role-fieldset">
              <legend>I’m joining as a</legend>
              <div className="role-options">
                {(["PATIENT", "CAREGIVER"] as const).map((value) => (
                  <label className={`role-option${role === value ? " role-option-selected" : ""}`} key={value}>
                    <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
                    <span>{value === "PATIENT" ? "Patient" : "Caregiver"}</span>
                    <small>{value === "PATIENT" ? "My care space" : "Supporting someone"}</small>
                  </label>
                ))}
              </div>
            </fieldset>

            {error ? <div className="form-error" role="alert">{error}</div> : null}
            <button className="button button-primary button-full button-large" type="submit" disabled={busy}>
              {busy ? (isRegister ? "Creating account…" : "Signing in…") : (isRegister ? "Create account" : "Sign in")}
              {!busy ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
            </button>
          </form>
          <div className="auth-switch">{isRegister ? "Already have an account?" : "New to SmritiCare?"} <Link to={isRegister ? "/login" : "/register"}>{isRegister ? "Sign in" : "Create an account"}</Link></div>
          <p className="auth-footnote">Your sign-in is handled by the existing SmritiCare backend.</p>
        </section>
      </div>
    </main>
  );
}
