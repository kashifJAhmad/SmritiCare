import { useCallback, useEffect, useState } from "react";
import { Clock3, MapPin, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { CaregiverConnection } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { PageHeading } from "../components/PageHeading";
import { EmptyState, ErrorState, InlineNotice, LoadingState } from "../components/States";
import { useResource } from "../hooks/useResource";

function useCarePatients(token: string | null) {
  const load = useCallback(async () => {
    if (!token) throw new Error("Please sign in again.");
    return (await api.patients(token)).patients;
  }, [token]);
  return useResource<CaregiverConnection[]>(load, 30_000);
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function LocationPage() {
  const { user, token } = useAuth();
  const { data: patients, loading: patientsLoading, error: patientsError, reload: reloadPatients } = useCarePatients(token);
  const [patientId, setPatientId] = useState("");
  const [historyStart, setHistoryStart] = useState(() => new Date(Date.now() - 6 * 24 * 60 * 60_000).toISOString().slice(0, 10));
  const [historyEnd, setHistoryEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const loadLocation = useCallback(async () => {
    if (!token) throw new Error("Please sign in again.");
    if (!patientId) return null;
    return api.patientLocation(token, patientId);
  }, [patientId, token]);
  const { data: location, loading, error, reload } = useResource(loadLocation, 30_000);
  const loadHistory = useCallback(async () => {
    if (!token) throw new Error("Please sign in again.");
    if (!patientId) return [];
    const from = new Date(`${historyStart}T00:00:00`).toISOString();
    const to = new Date(`${historyEnd}T23:59:59.999`).toISOString();
    return (await api.patientLocationHistory(token, patientId, from, to)).locations;
  }, [historyEnd, historyStart, patientId, token]);
  const { data: history, loading: historyLoading, error: historyError, reload: reloadHistory } = useResource(loadHistory, 30_000);

  useEffect(() => {
    if (!patients) return;
    setPatientId((current) => patients.some((item) => item.patientId === current || item.patient?.id === current)
      ? current
      : patients[0]?.patientId || patients[0]?.patient?.id || "");
  }, [patients]);

  if (user?.role !== "CAREGIVER") {
    return <div className="page-stack"><PageHeading eyebrow="PRIVATE LOCATION" title="Patient location" description="Location is visible only to an authorized caregiver when the patient has enabled sharing." /><section className="panel"><EmptyState title="Caregiver view only" description="Sign in with a caregiver account to view a connected patient’s shared location." /></section></div>;
  }

  const selected = patients?.find((item) => item.patientId === patientId || item.patient?.id === patientId);
  return (
    <div className="page-stack">
      <PageHeading eyebrow="PRIVATE LOCATION" title="Patient location" description="View the latest location and records reported by the patient’s device while sharing was enabled. Updates depend on Android permissions, app state, GPS and connectivity." />
      {patientsLoading ? <LoadingState label="Loading connected patients…" /> : patientsError ? <ErrorState message={patientsError} onRetry={reloadPatients} /> : !patients?.length ? <section className="panel"><EmptyState title="No connected patients" description="Connect a patient before viewing location sharing." action={<Link className="button button-soft" to="/app/caregiver">Open care network</Link>} /></section> : (
        <>
          <label className="form-field patient-picker"><span>Patient</span><select value={patientId} onChange={(event) => setPatientId(event.target.value)}><option value="">Choose a connected patient</option>{patients.map((item) => <option key={item.id} value={item.patientId}>{item.patient?.fullName || "Connected patient"}</option>)}</select></label>
          {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <LoadingState label="Checking shared location…" /> : location ? (
            <section className="panel location-status-panel">
              <div className="panel-heading"><div><span className="section-kicker">{selected?.patient?.fullName || "CONNECTED PATIENT"}</span><h2>{location.available ? "Latest shared location" : "Location not available"}</h2></div><span className={`status-chip ${location.available ? "status-active" : "status-acknowledged"}`}>{location.available ? "Sharing" : "Not shared"}</span></div>
              <InlineNotice tone={location.available ? "success" : "info"}>{location.message}</InlineNotice>
              {location.available && location.location ? <div className="location-coordinate-grid"><div><MapPin aria-hidden="true" /><span>Latitude</span><strong>{location.location.latitude.toFixed(6)}</strong></div><div><MapPin aria-hidden="true" /><span>Longitude</span><strong>{location.location.longitude.toFixed(6)}</strong></div><div><Clock3 aria-hidden="true" /><span>Last updated</span><strong>{formatDate(location.location.updatedAt)}</strong></div><div><ShieldCheck aria-hidden="true" /><span>Accuracy</span><strong>{location.location.accuracy == null ? "Not reported" : `±${Math.round(location.location.accuracy)} m`}</strong></div></div> : null}
              <p className="memory-privacy-note"><ShieldCheck aria-hidden="true" />This page reads location records only. It does not request location from the patient’s device or start tracking.</p>
            </section>
          ) : <section className="panel"><EmptyState title="Choose a patient" description="Select a connected patient to check whether a location has been shared." /></section>}
          {selected ? <section className="panel location-history-panel">
            <div className="panel-heading"><div><span className="section-kicker">RECORDED LOCATIONS</span><h2>Location history</h2></div><span className="status-chip">Up to 30 days</span></div>
            <div className="location-history-filters"><label className="form-field"><span>From</span><input type="date" value={historyStart} max={historyEnd} onChange={(event) => setHistoryStart(event.target.value)} /></label><label className="form-field"><span>To</span><input type="date" value={historyEnd} min={historyStart} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setHistoryEnd(event.target.value)} /></label></div>
            {historyLoading ? <LoadingState label="Loading location history…" /> : historyError ? <ErrorState message={historyError} onRetry={reloadHistory} /> : !history?.length ? <EmptyState title="No location records in this period" description="Only real records sent by the patient device are shown." /> : <ol className="location-history-list">{history.map((item) => <li key={item.id}><span className="location-history-dot" /><div><strong>{formatDate(item.recordedAt)}</strong><small>{item.accuracy == null ? "Accuracy not reported" : `Accuracy ±${Math.round(item.accuracy)} m`}{item.source ? ` · ${item.source}` : ""}</small><span>{item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}</span></div><a className="text-link" href={`https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`} target="_blank" rel="noreferrer">Open map</a></li>)}</ol>}
            <p className="memory-privacy-note"><ShieldCheck aria-hidden="true" />Map links open only when selected and share that coordinate with Google Maps. The history is restricted to connected caregivers while patient location sharing remains enabled.</p>
          </section> : null}
        </>
      )}
    </div>
  );
}
