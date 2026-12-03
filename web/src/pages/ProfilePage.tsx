import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { ImagePlus, Save, Trash2, UserRound } from "lucide-react";
import { api } from "../api/client";
import type { UpdateProfileInput } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { PageHeading } from "../components/PageHeading";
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
}

const emptyForm: ProfileForm = { fullName: "", age: "", dateOfBirth: "", gender: "", phone: "", address: "", city: "", bloodGroup: "", medicalNotes: "" };

export function ProfilePage() {
  const { user, token, setProfileImageUrl, updateProfile } = useAuth();
  const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [photoUrl, setPhotoUrl] = useState<string | null>(user?.profileImageUrl ?? null);
  const initializedUserId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || initializedUserId.current === user.id) return;
    initializedUserId.current = user.id;
    setForm({
      fullName: user.fullName || "",
      age: user.age === null ? "" : String(user.age),
      dateOfBirth: user.dateOfBirth ? user.dateOfBirth.slice(0, 10) : "",
      gender: user.gender || "",
      phone: user.phone || "",
      address: user.address || "",
      city: user.city || "",
      bloodGroup: user.bloodGroup || "",
      medicalNotes: user.medicalNotes || "",
    });
    setPhotoUrl(user.profileImageUrl);
  }, [user]);

  function update<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setPhotoError(null);
    setPhotoMessage(null);

    if (!token || !user) {
      setPhotoError("Please sign in again before changing your profile photo.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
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
      setPhotoUrl(imageUrl);
      setProfileImageUrl(imageUrl);
      setPhotoMessage("Your profile photo has been updated.");
    } catch (reason) {
      setPhotoError(reason instanceof Error ? reason.message : "Unable to upload your profile photo.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    setPhotoError(null);
    setPhotoMessage(null);
    try {
      await updateProfile({ profileImageUrl: null });
      setPhotoUrl(null);
      setPhotoMessage("Your profile photo has been removed.");
    } catch (reason) {
      setPhotoError(reason instanceof Error ? reason.message : "Unable to remove your profile photo.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    const ageNumber = form.age.trim() ? Number(form.age) : null;
    if (ageNumber !== null && (!Number.isInteger(ageNumber) || ageNumber < 0 || ageNumber > 130)) {
      setError("Enter an age between 0 and 130, or leave it blank.");
      setBusy(false);
      return;
    }
    const input: UpdateProfileInput = {
      fullName: form.fullName.trim(),
      age: ageNumber,
      dateOfBirth: form.dateOfBirth || null,
      gender: form.gender.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      city: form.city.trim() || null,
      bloodGroup: form.bloodGroup.trim() || null,
      medicalNotes: form.medicalNotes.trim() || null,
    };
    try {
      await updateProfile(input);
      setMessage("Your profile has been saved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeading eyebrow="YOUR DETAILS" title={user?.role === "PATIENT" ? "Patient profile" : "Your profile"} description="Keep the personal details in your care profile current." />
      <section className="panel profile-photo-section" aria-labelledby="profile-photo-heading">
        <div className="profile-photo-avatar">
          {photoUrl ? <img src={api.assetUrl(photoUrl)} alt={`${user?.fullName || "SmritiCare user's"} profile`} /> : <UserRound aria-hidden="true" />}
        </div>
        <div className="profile-photo-content">
          <div><span className="section-kicker">YOUR PHOTO</span><h2 id="profile-photo-heading">Profile photo</h2><p>Use a JPG, PNG, or WEBP image up to 5 MB.</p></div>
          <div className="profile-photo-actions">
            <label className={`button button-outline profile-photo-picker${photoBusy ? " profile-photo-picker-disabled" : ""}`} htmlFor="profile-photo-file">
              <ImagePlus aria-hidden="true" />{photoBusy ? "Uploading…" : "Change photo"}
              <input id="profile-photo-file" className="profile-photo-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} disabled={photoBusy} />
            </label>
            {photoUrl ? <button className="button button-text profile-photo-remove" type="button" onClick={removePhoto} disabled={photoBusy}><Trash2 aria-hidden="true" />Remove photo</button> : null}
          </div>
          {photoError ? <div className="form-error" role="alert">{photoError}</div> : null}
          {photoMessage ? <InlineNotice tone="success">{photoMessage}</InlineNotice> : null}
        </div>
      </section>
      <form className="panel form-panel" onSubmit={submit}>
        <div className="form-panel-heading"><span className="form-panel-icon"><UserRound aria-hidden="true" /></span><div><h2>Personal information</h2><p>These details are saved to your SmritiCare account.</p></div></div>
        <div className="form-grid">
          <label className="form-field"><span>Full name</span><input value={form.fullName} onChange={(event) => update("fullName", event.target.value)} required minLength={2} maxLength={100} autoComplete="name" /></label>
          <label className="form-field"><span>Email address</span><input value={user?.email || ""} type="email" disabled /><small>Email changes are not supported by the current API.</small></label>
          <label className="form-field"><span>Date of birth</span><input type="date" value={form.dateOfBirth} onChange={(event) => update("dateOfBirth", event.target.value)} /></label>
          <label className="form-field"><span>Age</span><input type="number" min="0" max="130" inputMode="numeric" value={form.age} onChange={(event) => update("age", event.target.value)} placeholder="Optional" /></label>
          <label className="form-field"><span>Phone</span><input type="tel" autoComplete="tel" maxLength={30} value={form.phone} onChange={(event) => update("phone", event.target.value)} placeholder="Phone number" /></label>
          <label className="form-field"><span>Gender</span><input maxLength={60} value={form.gender} onChange={(event) => update("gender", event.target.value)} placeholder="Optional" /></label>
          <label className="form-field"><span>Blood group</span><input maxLength={10} value={form.bloodGroup} onChange={(event) => update("bloodGroup", event.target.value)} placeholder="Optional" /></label>
          <label className="form-field"><span>City</span><input autoComplete="address-level2" maxLength={100} value={form.city} onChange={(event) => update("city", event.target.value)} placeholder="City" /></label>
          <label className="form-field form-span-two"><span>Address</span><input autoComplete="street-address" maxLength={250} value={form.address} onChange={(event) => update("address", event.target.value)} placeholder="Street address" /></label>
          <label className="form-field form-span-two"><span>Medical notes</span><textarea rows={4} maxLength={2000} value={form.medicalNotes} onChange={(event) => update("medicalNotes", event.target.value)} placeholder="Anything you would like included in your care profile" /></label>
        </div>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {message ? <InlineNotice tone="success">{message}</InlineNotice> : null}
        <div className="form-actions"><button className="button button-primary" type="submit" disabled={busy}><Save className="h-4 w-4" aria-hidden="true" />{busy ? "Saving…" : "Save profile"}</button></div>
      </form>
    </div>
  );
}
