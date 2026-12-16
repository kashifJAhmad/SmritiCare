import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ArrowUpRight, HeartHandshake, Link2, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import type { CaregiverConnection, CaregiverConnectionRequest } from "../api/types";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthProvider";
import { PageHeading } from "../components/PageHeading";
import { EmptyState, ErrorState, InlineNotice, LoadingState } from "../components/States";
import { useResource } from "../hooks/useResource";

interface CareNetworkData {
  patients: CaregiverConnection[];
  caregiver: CaregiverConnection | null;
  patientCode: string | null;
  requests: CaregiverConnectionRequest[];
}

export function CaregiverPage() {
  const { token, user } = useAuth();
  const caregiverMode = user?.role === "CAREGIVER";
  const load = useCallback(async (): Promise<CareNetworkData> => {
    if (!token) throw new Error("Please sign in again.");
    if (caregiverMode) {
      const [result, requestResult] = await Promise.all([api.patients(token), api.connectionRequests(token, "outgoing")]);
      return { patients: result.patients, caregiver: null, patientCode: null, requests: requestResult.requests.filter((item) => item.status === "PENDING") };
    }
    const [caregiverResult, codeResult, requestResult] = await Promise.allSettled([api.caregiver(token), api.patientCode(token), api.connectionRequests(token, "incoming")]);
    if (caregiverResult.status === "rejected" && codeResult.status === "rejected" && requestResult.status === "rejected") {
      throw caregiverResult.reason;
    }
    return {
      patients: [],
      caregiver: caregiverResult.status === "fulfilled" ? caregiverResult.value.caregiver : null,
      patientCode: codeResult.status === "fulfilled" ? codeResult.value.patientCode : null,
      requests: requestResult.status === "fulfilled" ? requestResult.value.requests.filter((item) => item.status === "PENDING") : [],
    };
  }, [caregiverMode, token]);
  const { data, loading, error, reload, setData } = useResource(load, 30_000);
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
      setActionMessage(caregiverMode
        ? "Request sent. The patient must accept it before a connection is created."
        : "Your caregiver connection has been created.");
      setData(await load());
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to connect this care relationship.");
    } finally {
      setBusy(false);
    }
  }

  async function actionRequest(requestId: string, action: "accept" | "reject" | "cancel") {
    if (!token) return;
    setBusy(true); setActionError(null); setActionMessage(null);
    try {
      await api.actionConnectionRequest(token, requestId, action);
      setData(await load());
      setActionMessage(action === "accept" ? "Caregiver request accepted." : action === "reject" ? "Caregiver request declined." : "Request cancelled.");
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : "Unable to update this request."); }
    finally { setBusy(false); }
  }

  async function disconnect(connectionId: string, personName: string) {
    if (!token || !connectionId || !window.confirm(`Disconnect ${personName}? Their memories and reminders will remain saved.`)) return;
    setBusy(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await api.disconnectConnection(token, connectionId);
      setData(await load());
      setActionMessage(`${personName} has been disconnected. Their records were not deleted.`);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to disconnect this care relationship.");
    } finally {
      setBusy(false);
    }
  }

  const connectedProfile = data?.caregiver?.caregiver;
  const patients = data?.patients || [];
  const requests = data?.requests || [];

  return (
    <div className="page-stack">
      <PageHeading eyebrow="PEOPLE WHO CARE" title={caregiverMode ? "Caregiver dashboard" : "Your care network"} description={caregiverMode ? "View the patients linked to your caregiver account." : "Connect with a caregiver you trust to share care support."} />
      {loading ? <LoadingState label="Loading your care networkâ€¦" /> : error ? <ErrorState message={error} onRetry={reload} /> : (
        <>
          {actionError ? <InlineNotice tone="warning">{actionError}</InlineNotice> : null}
          {actionMessage ? <InlineNotice tone="success">{actionMessage}</InlineNotice> : null}
          {requests.length ? <section className="panel"><span className="section-kicker">CONNECTION REQUESTS</span><h2>{caregiverMode ? "Requests awaiting patient consent" : "Caregiver requests"}</h2><ul className="connected-patient-list">{requests.map((request) => <li key={request.id}><span className="contact-avatar">{(caregiverMode ? request.patient?.fullName : request.caregiver?.fullName)?.slice(0, 1).toUpperCase() || "C"}</span><span><strong>{caregiverMode ? request.patient?.fullName || "Patient" : request.caregiver?.fullName || "Caregiver"}</strong><small>Requested {new Date(request.requestedAt).toLocaleDateString()}</small></span>{caregiverMode ? <button type="button" className="text-link text-link-danger" disabled={busy} onClick={() => void actionRequest(request.id, "cancel")}>Cancel</button> : <><button type="button" className="button button-primary" disabled={busy} onClick={() => void actionRequest(request.id, "accept")}>Accept</button><button type="button" className="text-link text-link-danger" disabled={busy} onClick={() => void actionRequest(request.id, "reject")}>Decline</button></>}</li>)}</ul></section> : null}
          {caregiverMode && patients.length ? <PatientCareRecords token={token} patients={patients} /> : null}
          <section className="care-network-grid">
            <div className="panel connection-primary-panel">
              <div className="connection-panel-icon connection-panel-icon-large"><HeartHandshake aria-hidden="true" /></div>
              <span className="section-kicker">{caregiverMode ? "YOUR PATIENTS" : "YOUR CAREGIVER"}</span>
              <h2>{caregiverMode ? "Connected patients" : connectedProfile?.fullName || "No caregiver connected yet"}</h2>
              <p>{caregiverMode ? "Care connections come from the existing SmritiCare backend. Patient details are only shown for linked accounts." : connectedProfile ? "This is the caregiver currently linked to your patient account." : "A caregiver can use your patient code to request a connection."}</p>
              {caregiverMode ? patients.length ? <ul className="connected-patient-list">{patients.map((connection) => <li key={connection.id}><span className="contact-avatar">{connection.patient?.fullName?.slice(0, 1).toUpperCase() || "P"}</span><span><strong>{connection.patient?.fullName || "Connected patient"}</strong><small>{connection.patient?.email || "Patient account"}</small></span><Link to="/app/reminders" className="text-link">Reminders <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link><button type="button" className="text-link text-link-danger" disabled={busy} onClick={() => void disconnect(connection.id, connection.patient?.fullName || "this patient")}>Disconnect</button></li>)}</ul> : <EmptyState title="No patients connected" description="Use the patientâ€™s permanent connection code to link your caregiver account." /> : connectedProfile ? <div className="connected-profile-detail"><span><UserRound aria-hidden="true" /> {connectedProfile.email}</span>{connectedProfile.phone ? <span><span aria-hidden="true">â˜Ž</span> {connectedProfile.phone}</span> : null}<button type="button" className="text-link text-link-danger" disabled={busy} onClick={() => void disconnect(data?.caregiver?.id || "", connectedProfile.fullName || "your caregiver")}>Disconnect caregiver</button></div> : <div className="connect-hint"><UsersRound aria-hidden="true" /><span>Ask your caregiver to connect using your patient code.</span></div>}
              <div className="privacy-note"><ShieldCheck aria-hidden="true" /><span>Connecting does not bypass the patientâ€™s separate Caregiver access consent setting.</span></div>
            </div>

            <div className="panel connect-panel">
              <span className="section-kicker">CONNECT SAFELY</span>
              <h2>{caregiverMode ? "Connect a patient" : "Connect a caregiver"}</h2>
              <p>{caregiverMode ? "Enter a patientâ€™s permanent code. Ask them to share it with you directly." : "Enter the invitation code your caregiver shared with you."}</p>
              {user?.role === "PATIENT" && data?.patientCode ? <div className="patient-code-card"><span>Your patient code</span><strong>{data.patientCode}</strong><small>Share this code only with the caregiver you want to connect.</small></div> : null}
              <form className="connect-code-form" onSubmit={connect}>
                <label className="form-field"><span>{caregiverMode ? "Patient code" : "Caregiver invitation code"}</span><input required maxLength={32} autoCapitalize="characters" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="Enter connection code" /></label>
                <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Connectingâ€¦" : "Connect"}<Link2 className="h-4 w-4" aria-hidden="true" /></button>
              </form>
            </div>
          </section>

          <section className="care-network-info"><div className="care-network-info-icon"><HeartHandshake aria-hidden="true" /></div><div><span className="section-kicker">A NOTE ABOUT SHARING</span><p>Connecting accounts enables only the data access defined by SmritiCareâ€™s backend. You can review profile preferences in <Link to="/app/settings" className="text-link">Settings</Link>.</p></div></section>
        </>
      )}
    </div>
  );
}

function PatientCareRecords({ token, patients }: { token: string | null; patients: CaregiverConnection[] }) {
  const [patientId, setPatientId] = useState("");
  const [observations, setObservations] = useState<Array<{ id: string; text: string; category: string | null; createdAt: string }>>([]);
  const [observationAudit, setObservationAudit] = useState<Record<string, Array<{ id: string; recordType: string; reason: string | null; createdAt: string }>>>({});
  const [assessments, setAssessments] = useState<Array<{ id: string; score: number | null; category: string; notes: string | null; reason: string; recordedAt: string }>>([]);
  const [audit, setAudit] = useState<Array<{ id: string; recordType: string; reason: string; createdAt: string }>>([]);
  const [text, setText] = useState("");
  const [category, setCategory] = useState("Daily activity");
  const [assessmentCategory, setAssessmentCategory] = useState("Daily activity");
  const [assessmentScore, setAssessmentScore] = useState("");
  const [assessmentReason, setAssessmentReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { if (patients.length && !patients.some((item) => item.patientId === patientId)) setPatientId(patients[0].patientId); }, [patientId, patients]);
  const reload = useCallback(async () => {
    if (!token || !patientId) return;
    const [notes, scores, changes] = await Promise.all([api.caregiverObservations(token, patientId), api.caregiverAssessments(token, patientId), api.assessmentAudit(token, patientId)]);
    setObservations(notes.observations); setAssessments(scores.assessments); setAudit(changes.audit);
  }, [patientId, token]);
  useEffect(() => { setError(null); void reload().catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to load patient care records.")); }, [reload]);
  async function addObservation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!token || !patientId) return; setBusy(true); setError(null); setMessage(null);
    try { await api.createCaregiverObservation(token, patientId, { text, category }); setText(""); await reload(); setMessage("Private observation saved."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save observation."); } finally { setBusy(false); }
  }
  async function toggleObservationAudit(id: string) {
    if (!token) return;
    if (observationAudit[id]) { setObservationAudit((current) => { const next = { ...current }; delete next[id]; return next; }); return; }
    setBusy(true); setError(null);
    try { const result = await api.caregiverObservationAudit(token, patientId, id); setObservationAudit((current) => ({ ...current, [id]: result.audit })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load private observation history."); }
    finally { setBusy(false); }
  }
  async function addAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!token || !patientId) return; setBusy(true); setError(null); setMessage(null);
    try { await api.createCaregiverAssessment(token, patientId, { category: assessmentCategory, score: assessmentScore === "" ? null : Number(assessmentScore), reason: assessmentReason }); setAssessmentScore(""); setAssessmentReason(""); await reload(); setMessage("Caregiver assessment saved and recorded in the audit history."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save assessment."); } finally { setBusy(false); }
  }
  return <section className="panel caregiver-records-panel">
    <div className="panel-heading"><div><span className="section-kicker">PRIVATE CARE NOTES</span><h2>Patient observations and assessments</h2></div><label className="form-field patient-picker"><span>Patient</span><select value={patientId} onChange={(event) => setPatientId(event.target.value)}>{patients.map((item) => <option key={item.id} value={item.patientId}>{item.patient?.fullName || "Connected patient"}</option>)}</select></label></div>
    {error ? <InlineNotice tone="warning">{error}</InlineNotice> : null}{message ? <InlineNotice tone="success">{message}</InlineNotice> : null}
    <div className="care-record-grid"><form className="form-grid" onSubmit={addObservation}><h3>Caregiver observation</h3><p>Visible only to you. This is a private care note, not a medical diagnosis.</p><label className="form-field"><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option>Daily activity</option><option>Memory</option><option>Behaviour</option><option>General care</option></select></label><label className="form-field form-span-two"><span>Observation</span><textarea required minLength={1} maxLength={5000} value={text} onChange={(event) => setText(event.target.value)} /></label><button className="button button-primary" disabled={busy}>Save private observation</button></form>
    <form className="form-grid" onSubmit={addAssessment}><h3>Caregiver assessment</h3><p>Separate from game scores. Any score entered is a caregiver record, not a clinically validated test.</p><label className="form-field"><span>Category</span><select value={assessmentCategory} onChange={(event) => setAssessmentCategory(event.target.value)}><option>Daily activity</option><option>Memory</option><option>Attention</option><option>General care</option></select></label><label className="form-field"><span>Optional score (0â€“100)</span><input type="number" min="0" max="100" value={assessmentScore} onChange={(event) => setAssessmentScore(event.target.value)} /></label><label className="form-field form-span-two"><span>Reason for recording</span><textarea required maxLength={2000} value={assessmentReason} onChange={(event) => setAssessmentReason(event.target.value)} /></label><button className="button button-primary" disabled={busy}>Save assessment</button></form></div>
    <div className="care-record-columns"><div><h3>Observation history</h3>{observations.length ? observations.map((item) => <article className="care-record-item" key={item.id}><span className="section-kicker">{item.category || "GENERAL"}</span><p>{item.text}</p><time>{new Date(item.createdAt).toLocaleString()}</time><button type="button" className="text-link" disabled={busy} onClick={() => void toggleObservationAudit(item.id)}>{observationAudit[item.id] ? "Hide edit history" : "View edit history"}</button>{observationAudit[item.id]?.map((entry) => <p className="care-record-audit" key={entry.id}>{entry.recordType.replaceAll("_", " ")}{entry.reason ? ` · ${entry.reason}` : ""} · {new Date(entry.createdAt).toLocaleString()}</p>) }<button type="button" className="text-link text-link-danger" disabled={busy} onClick={async () => { if (!token || !window.confirm("Delete this private observation?")) return; setBusy(true); try { await api.deleteCaregiverObservation(token, patientId, item.id); await reload(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete observation."); } finally { setBusy(false); } }}>Delete</button></article>) : <EmptyState title="No private observations" description="Observations you add will be visible only to your caregiver account." />}</div><div><h3>Caregiver assessments</h3>{assessments.length ? assessments.map((item) => <article className="care-record-item" key={item.id}><span className="section-kicker">{item.category}</span><p>{item.score == null ? "No score entered" : `Caregiver-entered score: ${item.score}/100`}{item.notes ? ` Â· ${item.notes}` : ""}</p><small>{item.reason}</small><time>{new Date(item.recordedAt).toLocaleString()}</time><button type="button" className="text-link" disabled={busy} onClick={async () => { if (!token) return; const reason = window.prompt("Reason for correcting this assessment:"); if (!reason?.trim()) return; const entered = window.prompt("Correct score (0â€“100), or leave blank:", item.score == null ? "" : String(item.score)); if (entered === null) return; const score = entered.trim() === "" ? null : Number(entered); setBusy(true); try { await api.updateCaregiverAssessment(token, patientId, item.id, { score, category: item.category, notes: item.notes || "", reason }); await reload(); } catch (failure) { setError(failure instanceof Error ? failure.message : "Unable to correct assessment."); } finally { setBusy(false); } }}>Correct assessment (audited)</button></article>) : <EmptyState title="No caregiver assessments" description="Game scores remain separate and unchanged." />}<h3>Assessment audit history</h3>{audit.map((item) => <p className="care-record-audit" key={item.id}>{item.recordType.replaceAll("_", " ")} Â· {item.reason} Â· {new Date(item.createdAt).toLocaleString()}</p>)}</div></div>
  </section>;
}
