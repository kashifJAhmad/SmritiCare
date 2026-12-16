import { useCallback } from "react";
import { Activity, ArrowRight, Bell, BookHeart, CalendarDays, Clock3, RefreshCw, Settings2, UserRound, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { AlertItem, CaregiverConnection, MemoryItem, TaskItem } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { ErrorState, InlineNotice, LoadingState } from "../components/States";
import { useResource } from "../hooks/useResource";

interface DashboardData {
  tasks: TaskItem[] | null;
  memories: MemoryItem[] | null;
  alerts: AlertItem[] | null;
  connections: CaregiverConnection[] | null;
  caregiverConnected: boolean;
  issues: string[];
}

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time not set"
    : new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

export function DashboardPage() {
  const { user, token, sessionError } = useAuth();
  const load = useCallback(async (): Promise<DashboardData> => {
    if (!token || !user) throw new Error("Please sign in again to load your care space.");

    if (user.role === "CAREGIVER") {
      const [alertsResult, connectionsResult] = await Promise.allSettled([
        api.alerts(token),
        api.patients(token),
      ]);
      const issues: string[] = [];
      if (alertsResult.status === "rejected") issues.push("Alerts are unavailable right now.");
      if (connectionsResult.status === "rejected") issues.push("Care-network information is unavailable right now.");

      return {
        tasks: null,
        memories: null,
        alerts: alertsResult.status === "fulfilled" ? alertsResult.value.alerts : null,
        connections: connectionsResult.status === "fulfilled" ? connectionsResult.value.patients : null,
        caregiverConnected: false,
        issues,
      };
    }

    const [tasksResult, memoriesResult, alertsResult, connectionsResult] = await Promise.allSettled([
      api.tasks(token),
      api.memories(token),
      api.alerts(token),
      api.caregiver(token),
    ]);
    const issues: string[] = [];
    if (tasksResult.status === "rejected") issues.push("Reminders are unavailable right now.");
    if (memoriesResult.status === "rejected") issues.push("Memories are unavailable right now.");
    if (alertsResult.status === "rejected") issues.push("Alerts are unavailable right now.");
    if (connectionsResult.status === "rejected") issues.push("Care-network information is unavailable right now.");
    const connectionValue = connectionsResult.status === "fulfilled" ? connectionsResult.value : null;
    return {
      tasks: tasksResult.status === "fulfilled" ? tasksResult.value.tasks : null,
      memories: memoriesResult.status === "fulfilled" ? memoriesResult.value.memories : null,
      alerts: alertsResult.status === "fulfilled" ? alertsResult.value.alerts : null,
      connections: null,
      caregiverConnected: !!(connectionValue && "caregiver" in connectionValue && connectionValue.caregiver),
      issues,
    };
  }, [token, user]);
  const { data, loading, error, reload } = useResource(load, 30_000);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "there";
  const tasks = data?.tasks ?? [];
  const memories = data?.memories ?? [];
  const activeTasks = tasks.filter((task) => !task.completed).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const activeAlerts = (data?.alerts ?? []).filter((alert) => alert.status === "ACTIVE");
  const actions = [
    { to: "/app/reminders", label: "My Schedule", description: "See your reminders and alerts", icon: CalendarDays, tone: "green" },
    { to: "/app/memories", label: "Memories", description: "Keep photos, notes, and voice close", icon: BookHeart, tone: "peach" },
    { to: "/app/caregiver", label: "Care Network", description: "Stay connected with family", icon: UsersRound, tone: "green" },
    { to: "/app/profile", label: "My Profile", description: "Your information and preferences", icon: UserRound, tone: "peach" },
  ];
  const patientSummary = [
    { label: "Upcoming reminders", value: data?.tasks === null ? "—" : String(activeTasks.length), icon: CalendarDays, to: "/app/reminders", tone: "green" },
    { label: "Saved memories", value: data?.memories === null ? "—" : String(memories.length), icon: BookHeart, to: "/app/memories", tone: "peach" },
    { label: "Active alerts", value: data?.alerts === null ? "—" : String(activeAlerts.length), icon: Bell, to: "/app/reminders", tone: "peach" },
    { label: "Caregiver link", value: data?.caregiverConnected ? "Connected" : "Not linked", icon: UsersRound, to: "/app/caregiver", tone: "green" },
  ];
  const caregiverSummary = [
    { label: "Connected patients", value: data?.connections === null ? "—" : String(data?.connections?.length ?? 0), icon: UsersRound, to: "/app/caregiver", tone: "green" },
    { label: "Active alerts", value: data?.alerts === null ? "—" : String(activeAlerts.length), icon: Bell, to: "/app/reminders", tone: "peach" },
  ];
  const summary = user?.role === "CAREGIVER" ? caregiverSummary : patientSummary;

  return (
    <div className="page-stack native-dashboard">
      <header className="native-dashboard-welcome">
        <div>
          <span className="native-dashboard-eyebrow">{user?.role === "CAREGIVER" ? "CAREGIVER SPACE" : "YOUR CARE SPACE"}</span>
          <h1>Welcome back, {firstName}</h1>
          <p>What would you like to do today?</p>
        </div>
        <button className="button button-soft native-refresh-button" type="button" onClick={reload} aria-label="Refresh your care information">
          <RefreshCw aria-hidden="true" /><span>Refresh</span>
        </button>
      </header>

      {sessionError ? <InlineNotice tone="warning">Your saved sign-in could not be checked with the server. {sessionError}</InlineNotice> : null}
      {data?.issues.length ? <InlineNotice tone="warning">Some information could not be loaded. {data.issues.join(" ")}</InlineNotice> : null}

      <section className="native-dashboard-section" aria-labelledby="quick-actions-heading">
        <div className="native-section-heading">
          <div><h2 id="quick-actions-heading">Quick Actions</h2><p>Easy access to the things you need most</p></div>
        </div>
        <div className="native-action-grid">
          {actions.map(({ to, label, description, icon: Icon, tone }) => (
            <Link className="native-action-card" to={to} key={label}>
              <span className={`native-action-icon native-action-icon-${tone}`}><Icon aria-hidden="true" /></span>
              <span className="native-action-copy"><strong>{label}</strong><small>{description}</small></span>
              <ArrowRight className="native-action-arrow" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      <section className="native-dashboard-section" aria-labelledby="today-heading">
        <div className="native-section-heading">
          <div><h2 id="today-heading">Your Care Today</h2><p>A quick look at the information saved in your account</p></div>
        </div>
        <div className="native-summary-grid" aria-label="Care space summary">
          {summary.map(({ label, value, icon: Icon, to, tone }) => (
            <Link className="native-summary-card" to={to} key={label}>
              <span className={`native-summary-icon native-summary-icon-${tone}`}><Icon aria-hidden="true" /></span>
              <span className="native-summary-value">{value}</span>
              <span className="native-summary-label">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      {user?.role === "CAREGIVER" ? (
        <div className="dashboard-columns native-dashboard-columns">
          <section className="panel native-panel">
            <div className="panel-heading"><div><span className="section-kicker">YOUR CARE NETWORK</span><h2>Connected Patients</h2></div><Link to="/app/caregiver" className="text-link">Manage care network <ArrowRight aria-hidden="true" /></Link></div>
            {data?.connections === null ? <p className="muted-copy">Patient connections could not be loaded.</p> : data?.connections?.length ? (
              <ul className="connected-patient-list">
                {data.connections.map((connection) => (
                  <li key={connection.id}>
                    <span className="contact-avatar">{connection.patient?.fullName?.slice(0, 1).toUpperCase() || "P"}</span>
                    <span><strong>{connection.patient?.fullName || "Connected patient"}</strong><small>{connection.patient?.email || "Patient account"}</small></span>
                    <Link to="/app/reminders" className="text-link">Reminders <ArrowRight aria-hidden="true" /></Link>
                  </li>
                ))}
              </ul>
            ) : <div className="compact-empty"><p>No patients are connected yet.</p><Link to="/app/caregiver">Open your care network <ArrowRight aria-hidden="true" /></Link></div>}
          </section>

          <section className="panel native-panel">
            <div className="panel-heading"><div><span className="section-kicker">NEEDS ATTENTION</span><h2>Recent Alerts</h2></div><Link to="/app/reminders" className="text-link">See alerts <ArrowRight aria-hidden="true" /></Link></div>
            {data?.alerts === null ? <p className="muted-copy">Alerts could not be loaded.</p> : activeAlerts.length ? (
              <ul className="simple-list">
                {activeAlerts.slice(0, 4).map((alert) => <li className="reminder-row" key={alert.id}><span className="reminder-check"><Bell aria-hidden="true" /></span><span className="reminder-main"><strong>{alert.title}</strong><small>{alert.description || alert.typeLabel}</small></span></li>)}
              </ul>
            ) : <div className="compact-empty"><p>There are no active alerts.</p><Link to="/app/reminders">Open alerts <ArrowRight aria-hidden="true" /></Link></div>}
          </section>
        </div>
      ) : (
      <div className="dashboard-columns native-dashboard-columns">
        <section className="panel native-panel">
          <div className="panel-heading"><div><span className="section-kicker">UP NEXT</span><h2>My Schedule</h2></div><Link to="/app/reminders" className="text-link">See all <ArrowRight aria-hidden="true" /></Link></div>
          {data?.tasks === null ? <p className="muted-copy">Reminders could not be loaded.</p> : activeTasks.length ? (
            <ul className="simple-list">
              {activeTasks.slice(0, 4).map((task) => <li className="reminder-row" key={task.id}><span className="reminder-check"><Clock3 aria-hidden="true" /></span><span className="reminder-main"><strong>{task.title}</strong><small>{task.category || "Reminder"} · {dateLabel(task.scheduledAt)}</small></span><span className={`repeat-tag${task.reminderEnabled ? "" : " repeat-muted"}`}>{task.reminderEnabled ? "Reminder on" : "No alert"}</span></li>)}
            </ul>
          ) : <div className="compact-empty"><p>No reminders are scheduled yet.</p><Link to="/app/reminders">Create a reminder <ArrowRight aria-hidden="true" /></Link></div>}
        </section>

        <section className="panel native-panel">
          <div className="panel-heading"><div><span className="section-kicker">KEPT CLOSE</span><h2>Recent Memories</h2></div><Link to="/app/memories" className="text-link">Open memories <ArrowRight aria-hidden="true" /></Link></div>
          {data?.memories === null ? <p className="muted-copy">Memories could not be loaded.</p> : memories.length ? (
            <ul className="memory-mini-list">{memories.slice(0, 3).map((memory) => <li key={memory.id}><span className="memory-mini-icon"><BookHeart aria-hidden="true" /></span><span><strong>{memory.title}</strong><small>{memory.category || memory.type || "Memory"} · {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(memory.createdAt))}</small></span></li>)}</ul>
          ) : <div className="compact-empty"><p>Save a note, photo, or voice memory to find it here.</p><Link to="/app/memories">Add a memory <ArrowRight aria-hidden="true" /></Link></div>}
        </section>
      </div>
      )}

      <section className="gentle-banner native-gentle-banner"><div className="gentle-banner-icon"><Activity aria-hidden="true" /></div><div><span className="section-kicker">A GENTLE REMINDER</span><p>Small steps count. Your care space is here to help keep them in view.</p></div><Link to="/app/settings" className="text-link">Open Settings <Settings2 aria-hidden="true" /></Link></section>
    </div>
  );
}
