import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import { ArrowUpRight, HeartHandshake, Link2, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import type { CaregiverConnection } from "../api/types";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthProvider";
import { PageHeading } from "../components/PageHeading";
import { EmptyState, ErrorState, InlineNotice, LoadingState } from "../components/States";
import { useResource } from "../hooks/useResource";

interface CareNetworkData {
  patients: CaregiverConnection[];
  caregiver: CaregiverConnection | null;
  patientCode: string | null;
}

export function CaregiverPage() {
  const { token, user } = useAuth();
  const caregiverMode = user?.role === "CAREGIVER";
  const load = useCallback(async (): Promise<CareNetworkData> => {
    if (!token) throw new Error("Please sign in again.");
    if (caregiverMode) {
      const result = await api.patients(token);
      return { patients: result.patients, caregiver: null, patientCode: null };
    }
    const [caregiverResult, codeResult] = await Promise.allSettled([api.caregiver(token), api.patientCode(token)]);
    if (caregiverResult.status === "rejected" && codeResult.status === "rejected") {
      throw caregiverResult.reason;
    }
    return {
      patients: [],
      caregiver: caregiverResult.status === "fulfilled" ? caregiverResult.value.caregiver : null,
      patientCode: codeResult.status === "fulfilled" ? codeResult.value.patientCode : null,
    };
  }, [caregiverMode, token]);
  const { data, loading, error, reload } = useResource(load);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setActionError(null);
    setActionMessage(null);
    try {
      if (caregiverMode) await api.connectPatient(token, code.trim());
      else await api.connectCaregiver(token, code.trim());
      setCode("");
      setActionMessage("Your care connection has been created.");
      reload();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to connect this care relationship.");
    } finally {
      setBusy(false);
    }
  }

  const connectedProfile = data?.caregiver?.caregiver;
  const patients = data?.patients || [];

  return (
    <div className="page-stack">
      <PageHeading eyebrow="PEOPLE WHO CARE" title={caregiverMode ? "Caregiver dashboard" : "Your care network"} description={caregiverMode ? "View the patients linked to your caregiver account." : "Connect with a caregiver you trust to share care support."} />
      {loading ? <LoadingState label="Loading your care network…" /> : error ? <ErrorState message={error} onRetry={reload} /> : (
        <>
          {actionError ? <InlineNotice tone="warning">{actionError}</InlineNotice> : null}
          {actionMessage ? <InlineNotice tone="success">{actionMessage}</InlineNotice> : null}
          <section className="care-network-grid">
            <div className="panel connection-primary-panel">
              <div className="connection-panel-icon connection-panel-icon-large"><HeartHandshake aria-hidden="true" /></div>
              <span className="section-kicker">{caregiverMode ? "YOUR PATIENTS" : "YOUR CAREGIVER"}</span>
              <h2>{caregiverMode ? "Connected patients" : connectedProfile?.fullName || "No caregiver connected yet"}</h2>
              <p>{caregiverMode ? "Care connections come from the existing SmritiCare backend. Patient details are only shown for linked accounts." : connectedProfile ? "This is the caregiver currently linked to your patient account." : "A caregiver can use your patient code to request a connection."}</p>
              {caregiverMode ? patients.length ? <ul className="connected-patient-list">{patients.map((connection) => <li key={connection.id}><span className="contact-avatar">{connection.patient?.fullName?.slice(0, 1).toUpperCase() || "P"}</span><span><strong>{connection.patient?.fullName || "Connected patient"}</strong><small>{connection.patient?.email || "Patient account"}</small></span><Link to="/app/reminders" className="text-link">Reminders <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link></li>)}</ul> : <EmptyState title="No patients connected" description="Use the patient’s permanent connection code to link your caregiver account." /> : connectedProfile ? <div className="connected-profile-detail"><span><UserRound aria-hidden="true" /> {connectedProfile.email}</span>{connectedProfile.phone ? <span><span aria-hidden="true">☎</span> {connectedProfile.phone}</span> : null}</div> : <div className="connect-hint"><UsersRound aria-hidden="true" /><span>Ask your caregiver to connect using your patient code.</span></div>}
              <div className="privacy-note"><ShieldCheck aria-hidden="true" /><span>Caregiver access is enforced by the existing backend connection checks.</span></div>
            </div>

            <div className="panel connect-panel">
              <span className="section-kicker">CONNECT SAFELY</span>
              <h2>{caregiverMode ? "Connect a patient" : "Connect a caregiver"}</h2>
              <p>{caregiverMode ? "Enter a patient’s permanent code. Ask them to share it with you directly." : "Enter the invitation code your caregiver shared with you."}</p>
              {user?.role === "PATIENT" && data?.patientCode ? <div className="patient-code-card"><span>Your patient code</span><strong>{data.patientCode}</strong><small>Share this code only with the caregiver you want to connect.</small></div> : null}
              <form className="connect-code-form" onSubmit={connect}>
                <label className="form-field"><span>{caregiverMode ? "Patient code" : "Caregiver invitation code"}</span><input required maxLength={32} autoCapitalize="characters" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="Enter connection code" /></label>
                <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Connecting…" : "Connect"}<Link2 className="h-4 w-4" aria-hidden="true" /></button>
              </form>
            </div>
          </section>

          <section className="care-network-info"><div className="care-network-info-icon"><HeartHandshake aria-hidden="true" /></div><div><span className="section-kicker">A NOTE ABOUT SHARING</span><p>Connecting accounts enables only the data access defined by SmritiCare’s backend. You can review profile preferences in <Link to="/app/settings" className="text-link">Settings</Link>.</p></div></section>
        </>
      )}
    </div>
  );
}
