import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { BookHeart, Camera, FileAudio2, ImagePlus, Pencil, Plus, Save, Trash2, Upload, X } from "lucide-react";
import { Link } from "react-router-dom";
import type { CaregiverConnection, MemoryInput, MemoryItem } from "../api/types";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthProvider";
import { PageHeading } from "../components/PageHeading";
import { MemoryMedia } from "../components/MemoryMedia";
import { EmptyState, ErrorState, InlineNotice, LoadingState } from "../components/States";
import { useResource } from "../hooks/useResource";

function useMemoryPatients(token: string | null, caregiver: boolean) {
  const load = useCallback(async () => {
    if (!caregiver) return [];
    if (!token) throw new Error("Please sign in again.");
    return (await api.patients(token)).patients;
  }, [caregiver, token]);
  return useResource<CaregiverConnection[]>(load, caregiver ? 30_000 : 0);
}

function prettyDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Saved memory" : new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" }).format(date);
}

function isSupportedMedia(file: File, type: "photo" | "voice") {
  const photoTypes = ["image/jpeg", "image/png", "image/webp"];
  const voiceTypes = ["audio/m4a", "audio/mp4", "audio/aac", "audio/webm", "audio/mpeg", "audio/wav", "audio/x-m4a"];
  return (type === "photo" ? photoTypes : voiceTypes).includes(file.type);
}

export function MemoriesPage() {
  const { user, token } = useAuth();
  const caregiverMode = user?.role === "CAREGIVER";
  const { data: patients, loading: patientsLoading, error: patientsError, reload: reloadPatients } = useMemoryPatients(token, caregiverMode);
  const [patientId, setPatientId] = useState("");
  const load = useCallback(async () => {
    if (!token) throw new Error("Please sign in again.");
    if (caregiverMode) {
      if (!patientId) return [];
      return (await api.patientMemories(token, patientId)).memories;
    }
    return (await api.memories(token)).memories;
  }, [caregiverMode, patientId, token]);
  const { data: memories, loading, error, reload, setData } = useResource<MemoryItem[]>(load, 30_000);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<MemoryInput>({ title: "", description: "", category: "" });
  const [memoryMode, setMemoryMode] = useState<"text" | "photo" | "voice">("text");
  const [mediaUploadId, setMediaUploadId] = useState<string | null>(null);
  const uploadType = memoryMode === "voice" ? "voice" : "photo";
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<MemoryInput>({ title: "", description: "", category: "" });

  const refreshMemoryMedia = useCallback(async (memoryId: string) => {
    if (!token) throw new Error("Please sign in again.");
    let refreshed: MemoryItem | undefined;
    if (caregiverMode) {
      if (!patientId) throw new Error("Choose a connected patient first.");
      refreshed = (await api.patientMemories(token, patientId)).memories.find((item) => item.id === memoryId);
    } else {
      refreshed = (await api.memory(token, memoryId)).memory;
    }
    if (!refreshed) throw new Error("This memory is no longer available.");
    setData((current) => (current || []).map((item) => item.id === memoryId ? refreshed! : item));
  }, [caregiverMode, patientId, setData, token]);

  useEffect(() => {
    if (caregiverMode && patients) {
      setPatientId((current) => patients.some((patient) => patient.patientId === current || patient.patient?.id === current)
        ? current
        : patients[0]?.patientId || patients[0]?.patient?.id || "");
    }
  }, [caregiverMode, patients]);

  async function createTextMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const result = caregiverMode
        ? await api.createPatientMemory(token, patientId, { ...form, title: form.title.trim(), description: form.description.trim(), category: form.category?.trim() })
        : await api.createMemory(token, { ...form, title: form.title.trim(), description: form.description.trim(), category: form.category?.trim() });
      setData((current) => [result.memory, ...(current || [])]);
      setForm({ title: "", description: "", category: "" });
      setShowCreate(false);
      setActionMessage("Memory saved.");
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to save this memory.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadMemory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    if (!file) {
      setActionError("Choose a photo or audio file first.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setActionError("The file must be 25 MB or smaller.");
      return;
    }
    if (!isSupportedMedia(file, uploadType)) {
      setActionError(uploadType === "photo" ? "Choose a JPG, PNG, or WEBP image." : "Choose a supported audio file such as M4A, MP3, WAV, AAC, or WEBM.");
      return;
    }
    setBusy(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const uploadId = mediaUploadId || crypto.randomUUID();
      if (!mediaUploadId) setMediaUploadId(uploadId);
      const uploadInput: { title: string; description: string; category: string; type: "photo" | "voice"; file: File; memoryId: string } = { ...form, title: form.title.trim(), description: form.description.trim(), category: form.category?.trim() || "", type: uploadType, file, memoryId: uploadId };
      const result = caregiverMode ? await api.uploadPatientMemory(token, patientId, uploadInput) : await api.uploadMemory(token, uploadInput);
      setData((current) => [result.memory, ...(current || [])]);
      setForm({ title: "", description: "", category: "" });
      setFile(null);
      setMediaUploadId(null);
      setShowCreate(false);
      setActionMessage("Your media memory has been saved.");
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to upload this memory.");
    } finally {
      setBusy(false);
    }
  }

  function beginEdit(memory: MemoryItem) {
    setEditingId(memory.id);
    setEditForm({ title: memory.title, description: memory.description || "", category: memory.category || "" });
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, memoryId: string) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setActionError(null);
    try {
      const result = caregiverMode ? await api.updatePatientMemory(token, patientId, memoryId, editForm) : await api.updateMemory(token, memoryId, editForm);
      setData((current) => (current || []).map((item) => item.id === memoryId ? result.memory : item));
      setEditingId(null);
      setActionMessage("Memory updated.");
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to update this memory.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMemory(memory: MemoryItem) {
    if (!token || !window.confirm(`Delete “${memory.title}”?`)) return;
    setActionError(null);
    try {
      if (caregiverMode) await api.deletePatientMemory(token, patientId, memory.id);
      else await api.deleteMemory(token, memory.id);
      setData((current) => (current || []).filter((item) => item.id !== memory.id));
      setActionMessage("Memory deleted.");
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to delete this memory.");
    }
  }

  const canWrite = user?.role === "PATIENT" || (caregiverMode && Boolean(patientId));

  return (
    <div className="page-stack">
      <PageHeading eyebrow="KEPT CLOSE" title="Memory book" description={caregiverMode ? "View and manage memories for the selected connected patient. New memories are saved to that patient’s account." : "Save the stories, details, and small moments you want to remember."} actions={canWrite ? <button className="button button-primary" type="button" onClick={() => setShowCreate((value) => !value)}><Plus className="h-4 w-4" aria-hidden="true" /> Add a memory</button> : undefined} />

      {caregiverMode ? <div className="patient-picker-row"><label className="form-field patient-picker"><span>Patient memories</span><select value={patientId} onChange={(event) => setPatientId(event.target.value)} disabled={patientsLoading || !patients?.length}><option value="">Choose a connected patient</option>{patients?.map((connection) => <option key={connection.id} value={connection.patientId}>{connection.patient?.fullName || "Connected patient"}</option>)}</select></label>{patientsLoading ? <span className="muted-copy">Loading care network…</span> : patientsError ? <button className="text-link" type="button" onClick={reloadPatients}>Retry care network</button> : !patients?.length ? <InlineNotice tone="info">No connected patients yet. <Link className="text-link" to="/app/caregiver">Open care network</Link></InlineNotice> : null}</div> : null}

      {actionError ? <InlineNotice tone="warning">{actionError}</InlineNotice> : null}
      {actionMessage ? <InlineNotice tone="success">{actionMessage}</InlineNotice> : null}

      {canWrite && showCreate ? (
        <section className="panel memory-create-panel">
          <div className="panel-heading"><div><span className="section-kicker">ADD SOMETHING MEANINGFUL</span><h2>Save a memory</h2></div><button className="icon-button" type="button" onClick={() => setShowCreate(false)} aria-label="Close form"><X aria-hidden="true" /></button></div>
          <div className="memory-form-tabs" role="group" aria-label="Memory type">
            <button type="button" className={memoryMode === "text" ? "memory-type-active" : ""} onClick={() => { setMemoryMode("text"); setFile(null); setMediaUploadId(null); }}><BookHeart aria-hidden="true" /> Text note</button>
            <button type="button" className={memoryMode === "photo" ? "memory-type-active" : ""} onClick={() => { setMemoryMode("photo"); setFile(null); setMediaUploadId(null); }}><ImagePlus aria-hidden="true" /> Photo</button>
            <button type="button" className={memoryMode === "voice" ? "memory-type-active" : ""} onClick={() => { setMemoryMode("voice"); setFile(null); setMediaUploadId(null); }}><FileAudio2 aria-hidden="true" /> Voice note</button>
          </div>
          <form className="form-grid" onSubmit={memoryMode === "text" ? createTextMemory : uploadMemory}>
            <label className="form-field"><span>Title</span><input required maxLength={120} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="Give this memory a name" /></label>
            <label className="form-field"><span>Category (optional)</span><input maxLength={60} value={form.category || ""} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} placeholder="e.g. Family, Places, Routines" /></label>
            <label className="form-field form-span-two"><span>{memoryMode === "text" ? "What would you like to remember?" : "Description (optional)"}</span><textarea rows={3} maxLength={1500} required={memoryMode === "text"} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Add a note with the details you want to keep" /></label>
            {memoryMode !== "text" ? <label className="form-field form-span-two file-picker"><span>{memoryMode === "photo" ? "Choose a photo" : "Choose an audio file"}</span><input type="file" accept={memoryMode === "photo" ? "image/jpeg,image/png,image/webp" : "audio/mp4,audio/aac,audio/webm,audio/mpeg,audio/wav,audio/x-m4a"} onChange={(event) => { const nextFile = event.target.files?.[0] || null; if (file?.name !== nextFile?.name || file?.size !== nextFile?.size || file?.lastModified !== nextFile?.lastModified) setMediaUploadId(null); setFile(nextFile); }} required /><small>Maximum 25 MB. Media is stored through SmritiCare’s existing S3 upload route.</small></label> : null}
            <div className="form-actions form-span-two"><button className="button button-outline" type="button" onClick={() => setShowCreate(false)}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}><Upload className="h-4 w-4" aria-hidden="true" />{busy ? "Saving…" : "Save memory"}</button></div>
          </form>
        </section>
      ) : null}

      {loading ? <LoadingState label="Loading memories…" /> : error ? <ErrorState message={error} onRetry={reload} /> : memories?.length ? <section className="memory-grid" aria-label="Saved memories">{memories.map((memory) => <article className="panel memory-card" key={memory.id}>
        {editingId === memory.id ? <form className="memory-edit-form" onSubmit={(event) => saveEdit(event, memory.id)}><label className="form-field"><span>Title</span><input required maxLength={120} value={editForm.title} onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))} /></label><label className="form-field"><span>Details</span><textarea rows={4} required value={editForm.description} onChange={(event) => setEditForm((current) => ({ ...current, description: event.target.value }))} /></label><label className="form-field"><span>Category</span><input value={editForm.category || ""} onChange={(event) => setEditForm((current) => ({ ...current, category: event.target.value }))} /></label><div className="form-actions"><button className="button button-outline" type="button" onClick={() => setEditingId(null)}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}><Save className="h-4 w-4" /> Save</button></div></form> : <>
          {memory.imageUrl ? <MemoryMedia key={`${memory.id}-image`} title={memory.title} url={memory.imageUrl} kind="image" onRefresh={() => refreshMemoryMedia(memory.id)} /> : memory.audioUrl ? <MemoryMedia key={`${memory.id}-audio`} title={memory.title} url={memory.audioUrl} kind="audio" onRefresh={() => refreshMemoryMedia(memory.id)} /> : <div className="memory-note-block"><BookHeart aria-hidden="true" /></div>}
          <div className="memory-card-body"><div className="memory-card-top"><span className="memory-category">{memory.category || (memory.type === "voice" ? "Voice memory" : memory.type === "photo" ? "Photo memory" : "Personal note")}</span><time>{prettyDate(memory.createdAt)}</time></div><h2>{memory.title}</h2><p>{memory.description || "A memory saved in your care space."}</p><div className="memory-card-actions">{memory.createdByRole === "CAREGIVER" ? <span className="memory-readonly-label">Added by caregiver</span> : null}{canWrite ? <><button type="button" className="text-link" onClick={() => beginEdit(memory)}><Pencil className="h-4 w-4" aria-hidden="true" /> Edit</button><button type="button" className="text-link text-link-danger" onClick={() => deleteMemory(memory)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Delete</button></> : <span className="memory-readonly-label"><ShieldCheckIcon /> Shared with caregiver</span>}</div></div>
        </>}
      </article>)}</section> : <section className="panel"><EmptyState title={caregiverMode ? "No memories to show" : "Your memory book is ready"} description={caregiverMode ? "There are no memories saved for this patient yet, or the patient has not shared any." : "Save a note, photo, or voice memory to make it easy to find later."} action={canWrite ? <button type="button" className="button button-soft" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" /> Add your first memory</button> : null} /></section>}
      <div className="memory-privacy-note"><Camera aria-hidden="true" /><span>{caregiverMode ? "Media is shown only when the backend returns a viewable URL for the connected patient." : "Photos and voice files are uploaded through the existing backend; no S3 credentials are exposed in this app."}</span></div>
    </div>
  );
}

function ShieldCheckIcon() {
  return <span className="shield-check-mini" aria-hidden="true">✓</span>;
}
