import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowLeft, Cake, Eye, EyeOff, Languages, LockKeyhole, LogIn, Mail, ShieldCheck, UserRound, UserRoundPlus } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../api/client";
import type { UserRole } from "../api/types";
import { useAuth } from "../auth/AuthProvider";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const role: UserRole = new URLSearchParams(location.search).get("role") === "CAREGIVER" ? "CAREGIVER" : "PATIENT";
  const roleName = role === "PATIENT" ? "patient" : "caregiver";
  const roleTitle = role === "PATIENT" ? "Patient" : "Caregiver";
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [age, setAge] = useState("");
  const [language, setLanguage] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setForgotNotice(null);

    if (isRegister && !fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!email.trim()) {
      setError(isRegister ? "Please enter your email address." : "Please enter your email.");
      return;
    }
    if (!password) {
      setError(isRegister ? "Please enter a password." : "Please enter your password.");
      return;
    }
    if (isRegister && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (isRegister && password !== confirmPassword) {
      setError("Please make sure both passwords are the same.");
      return;
    }

    let numericAge: number | undefined;
    if (isRegister && role === "PATIENT" && age.trim()) {
      numericAge = Number(age.trim());
      if (!Number.isInteger(numericAge) || numericAge < 1 || numericAge > 120) {
        setError("Please enter a valid age between 1 and 120.");
        return;
      }
    }

    setBusy(true);
    try {
      if (isRegister) {
        await register({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          role,
          age: numericAge,
          language: role === "PATIENT" ? language.trim() || undefined : undefined,
        });
      } else {
        await login({ email: email.trim().toLowerCase(), password, role });
      }
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from?.startsWith("/app") ? from : "/app", { replace: true });
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : "Unable to complete your request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const authKind = `${isRegister ? "signup" : "login"} ${roleName}`;
  const switchHref = `/${isRegister ? "login" : "register"}?role=${role}`;

  return (
    <main className={`auth-page native-auth-screen${role === "PATIENT" && !isRegister ? " native-auth-patient-login" : ""}${role === "CAREGIVER" && !isRegister ? " native-auth-caregiver-login" : ""}${role === "CAREGIVER" && isRegister ? " native-auth-caregiver-signup" : ""}`}>
      <div className="native-auth-container">
        <header className="native-auth-header">
          <Link to="/" className="native-auth-back"><ArrowLeft aria-hidden="true" /><span>Back</span></Link>
          <span>{roleTitle} Sign {isRegister ? "Up" : "In"}</span>
          <span className="native-auth-header-spacer" aria-hidden="true" />
        </header>

        <div className="native-auth-logo-circle">
          <img src="/smriti-care-logo.png" alt="SmritiCare" />
        </div>
        <h1 className="native-auth-title">{isRegister ? "Create Your Account" : "Welcome Back"}</h1>
        <p className="native-auth-subtitle">
          {isRegister
            ? `Create your ${role === "PATIENT" ? "personal" : "SmritiCare caregiver"} account`
            : `Sign in to your SmritiCare ${roleName} account`}
        </p>

        <form className="native-auth-form" onSubmit={submit} noValidate>
          {isRegister ? (
            <label className="native-auth-field">
              <span>Full Name</span>
              <span className="native-input-shell"><UserRound aria-hidden="true" /><input autoComplete="name" autoCapitalize="words" value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Enter your full name" disabled={busy} /></span>
            </label>
          ) : null}

          <label className="native-auth-field">
            <span>Email Address</span>
            <span className="native-input-shell"><Mail aria-hidden="true" /><input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Enter your email" disabled={busy} /></span>
          </label>

          {isRegister && role === "PATIENT" ? (
            <>
              <label className="native-auth-field">
                <span>Age</span>
                <span className="native-input-shell"><Cake aria-hidden="true" /><input inputMode="numeric" autoComplete="off" value={age} onChange={(event) => setAge(event.target.value.replace(/[^0-9]/g, ""))} maxLength={3} placeholder="Enter your age" disabled={busy} /></span>
              </label>
              <label className="native-auth-field">
                <span>Preferred Language</span>
                <span className="native-input-shell"><Languages aria-hidden="true" /><input autoCapitalize="words" value={language} onChange={(event) => setLanguage(event.target.value)} placeholder="e.g. English" disabled={busy} /></span>
              </label>
            </>
          ) : null}

          <label className="native-auth-field">
            <span>Password</span>
            <span className="native-input-shell"><LockKeyhole aria-hidden="true" /><input type={showPassword ? "text" : "password"} autoComplete={isRegister ? "new-password" : "current-password"} autoCapitalize="none" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={isRegister ? "Create a password" : "Enter your password"} disabled={busy} /><button className="native-password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}><span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>{showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></span>
          </label>

          {isRegister ? (
            <label className="native-auth-field">
              <span>Confirm Password</span>
              <span className="native-input-shell"><LockKeyhole aria-hidden="true" /><input type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" autoCapitalize="none" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Confirm your password" disabled={busy} /><button className="native-password-toggle" type="button" onClick={() => setShowConfirmPassword((visible) => !visible)} aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} aria-pressed={showConfirmPassword}>{showConfirmPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></span>
            </label>
          ) : null}

          {!isRegister ? <button className="native-forgot-link" type="button" onClick={() => setForgotNotice(role === "PATIENT" ? "Password reset is not set up yet. Please contact your care team for help signing in." : "Password recovery is not available yet.")}>Forgot Password?</button> : null}
          {forgotNotice ? <p className="native-auth-notice" role="status">{forgotNotice}</p> : null}
          {error ? <div className="native-auth-error" role="alert">{error}</div> : null}

          <button className="native-auth-submit" type="submit" disabled={busy}>
            {isRegister ? <UserRoundPlus aria-hidden="true" /> : <LogIn aria-hidden="true" />}
            <span>{busy ? (isRegister ? "Creating account…" : "Signing in…") : (isRegister ? "Sign Up" : "Sign In")}</span>
          </button>
        </form>

        <div className="native-auth-divider"><span />OR<span /></div>
        <p className="native-auth-switch">
          {isRegister ? "Already have an account?" : `Don't have a ${roleName} account?`}
          <Link to={switchHref}>{isRegister ? " Sign In" : " Sign Up"}</Link>
        </p>
        <div className="native-auth-security">
          <ShieldCheck aria-hidden="true" />
          <p>Your information is protected and only used to provide your SmritiCare services.</p>
        </div>
        <p className="native-auth-note">Authentication uses your existing SmritiCare account.</p>
        <span className="sr-only">Form type: {authKind}</span>
      </div>
    </main>
  );
}
