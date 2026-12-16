import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Bell, CalendarClock, Check, CheckCheck, CircleAlert, Clock3, Pencil, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import type { AlertItem, RepeatType, TaskItem } from "../api/types";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthProvider";
import { PageHeading } from "../components/PageHeading";
import { EmptyState, ErrorState, InlineNotice, LoadingState } from "../components/States";
import { useResource } from "../hooks/useResource";

function localDateTimeAfterHour() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function formattedDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date not available" : new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

function useCarePatients(token: string | null, caregiver: boolean) {
  const load = useCallback(async () => {
    if (!caregiver) return [];
    if (!token) throw new Error("Please sign in again.");
    const result = await api.patients(token);
    return result.patients;
  }, [caregiver, token]);
  return useResource(load, caregiver ? 30_000 : 0);
}

export function RemindersPage() {
  const { user, token } = useAuth();
  const caregiverMode = user?.role === "CAREGIVER";
  const { data: patients, loading: patientsLoading, error: patientsError, reload: reloadPatients } = useCarePatients(token, caregiverMode);
  const [selectedPatient, setSelectedPatient] = useState("");
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"tasks" | "alerts">("tasks");
  const [showForm, setShowForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", description: "", category: "Daily care", scheduledAt: localDateTimeAfterHour(), repeatType: "NONE" as RepeatType, reminderEnabled: true });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [taskRevision, setTaskRevision] = useState(0);
  const [alertRevision, setAlertRevision] = useState(0);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "hidden") {
        setTaskRevision((value) => value + 1);
        setAlertRevision((value) => value + 1);
      }
    };
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (!caregiverMode || !patients) return;
    setSelectedPatient((current) => patients.some((patient) => patient.patientId === current || patient.patient?.id === current)
      ? current
      : patients[0]?.patientId || patients[0]?.patient?.id || "");
  }, [caregiverMode, patients]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    setAlertsLoading(true);
    setAlertsError(null);
    api.alerts(token).then((result) => {
      if (active) setAlerts(result.alerts);
    }).catch((reason: unknown) => {
      if (active) setAlertsError(reason instanceof Error ? reason.message : "Unable to load alerts.");
    }).finally(() => { if (active) setAlertsLoading(false); });
    return () => { active = false; };
  }, [token, alertRevision]);

  useEffect(() => {
    if (!token) return;
    if (caregiverMode && (!selectedPatient || patientsLoading)) return;
    if (caregiverMode && patientsError) {
      setTasksError(patientsError);
      setTasksLoading(false);
      return;
    }
    let active = true;
    setTasksLoading(true);
    setTasksError(null);
    const loadTasks = caregiverMode ? api.patientTasks(token, selectedPatient) : api.tasks(token);
    loadTasks.then((result) => {
      if (active) setTasks(result.tasks);
    }).catch((reason: unknown) => {
      if (active) setTasksError(reason instanceof Error ? reason.message : "Unable to load reminders.");
    }).finally(() => { if (active) setTasksLoading(false); });
    return () => { active = false; };
  }, [caregiverMode, patientsError, patientsLoading, selectedPatient, taskRevision, token]);

  const reloadTasks = useCallback(() => setTaskRevision((value) => value + 1), []);
  const reloadAlerts = useCallback(() => setAlertRevision((value) => value + 1), []);

  async function submitTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setActionError(null);
    setActionMessage(null);
    try {
      const taskInput = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        reminderEnabled: form.reminderEnabled,
        repeatType: form.repeatType,
      };
      if (editingTaskId) {
        await api.updateTask(token, editingTaskId, taskInput, caregiverMode ? selectedPatient : undefined);
      } else {
        await api.createTask(token, taskInput, caregiverMode ? selectedPatient : undefined);
      }
      const wasEditing = Boolean(editingTaskId);
      setEditingTaskId(null);
      setForm({ title: "", description: "", category: "Daily care", scheduledAt: localDateTimeAfterHour(), repeatType: "NONE", reminderEnabled: true });
      setShowForm(false);
      setActionMessage(wasEditing ? "Reminder updated." : "Reminder saved.");
      reloadTasks();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to save this reminder.");
    } finally {
      setBusy(false);
    }
  }

  async function markComplete(task: TaskItem) {
    if (!token) return;
    setActionError(null);
    try {
      await api.completeTask(token, task.id, caregiverMode ? selectedPatient : undefined);
      setTasks((current) => current.map((item) => item.id === task.id ? { ...item, completed: true } : item));
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to update this reminder.");
    }
  }

  function editTask(task: TaskItem) {
    setEditingTaskId(task.id);
    const date = new Date(task.scheduledAt);
    const localDateTime = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    setForm({
      title: task.title,
      description: task.description || "",
      category: task.category || "Daily care",
      scheduledAt: localDateTime,
      repeatType: task.repeatType,
      reminderEnabled: task.reminderEnabled,
    });
    setShowForm(true);
  }

  async function removeTask(task: TaskItem) {
    if (!token || !window.confirm(`Delete “${task.title}”?`)) return;
    setActionError(null);
    try {
      await api.deleteTask(token, task.id, caregiverMode ? selectedPatient : undefined);
      setTasks((current) => current.filter((item) => item.id !== task.id));
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to delete this reminder.");
    }
  }

  async function alertAction(alert: AlertItem, action: "acknowledge" | "resolve") {
    if (!token) return;
    setActionError(null);
    try {
      const result = action === "acknowledge" ? await api.acknowledgeAlert(token, alert.id) : await api.resolveAlert(token, alert.id);
      setAlerts((current) => current.map((item) => item.id === alert.id ? result.alert : item));
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "Unable to update this alert.");
    }
  }

  const activeTasks = tasks.filter((task) => !task.completed).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const completedTasks = tasks.filter((task) => task.completed);
  const canCreate = !caregiverMode || Boolean(selectedPatient);

  return (
    <div className="page-stack">
      <PageHeading eyebrow="A CLEARER DAY" title="Reminders & alerts" description="Keep planned activities and important updates in one place." actions={canCreate ? <button className="button button-primary" type="button" onClick={() => setShowForm((value) => !value)}><Plus className="h-4 w-4" aria-hidden="true" /> New reminder</button> : undefined} />
      {caregiverMode ? (
        <div className="patient-picker-row"><label className="form-field patient-picker"><span>For patient</span><select value={selectedPatient} onChange={(event) => setSelectedPatient(event.target.value)} disabled={patientsLoading || !patients?.length}><option value="">Choose a connected patient</option>{patients?.map((connection) => <option key={connection.id} value={connection.patientId}>{connection.patient?.fullName || "Connected patient"}</option>)}</select></label>{patientsLoading ? <span className="muted-copy">Loading care network…</span> : patientsError ? <button className="text-link" type="button" onClick={reloadPatients}>Retry care network</button> : !patients?.length ? <InlineNotice tone="info">No connected patients yet. <Link to="/app/caregiver" className="text-link">Open care network</Link></InlineNotice> : null}</div>
      ) : null}
      <div className="tab-bar" role="tablist" aria-label="Reminder and alert views"><button type="button" role="tab" aria-selected={activeTab === "tasks"} className={activeTab === "tasks" ? "tab-active" : ""} onClick={() => setActiveTab("tasks")}><CalendarClock aria-hidden="true" /> Reminders <span>{tasks.length}</span></button><button type="button" role="tab" aria-selected={activeTab === "alerts"} className={activeTab === "alerts" ? "tab-active" : ""} onClick={() => setActiveTab("alerts")}><Bell aria-hidden="true" /> Alerts <span>{alerts.length}</span></button></div>

      {actionError ? <InlineNotice tone="warning">{actionError}</InlineNotice> : null}
      {actionMessage ? <InlineNotice tone="success">{actionMessage}</InlineNotice> : null}

      {activeTab === "tasks" ? (
        <div className="page-stack-sm">
          {showForm ? <form className="panel task-form" onSubmit={submitTask}><div className="panel-heading"><div><span className="section-kicker">MAKE A PLAN</span><h2>{editingTaskId ? "Edit reminder" : "New reminder"}</h2></div></div><div className="form-grid"><label className="form-field"><span>What should be remembered?</span><input required maxLength={120} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="e.g. Take morning medicine" /></label><label className="form-field"><span>Date and time</span><input type="datetime-local" required value={form.scheduledAt} onChange={(event) => setForm((current) => ({ ...current, scheduledAt: event.target.value }))} /></label><label className="form-field"><span>Category</span><input maxLength={60} value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} placeholder="e.g. Health" /></label><label className="form-field"><span>Repeat</span><select value={form.repeatType} onChange={(event) => setForm((current) => ({ ...current, repeatType: event.target.value as RepeatType }))}><option value="NONE">Does not repeat</option><option value="DAILY">Every day</option><option value="WEEKLY">Every week</option><option value="MONTHLY">Every month</option></select></label><label className="form-field form-span-two"><span>Note (optional)</span><textarea rows={2} maxLength={500} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Add a little context" /></label><label className="check-row form-span-two"><input type="checkbox" checked={form.reminderEnabled} onChange={(event) => setForm((current) => ({ ...current, reminderEnabled: event.target.checked }))} /><span>Enable this reminder</span></label></div><div className="form-actions"><button type="button" className="button button-outline" onClick={() => { setShowForm(false); setEditingTaskId(null); }}>Cancel</button><button type="submit" className="button button-primary" disabled={busy || !canCreate}>{busy ? "Saving…" : editingTaskId ? "Update reminder" : "Save reminder"}</button></div></form> : null}
          {tasksLoading ? <LoadingState label="Loading reminders…" /> : tasksError ? <ErrorState message={tasksError} onRetry={reloadTasks} /> : activeTasks.length ? <section className="panel"><div className="panel-heading"><div><span className="section-kicker">UPCOMING</span><h2>{activeTasks.length} {activeTasks.length === 1 ? "reminder" : "reminders"}</h2></div></div><ul className="task-list">{activeTasks.map((task) => <li className="task-row" key={task.id}><button type="button" className="task-complete" onClick={() => markComplete(task)} aria-label={`Mark ${task.title} complete`}><Check aria-hidden="true" /></button><span className="task-row-main"><strong>{task.title}</strong><small><Clock3 aria-hidden="true" /> {formattedDate(task.scheduledAt)} {task.category ? `· ${task.category}` : ""}</small>{task.description ? <span className="task-description">{task.description}</span> : null}</span><span className="task-repeat">{task.repeatType === "NONE" ? "One time" : task.repeatType.toLowerCase()}</span><button type="button" className="icon-button" onClick={() => editTask(task)} aria-label={`Edit ${task.title}`}><Pencil aria-hidden="true" /></button><button type="button" className="icon-button row-delete" onClick={() => removeTask(task)} aria-label={`Delete ${task.title}`}><Trash2 aria-hidden="true" /></button></li>)}</ul></section> : <section className="panel"><EmptyState title={canCreate ? "Nothing planned yet" : "Choose a patient"} description={canCreate ? "Add a reminder when there’s something you’d like to keep in view." : "Connect a patient before managing their reminders."} action={canCreate ? <button className="button button-soft" type="button" onClick={() => setShowForm(true)}><Plus className="h-4 w-4" /> Add reminder</button> : null} /></section>}
          {!tasksLoading && !tasksError && completedTasks.length ? <section className="panel completed-panel"><div className="panel-heading"><div><span className="section-kicker">DONE</span><h2>Completed</h2></div><CheckCheck aria-hidden="true" /></div><ul className="completed-list">{completedTasks.slice(0, 8).map((task) => <li key={task.id}><span><Check aria-hidden="true" /></span><strong>{task.title}</strong><small>{formattedDate(task.scheduledAt)}</small></li>)}</ul></section> : null}
        </div>
      ) : alertsLoading ? <LoadingState label="Loading alerts…" /> : alertsError ? <ErrorState message={alertsError} onRetry={reloadAlerts} /> : alerts.length ? <section className="alert-list">{alerts.map((alert) => <article className={`panel alert-card alert-card-${alert.status.toLowerCase()}`} key={alert.id}><div className="alert-card-icon"><CircleAlert aria-hidden="true" /></div><div className="alert-card-content"><div className="alert-card-top"><span className="alert-category">{alert.badge || alert.typeLabel}</span><time>{formattedDate(alert.createdAt)}</time></div><h2>{alert.title}</h2><p>{alert.description}</p><span className={`status-chip status-${alert.status.toLowerCase()}`}>{alert.status.toLowerCase().replace("_", " ")}</span></div><div className="alert-card-actions">{alert.status === "ACTIVE" ? <button className="button button-outline" type="button" onClick={() => alertAction(alert, "acknowledge")}>Acknowledge</button> : null}{alert.status !== "RESOLVED" ? <button className="button button-soft" type="button" onClick={() => alertAction(alert, "resolve")}>Resolve</button> : null}</div></article>)}</section> : <section className="panel"><EmptyState title="No alerts to show" description="New alerts from your SmritiCare care activity will appear here." /></section>}
    </div>
  );
}
