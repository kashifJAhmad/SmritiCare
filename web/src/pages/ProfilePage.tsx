import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  Camera,
  Copy,
  FileHeart,
  HeartPulse,
  Home,
  ImagePlus,
  Languages,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { CaregiverConnection, EmergencyContact, UpdateProfileInput, UserProfile } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { InlineNotice } from "../components/States";

interface ProfileForm {
  fullName: string;
  age: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  address: string;
  city: string;
  bloodGroup: string;
  medicalNotes: string;
  caregiverName: string;
  caregiverAccess: boolean;
  gpsSharing: boolean;
  language: string;
  textSize: string;
}

const blankForm: ProfileForm = {
  fullName: "", age: "", dateOfBirth: "", gender: "", phone: "", address: "", city: "",
  bloodGroup: "", medicalNotes: "", caregiverName: "", caregiverAccess: false,
  gpsSharing: false, language: "English", textSize: "Normal",
};

function toForm(user: UserProfile): ProfileForm {
  return {
    fullName: user.fullName || "",
    age: user.age == null ? "" : String(user.age),
    dateOfBirth: user.dateOfBirth ? user.dateOfBirth.slice(0, 10) : "",
    gender: user.gender || "",
    phone: user.phone || "",
    address: user.address || "",
    city: user.city || "",
    bloodGroup: user.bloodGroup || "",
    medicalNotes: user.medicalNotes || "",
    caregiverName: user.caregiverName || "",
    caregiverAccess: user.caregiverAccess,
    gpsSharing: user.gpsSharing,
    language: user.language || "English",
    textSize: user.textSize || "Normal",
  };
}

function displayValue(value: string | null | undefined): string {
  return value?.trim() || "Not provided";
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not provided"
    : new Intl.DateTimeFormat(undefined, { year: "numeric", month: "long", day: "numeric" }).format(date);
}

function initials(value: string): string {
  const letters = value.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase());
  return letters.join("") || "SC";
}

function ProfileSection({ icon: Icon, title, subtitle, children }: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="mobile-profile-card" aria-label={title}>
      <div className="mobile-profile-section-heading">
        <span className="mobile-profile-section-icon"><Icon aria-hidden="true" /></span>
        <div><h2>{title}</h2><p>{subtitle}</p></div>
      </div>
      <div className="mobile-profile-divider" />
      {children}
    </section>
  );
}

function ProfileRow({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="mobile-profile-row">
      <span className="mobile-profile-row-icon"><Icon aria-hidden="true" /></span>
      <div><span className="mobile-profile-row-label">{label}</span><strong className="mobile-profile-row-value">{value}</strong></div>
    </div>
  );
}

function mediaSource(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return api.assetUrl(value);
  } catch {
    return null;
  }
}

export function ProfilePage() {
  const { user, token, updateProfile, refreshProfile, setProfileImageUrl } = useAuth();
  const [form, setForm] = useState<ProfileForm>(blankForm);
  const [editOpen, setEditOpen] = useState(false);
  const [photoActionsOpen, setPhotoActionsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [photoUnavailable, setPhotoUnavailable] = useState(false);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [patientCode, setPatientCode] = useState("");
  const [caregiver, setCaregiver] = useState<CaregiverConnection | null>(null);
  const [patients, setPatients] = useState<CaregiverConnection[]>([]);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedError, setRelatedError] = useState<string | null>(null);
  const [sharingBusy, setSharingBusy] = useState(false);
  const galleryInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const photoRefreshTried = useRef(false);

  const isPatient = user?.role === "PATIENT";
  const userId = user?.id;
  const userRole = user?.role;
  const photoUrl = mediaSource(user?.profileImageUrl);

  const loadRelatedProfileData = useCallback(async () => {
    if (!token || !userId || !userRole) return;
    setRelatedLoading(true);
    setRelatedError(null);

    try {
      const contactRequest = api.contacts(token);
      if (userRole === "PATIENT") {
        const [codeResult, caregiverResult, contactsResult] = await Promise.allSettled([
          api.patientCode(token), api.caregiver(token), contactRequest,
        ]);
        if (codeResult.status === "fulfilled") setPatientCode(codeResult.value.patientCode || "");
        else setPatientCode("");
        if (caregiverResult.status === "fulfilled") setCaregiver(caregiverResult.value.caregiver);
        else setCaregiver(null);
        if (contactsResult.status === "fulfilled") setContacts(contactsResult.value.contacts || []);
        else setContacts([]);
        if ([codeResult, caregiverResult, contactsResult].some((result) => result.status === "rejected")) {
          setRelatedError("Some profile details could not be loaded.");
        }
      } else {
        const [patientsResult, contactsResult] = await Promise.allSettled([api.patients(token), contactRequest]);
        if (patientsResult.status === "fulfilled") setPatients(patientsResult.value.patients || []);
        else setPatients([]);
        if (contactsResult.status === "fulfilled") setContacts(contactsResult.value.contacts || []);
        else setContacts([]);
        if ([patientsResult, contactsResult].some((result) => result.status === "rejected")) {
          setRelatedError("Some profile details could not be loaded.");
        }
      }
    } finally {
      setRelatedLoading(false);
    }
  }, [token, userId, userRole]);

  useEffect(() => {
    void loadRelatedProfileData();
  }, [loadRelatedProfileData]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setEditOpen(false);
        setPhotoActionsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function openEditor() {
    if (user) setForm(toForm(user));
    setError(null);
    setMessage(null);
    setEditOpen(true);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const age = form.age.trim() ? Number(form.age) : null;
    if (age !== null && (!Number.isInteger(age) || age < 0 || age > 130)) {
      setError("Enter an age between 0 and 130, or leave it blank.");
      return;
    }
    if (!form.fullName.trim()) {
      setError("Full name is required.");
      return;
    }

    const input: UpdateProfileInput = {
      fullName: form.fullName.trim(),
      age,
      dateOfBirth: form.dateOfBirth || null,
      gender: form.gender.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      city: form.city.trim() || null,
      bloodGroup: form.bloodGroup.trim() || null,
      medicalNotes: form.medicalNotes.trim() || null,
      caregiverName: form.caregiverName.trim() || null,
      caregiverAccess: form.caregiverAccess,
      gpsSharing: form.gpsSharing,
      language: form.language.trim() || "English",
      textSize: form.textSize,
    };

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await updateProfile(input);
      setForm(toForm(updated));
      setMessage("Your profile has been saved.");
      setEditOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    setPhotoActionsOpen(false);
    if (!file || !user || !token) return;
    setPhotoError(null);
    setPhotoMessage(null);
    if (!(["image/jpeg", "image/png", "image/webp"] as string[]).includes(file.type)) {
      setPhotoError("Choose a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      setPhotoError("Profile images must be no larger than 5 MB.");
      return;
    }

    setPhotoBusy(true);
    try {
      const imageUrl = await api.uploadProfileImage(token, file, user.id);
      setProfileImageUrl(imageUrl);
      photoRefreshTried.current = false;
      setPhotoUnavailable(false);
      setPhotoMessage("Your profile photo has been updated.");
    } catch (reason) {
      setPhotoError(reason instanceof Error ? reason.message : "Unable to upload your profile photo.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    if (!user) return;
    setPhotoBusy(true);
    setPhotoError(null);
    setPhotoMessage(null);
    try {
      // The existing profile API clears the reference; it does not delete the S3 object.
      await updateProfile({ profileImageUrl: null });
      photoRefreshTried.current = false;
      setPhotoUnavailable(false);
      setPhotoActionsOpen(false);
      setPhotoMessage("Your profile photo has been removed.");
    } catch (reason) {
      setPhotoError(reason instanceof Error ? reason.message : "Unable to remove your profile photo.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function refreshPhotoAfterError() {
    if (photoRefreshTried.current) {
      setPhotoUnavailable(true);
      return;
    }
    photoRefreshTried.current = true;
    try {
      const updated = await refreshProfile();
      if (!updated.profileImageUrl || updated.profileImageUrl === user?.profileImageUrl) setPhotoUnavailable(true);
    } catch {
      setPhotoUnavailable(true);
    }
  }

  useEffect(() => {
    if (user?.profileImageUrl && !photoUrl) void refreshPhotoAfterError();
  }, [photoUrl, user?.profileImageUrl]);

  async function copyPatientCode() {
    if (!patientCode) return;
    try {
      await navigator.clipboard.writeText(patientCode);
      setCopyMessage("Patient code copied.");
    } catch {
      setCopyMessage("Copy is unavailable in this browser. Select the code to copy it.");
    }
  }

  async function changeCaregiverAccess(enabled: boolean) {
    setSharingBusy(true);
    try {
      await updateProfile({ caregiverAccess: enabled });
    } catch (reason) {
      setRelatedError(reason instanceof Error ? reason.message : "Unable to update caregiver access.");
    } finally {
      setSharingBusy(false);
    }
  }

  if (!user) return null;

  const displayName = user.fullName || "SmritiCare member";

  return (
    <div className="mobile-profile-page">
      <header className="mobile-profile-topbar">
        <Link className="mobile-profile-back" to="/app" aria-label="Back to dashboard"><ArrowLeft aria-hidden="true" /></Link>
        <div><span className="mobile-profile-eyebrow">YOUR ACCOUNT</span><h1>My Profile</h1></div>
        <button className="mobile-profile-edit-trigger" type="button" onClick={openEditor}><UserRound aria-hidden="true" /><span>Edit profile</span></button>
      </header>

      {message ? <InlineNotice tone="success">{message}</InlineNotice> : null}
      {error && !editOpen ? <InlineNotice tone="warning">{error}</InlineNotice> : null}

      <section className="mobile-profile-hero" aria-label="Profile summary">
        <button className="mobile-profile-avatar-button" type="button" onClick={() => setPhotoActionsOpen(true)} aria-label="Change profile photo" disabled={photoBusy}>
          {photoUrl && !photoUnavailable ? <img className="mobile-profile-avatar-image" src={photoUrl} alt={`${displayName} profile`} onError={() => { void refreshPhotoAfterError(); }} onLoad={() => { photoRefreshTried.current = false; setPhotoUnavailable(false); }} /> : <span className="mobile-profile-avatar-initials">{initials(displayName)}</span>}
          <span className="mobile-profile-camera-badge"><Camera aria-hidden="true" /></span>
        </button>
        <h2>{displayName}</h2>
        <p className="mobile-profile-email"><Mail aria-hidden="true" />{user.email}</p>
        <span className="mobile-profile-member-badge"><BadgeCheck aria-hidden="true" />SmritiCare Member</span>
        <span className="mobile-profile-role">{user.role === "PATIENT" ? "Patient account" : "Caregiver account"}</span>
        {photoError || photoMessage ? <div className="mobile-profile-photo-feedback">{photoError ? <span role="alert">{photoError}</span> : <span role="status">{photoMessage}</span>}</div> : null}
      </section>

      <div className="mobile-profile-grid">
        <ProfileSection icon={UserRound} title="Personal Information" subtitle="Your basic personal details">
          <div className="mobile-profile-info-grid">
            <ProfileRow icon={UserRound} label="Full Name" value={displayName} />
            <ProfileRow icon={CalendarDays} label="Date of Birth" value={formatDate(user.dateOfBirth)} />
            <ProfileRow icon={Activity} label="Age" value={user.age == null ? "Not provided" : `${user.age} years`} />
            <ProfileRow icon={UsersRound} label="Gender" value={displayValue(user.gender)} />
            <ProfileRow icon={Phone} label="Phone" value={displayValue(user.phone)} />
          </div>
        </ProfileSection>

        <ProfileSection icon={HeartPulse} title="Health Information" subtitle="Important information for your care">
          <div className="mobile-profile-info-grid">
            <ProfileRow icon={HeartPulse} label="Blood Group" value={displayValue(user.bloodGroup)} />
            <ProfileRow icon={MapPin} label="City" value={displayValue(user.city)} />
            <ProfileRow icon={Home} label="Address" value={displayValue(user.address)} />
          </div>
          <div className="mobile-profile-notes"><div><FileHeart aria-hidden="true" /><strong>Medical Notes</strong></div><p>{displayValue(user.medicalNotes)}</p></div>
        </ProfileSection>

        {isPatient ? (
          <ProfileSection icon={ShieldCheck} title="My Patient Code" subtitle="Share this code with your caregiver">
            <p className="mobile-profile-info-callout">Your patient code identifies your SmritiCare account. Give this code to your caregiver so they can connect from their dashboard.</p>
            <div className="mobile-profile-code-box"><div><span>Patient Code</span><strong>{relatedLoading ? "Loading…" : patientCode || "Unavailable"}</strong></div><button type="button" className="mobile-profile-primary-button" onClick={() => { void copyPatientCode(); }} disabled={!patientCode}><Copy aria-hidden="true" />Copy code</button></div>
            {copyMessage ? <p className="mobile-profile-inline-status" role="status">{copyMessage}</p> : null}
            <div className="mobile-profile-sharing-row"><div><strong>Caregiver Access</strong><span>Allow your connected caregiver to access care information.</span></div><input type="checkbox" role="switch" aria-label="Caregiver access" checked={user.caregiverAccess} disabled={sharingBusy} onChange={(event) => { void changeCaregiverAccess(event.target.checked); }} /></div>
          </ProfileSection>
        ) : (
          <ProfileSection icon={UsersRound} title="Connected Patients" subtitle="People linked to your caregiver account">
            {relatedLoading ? <p className="mobile-profile-muted">Loading your care network…</p> : patients.length ? <ul className="mobile-profile-connected-list">{patients.map((connection) => <li key={connection.id}><span className="mobile-profile-small-avatar">{initials(connection.patient?.fullName || "Patient")}</span><span><strong>{connection.patient?.fullName || "Connected patient"}</strong><small>{connection.patient?.email || "Patient account"}</small></span><BadgeCheck aria-label="Connected" /></li>)}</ul> : <div className="mobile-profile-empty">No patients are connected yet. Open the care network to connect an account.</div>}
            <Link className="mobile-profile-inline-link" to="/app/caregiver">Open care network</Link>
          </ProfileSection>
        )}

        <ProfileSection icon={UsersRound} title={isPatient ? "Caregiver" : "Your Care Settings"} subtitle={isPatient ? "Your connected caregiver" : "Preferences used by your care team"}>
          {isPatient ? caregiver?.caregiver ? <div className="mobile-profile-connected-person"><span className="mobile-profile-small-avatar">{initials(caregiver.caregiver.fullName || "Caregiver")}</span><div><strong>{caregiver.caregiver.fullName}</strong><small>{caregiver.caregiver.email}</small><span className="mobile-profile-connected-status"><i />Connected</span></div><BadgeCheck aria-hidden="true" /></div> : <div className="mobile-profile-empty">{relatedLoading ? "Checking your connection…" : "No caregiver is connected yet. When a caregiver uses your patient code, their information will appear here."}</div> : <div className="mobile-profile-info-grid"><ProfileRow icon={Languages} label="Language" value={displayValue(user.language)} /><ProfileRow icon={Activity} label="Text Size" value={displayValue(user.textSize)} /><ProfileRow icon={MapPin} label="Location Sharing" value={user.gpsSharing ? "On" : "Off"} /></div>}
          {isPatient && user.caregiverName ? <div className="mobile-profile-secondary-info"><span>Caregiver name</span><strong>{user.caregiverName}</strong></div> : null}
          {!isPatient ? <Link className="mobile-profile-inline-link" to="/app/settings">Edit care preferences</Link> : null}
        </ProfileSection>

        <ProfileSection icon={Phone} title="Emergency Contacts" subtitle="People to contact when you need support">
          {relatedLoading ? <p className="mobile-profile-muted">Loading emergency contacts…</p> : contacts.length ? <ul className="mobile-profile-contact-list">{contacts.map((contact) => <li key={contact.id}><div><strong>{contact.name}</strong><span>{contact.relationship}</span></div><a href={`tel:${contact.phone}`}><Phone aria-hidden="true" />{contact.phone}</a></li>)}</ul> : <div className="mobile-profile-empty">No emergency contacts have been added yet.</div>}
          <Link className="mobile-profile-inline-link" to="/app/settings">Manage your care settings</Link>
        </ProfileSection>

        <ProfileSection icon={CalendarDays} title="Account Information" subtitle="Details about your SmritiCare membership">
          <div className="mobile-profile-info-grid"><ProfileRow icon={Mail} label="Email" value={user.email} /><ProfileRow icon={CalendarDays} label="Member Since" value={formatDate(user.createdAt)} /><ProfileRow icon={Activity} label="Last Updated" value={formatDate(user.updatedAt)} /></div>
        </ProfileSection>
      </div>

      {relatedError ? <div className="mobile-profile-related-error" role="status"><span>{relatedError}</span><button className="mobile-profile-inline-link" type="button" onClick={() => { void loadRelatedProfileData(); }}>Try again</button></div> : null}

      {photoActionsOpen ? (
        <div className="mobile-profile-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPhotoActionsOpen(false); }}>
          <section className="mobile-profile-modal mobile-profile-photo-modal" role="dialog" aria-modal="true" aria-labelledby="photo-actions-title">
            <div className="mobile-profile-modal-heading"><div><span className="mobile-profile-eyebrow">PROFILE PHOTO</span><h2 id="photo-actions-title">Update your photo</h2></div><button className="mobile-profile-close" type="button" onClick={() => setPhotoActionsOpen(false)} aria-label="Close"><X aria-hidden="true" /></button></div>
            <p>Choose a clear JPG, PNG, or WEBP image no larger than 5 MB.</p>
            <input ref={galleryInput} className="mobile-profile-hidden-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} />
            <input ref={cameraInput} className="mobile-profile-hidden-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={uploadPhoto} />
            <button className="mobile-profile-modal-action" type="button" onClick={() => galleryInput.current?.click()} disabled={photoBusy}><ImagePlus aria-hidden="true" />Choose from Gallery</button>
            <button className="mobile-profile-modal-action" type="button" onClick={() => cameraInput.current?.click()} disabled={photoBusy}><Camera aria-hidden="true" />Take a Photo</button>
            {user.profileImageUrl ? <button className="mobile-profile-modal-action mobile-profile-remove-action" type="button" onClick={() => { void removePhoto(); }} disabled={photoBusy}><Trash2 aria-hidden="true" />Remove Photo</button> : null}
            <button className="mobile-profile-cancel-button" type="button" onClick={() => setPhotoActionsOpen(false)} disabled={photoBusy}>Cancel</button>
          </section>
        </div>
      ) : null}

      {editOpen ? (
        <div className="mobile-profile-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setEditOpen(false); }}>
          <form className="mobile-profile-modal" role="dialog" aria-modal="true" aria-labelledby="edit-profile-title" onSubmit={saveProfile}>
            <div className="mobile-profile-modal-heading"><div><span className="mobile-profile-eyebrow">YOUR DETAILS</span><h2 id="edit-profile-title">Edit Profile</h2><p>Update your personal and health information</p></div><button className="mobile-profile-close" type="button" onClick={() => setEditOpen(false)} aria-label="Close edit profile" disabled={busy}><X aria-hidden="true" /></button></div>
            <div className="mobile-profile-edit-grid">
              <label><span>Full Name *</span><input required minLength={2} maxLength={100} autoComplete="name" value={form.fullName} onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))} /></label>
              <label><span>Age</span><input type="number" min="0" max="130" inputMode="numeric" value={form.age} onChange={(event) => setForm((current) => ({ ...current, age: event.target.value }))} placeholder="Enter your age" /></label>
              <label><span>Phone</span><input type="tel" autoComplete="tel" maxLength={30} value={form.phone} onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))} placeholder="Enter your phone number" /></label>
              <label><span>Date of Birth</span><input type="date" value={form.dateOfBirth} onChange={(event) => setForm((current) => ({ ...current, dateOfBirth: event.target.value }))} /></label>
              <label><span>Gender</span><input maxLength={60} value={form.gender} onChange={(event) => setForm((current) => ({ ...current, gender: event.target.value }))} placeholder="Male, Female, Other…" /></label>
              <label><span>Blood Group</span><input maxLength={10} value={form.bloodGroup} onChange={(event) => setForm((current) => ({ ...current, bloodGroup: event.target.value }))} placeholder="e.g. O+, A+, B-" /></label>
              <label><span>City</span><input autoComplete="address-level2" maxLength={100} value={form.city} onChange={(event) => setForm((current) => ({ ...current, city: event.target.value }))} placeholder="Enter your city" /></label>
              <label><span>Caregiver Name</span><input maxLength={100} value={form.caregiverName} onChange={(event) => setForm((current) => ({ ...current, caregiverName: event.target.value }))} placeholder="Enter caregiver name" /></label>
              <label className="mobile-profile-edit-full"><span>Address</span><textarea rows={2} maxLength={250} autoComplete="street-address" value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} placeholder="Enter your address" /></label>
              <label className="mobile-profile-edit-full"><span>Medical Notes</span><textarea rows={4} maxLength={2000} value={form.medicalNotes} onChange={(event) => setForm((current) => ({ ...current, medicalNotes: event.target.value }))} placeholder="Add important medical information" /></label>
              <label><span>Language</span><select value={form.language} onChange={(event) => setForm((current) => ({ ...current, language: event.target.value }))}><option>English</option><option>Hindi</option></select></label>
              <label><span>Text Size</span><select value={form.textSize} onChange={(event) => setForm((current) => ({ ...current, textSize: event.target.value }))}><option>Small</option><option>Normal</option><option>Large</option></select></label>
              <label className="mobile-profile-switch-field"><span><strong>Caregiver Access</strong><small>Allow your caregiver to access care information.</small></span><input type="checkbox" role="switch" checked={form.caregiverAccess} onChange={(event) => setForm((current) => ({ ...current, caregiverAccess: event.target.checked }))} /></label>
              <label className="mobile-profile-switch-field"><span><strong>Location Sharing</strong><small>Share location with your connected caregiver.</small></span><input type="checkbox" role="switch" checked={form.gpsSharing} onChange={(event) => setForm((current) => ({ ...current, gpsSharing: event.target.checked }))} /></label>
            </div>
            {error ? <div className="mobile-profile-form-error" role="alert">{error}</div> : null}
            <div className="mobile-profile-modal-buttons"><button className="mobile-profile-cancel-button" type="button" onClick={() => setEditOpen(false)} disabled={busy}>Cancel</button><button className="mobile-profile-primary-button" type="submit" disabled={busy}><Save aria-hidden="true" />{busy ? "Saving…" : "Save Changes"}</button></div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
