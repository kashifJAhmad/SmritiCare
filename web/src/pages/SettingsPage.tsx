import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import { BellRing, HeartHandshake, Languages, Plus, ShieldCheck, Wifi } from "lucide-react";
import type { EmergencyContact, UpdateProfileInput } from "../api/types";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthProvider";
import { PageHeading } from "../components/PageHeading";
import { ErrorState, InlineNotice, LoadingState } from "../components/States";
import { useResource } from "../hooks/useResource";

function useContacts(token: string | null) {
  const load = useCallback(async () => {
    if (!token) throw new Error("Please sign in again.");
    const result = await api.contacts(token);
    return result.contacts;
  }, [token]);
  return useResource<EmergencyContact[]>(load);
}

export function SettingsPage() {
  const { user, token, updateProfile } = useAuth();
  const { data: contacts, loading: contactsLoading, error: contactsError, reload: reloadContacts, setData: setContacts } = useContacts(token);
  const [language, setLanguage] = useState(user?.language || "English");
  const [textSize, setTextSize] = useState(user?.textSize || "Normal");
  const [caregiverAccess, setCaregiverAccess] = useState(user?.caregiverAccess ?? false);
  const [gpsSharing, setGpsSharing] = useState(user?.gpsSharing ?? false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [contactForm, setContactForm] = useState({ name: "", relationship: "", phone: "" });
  const [contactBusy, setContactBusy] = useState(false);
  const [contactMessage, setContactMessage] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<"idle" | "checking" | "online" | "error">("idle");
  const [apiMessage, setApiMessage] = useState<string | null>(null);

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setSaveMessage(null);
    setError(null);
    const input: UpdateProfileInput = { language, textSize, caregiverAccess, gpsSharing };
    try {
      await updateProfile(input);
      setSaveMessage("Your preferences have been saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We could not save your preferences.");
    } finally {
      setBusy(false);
    }
  }

  async function addContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setContactBusy(true);
    setContactMessage(null);
    try {
      const result = await api.createContact(token, contactForm);
      setContacts((current) => [...(current || []), result.contact]);
      setContactForm({ name: "", relationship: "", phone: "" });
      setContactMessage("Emergency contact added.");
    } catch (reason) {
      setContactMessage(reason instanceof Error ? reason.message : "We could not add that contact.");
    } finally {
      setContactBusy(false);
    }
  }

  async function checkApi() {
    setApiStatus("checking");
    setApiMessage(null);
    try {
      const result = await api.health();
      setApiStatus(result.success ? "online" : "error");
      setApiMessage(result.message || (result.success ? "Backend is responding." : "Backend health check failed."));
    } catch (reason) {
      setApiStatus("error");
      setApiMessage(reason instanceof Error ? reason.message : "Unable to reach the backend.");
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="MAKE IT YOURS" title="Settings" description="Choose how your SmritiCare space works for you." />

      <form className="panel settings-panel" onSubmit={savePreferences}>
        <div className="panel-heading settings-section-heading"><div><span className="section-kicker">PREFERENCES</span><h2>Comfort and access</h2></div><span className="settings-icon"><Languages aria-hidden="true" /></span></div>
        <div className="settings-field-grid">
          <label className="form-field"><span>Language</span><select value={language} onChange={(event) => setLanguage(event.target.value)}><option>English</option><option>Hindi</option></select><small>The available language list is limited to current profile options.</small></label>
          <label className="form-field"><span>Text size</span><select value={textSize} onChange={(event) => setTextSize(event.target.value)}><option>Normal</option><option>Large</option><option>Extra Large</option></select></label>
        </div>
        <label className="preference-row"><span className="preference-icon"><HeartHandshake aria-hidden="true" /></span><span className="preference-copy"><strong>Caregiver access</strong><small>Allow your connected caregiver to see the care information supported by the backend.</small></span><input className="toggle-control" type="checkbox" checked={caregiverAccess} onChange={(event) => setCaregiverAccess(event.target.checked)} aria-label="Caregiver access" /></label>
        <label className="preference-row"><span className="preference-icon"><Wifi aria-hidden="true" /></span><span className="preference-copy"><strong>Location sharing</strong><small>Save your location-sharing preference on your profile.</small></span><input className="toggle-control" type="checkbox" checked={gpsSharing} onChange={(event) => setGpsSharing(event.target.checked)} aria-label="Location sharing" /></label>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {saveMessage ? <InlineNotice tone="success">{saveMessage}</InlineNotice> : null}
        <div className="form-actions"><button className="button button-primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save preferences"}</button></div>
      </form>

      <section className="panel settings-panel">
        <div className="panel-heading settings-section-heading"><div><span className="section-kicker">PEOPLE YOU TRUST</span><h2>Emergency contacts</h2></div><span className="settings-icon settings-icon-peach"><BellRing aria-hidden="true" /></span></div>
        {contactsLoading ? <LoadingState label="Loading emergency contacts…" /> : contactsError ? <ErrorState message={contactsError} onRetry={reloadContacts} /> : contacts?.length ? <ul className="contact-list">{contacts.map((contact) => <li key={contact.id}><span className="contact-avatar">{contact.name.trim().slice(0, 1).toUpperCase()}</span><span><strong>{contact.name}</strong><small>{contact.relationship} · {contact.phone}</small></span><a href={`tel:${contact.phone}`} className="text-link">Call</a></li>)}</ul> : <p className="muted-copy contact-empty-copy">No emergency contacts are saved yet.</p>}
        <form className="contact-form" onSubmit={addContact}>
          <label className="form-field"><span>Name</span><input required maxLength={100} value={contactForm.name} onChange={(event) => setContactForm((current) => ({ ...current, name: event.target.value }))} placeholder="Contact name" /></label>
          <label className="form-field"><span>Relationship</span><input required maxLength={80} value={contactForm.relationship} onChange={(event) => setContactForm((current) => ({ ...current, relationship: event.target.value }))} placeholder="e.g. Daughter" /></label>
          <label className="form-field"><span>Phone</span><input required type="tel" maxLength={30} value={contactForm.phone} onChange={(event) => setContactForm((current) => ({ ...current, phone: event.target.value }))} placeholder="Phone number" /></label>
          <button className="button button-outline contact-add" type="submit" disabled={contactBusy}><Plus className="h-4 w-4" aria-hidden="true" />{contactBusy ? "Adding…" : "Add contact"}</button>
        </form>
        {contactMessage ? <InlineNotice tone={contactMessage === "Emergency contact added." ? "success" : "warning"}>{contactMessage}</InlineNotice> : null}
      </section>

      <section className="settings-bottom-grid">
        <div className="panel connection-panel"><div className="connection-panel-icon"><ShieldCheck aria-hidden="true" /></div><div><span className="section-kicker">ACCOUNT SECURITY</span><h2>Password and sign-in</h2><p>The backend currently supports sign-in and account creation, but it does not have a password-change or password-reset route.</p></div></div>
        <div className="panel connection-panel api-status-panel"><div className="connection-panel-icon"><Wifi aria-hidden="true" /></div><div><span className="section-kicker">BACKEND CONNECTION</span><h2>Check API status</h2><p>Checks the existing backend health endpoint using the configured API origin.</p>{apiMessage ? <p className={`api-status-copy${apiStatus === "online" ? " api-status-ok" : apiStatus === "error" ? " api-status-error" : ""}`} role="status">{apiMessage}</p> : null}<button type="button" className="button button-soft" onClick={checkApi} disabled={apiStatus === "checking"}>{apiStatus === "checking" ? "Checking…" : "Check connection"}</button></div></div>
      </section>
    </div>
  );
}
