import { useCallback } from "react";
import { Activity, ArrowRight, Bell, BookHeart, CalendarDays, Clock3, RefreshCw, UsersRound } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import type { AlertItem, CaregiverConnection, MemoryItem, TaskItem } from "../api/types";
import { useAuth } from "../auth/AuthProvider";
import { ErrorState, InlineNotice, LoadingState } from "../components/States";
import { PageHeading } from "../components/PageHeading";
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
  return Number.isNaN(date.getTime()) ? "Time not set" : new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

export function DashboardPage() {
  const { user, token, sessionError } = useAuth();
  const load = useCallback(async (): Promise<DashboardData> => {
    if (!token || !user) throw new Error("Please sign in again to load your care space.");
    const [tasksResult, memoriesResult, alertsResult, connectionsResult] = await Promise.allSettled([
      api.tasks(token),
      api.memories(token),
      api.alerts(token),
      user.role === "CAREGIVER" ? api.patients(token) : api.caregiver(token),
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
      connections: user.role === "CAREGIVER" && connectionValue && "patients" in connectionValue ? connectionValue.patients : null,
      caregiverConnected: user.role === "PATIENT" && !!(connectionValue && "caregiver" in connectionValue && connectionValue.caregiver),
      issues,
    };
  }, [token, user]);
  const { data, loading, error, reload } = useResource(load);

  if (loading) return <LoadingState />;
  if (error) return <><PageHeading eyebrow="YOUR CARE SPACE" title="Overview" description="A clear view of the things you’ve saved and planned." /><ErrorState message={error} onRetry={reload} /></>;

  const tasks = data?.tasks ?? [];
  const memories = data?.memories ?? [];
  const activeTasks = tasks.filter((task) => !task.completed).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const activeAlerts = (data?.alerts ?? []).filter((alert) => alert.status === "ACTIVE");
  const networkCount = user?.role === "CAREGIVER" ? data?.connections?.length ?? null : data?.caregiverConnected ? 1 : 0;
  const stats = [
    { icon: CalendarDays, label: "Open reminders", value: data?.tasks === null ? "—" : String(activeTasks.length), detail: "Across your current plan", to: "/app/reminders", tone: "sage" },
    { icon: BookHeart, label: "Saved memories", value: data?.memories === null ? "—" : String(memories.length), detail: "Notes, photos & voice", to: "/app/memories", tone: "sand" },
    { icon: Bell, label: "Active alerts", value: data?.alerts === null ? "—" : String(activeAlerts.length), detail: "Needs your attention", to: "/app/reminders", tone: "rose" },
    { icon: UsersRound, label: user?.role === "CAREGIVER" ? "Connected patients" : "Caregiver link", value: networkCount === null ? "—" : user?.role === "PATIENT" ? (networkCount ? "Connected" : "Not linked") : String(networkCount), detail: "Your trusted care network", to: "/app/caregiver", tone: "blue" },
  ];

  return (
    <div className="page-stack">
      <PageHeading eyebrow={user?.role === "CAREGIVER" ? "CAREGIVER SPACE" : "PATIENT SPACE"} title={`Good day, ${user?.fullName?.trim().split(/\s+/)[0] || "there"}.`} description="Here’s what’s in your SmritiCare space today." actions={<button className="button button-soft" type="button" onClick={reload}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh</button>} />
      {sessionError ? <InlineNotice tone="warning">Your saved sign-in could not be checked with the server. {sessionError}</InlineNotice> : null}
      {data?.issues.length ? <InlineNotice tone="warning">Some information could not be loaded. {data.issues.join(" ")}</InlineNotice> : null}

      <section className="stat-grid" aria-label="Care space summary">
        {stats.map(({ icon: Icon, label, value, detail, to, tone }) => (
          <Link className="stat-card" to={to} key={label}>
            <div className={`stat-icon stat-icon-${tone}`}><Icon aria-hidden="true" /></div>
            <span className="stat-label">{label}</span>
            <strong className="stat-value">{value}</strong>
            <span className="stat-detail">{detail}</span>
            <ArrowRight className="stat-arrow" aria-hidden="true" />
          </Link>
        ))}
      </section>

      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading"><div><span className="section-kicker">UP NEXT</span><h2>Today’s reminders</h2></div><Link to="/app/reminders" className="text-link">See all <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div>
          {data?.tasks === null ? <p className="muted-copy">Reminders could not be loaded.</p> : activeTasks.length ? (
            <ul className="simple-list">
              {activeTasks.slice(0, 4).map((task) => <li className="reminder-row" key={task.id}><span className="reminder-check"><Clock3 aria-hidden="true" /></span><span className="reminder-main"><strong>{task.title}</strong><small>{task.category || "Reminder"} · {dateLabel(task.scheduledAt)}</small></span><span className={`repeat-tag${task.reminderEnabled ? "" : " repeat-muted"}`}>{task.reminderEnabled ? "Reminder on" : "No alert"}</span></li>)}
            </ul>
          ) : <div className="compact-empty"><p>No reminders are scheduled yet.</p><Link to="/app/reminders">Create a reminder <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div>}
        </section>

        <section className="panel memories-panel">
          <div className="panel-heading"><div><span className="section-kicker">KEPT CLOSE</span><h2>Recent memories</h2></div><Link to="/app/memories" className="text-link">Open memories <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div>
          {data?.memories === null ? <p className="muted-copy">Memories could not be loaded.</p> : memories.length ? (
            <ul className="memory-mini-list">{memories.slice(0, 3).map((memory) => <li key={memory.id}><span className="memory-mini-icon"><BookHeart aria-hidden="true" /></span><span><strong>{memory.title}</strong><small>{memory.category || memory.type || "Memory"} · {new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(memory.createdAt))}</small></span></li>)}</ul>
          ) : <div className="compact-empty"><p>Save a note, photo, or voice memory to find it here.</p><Link to="/app/memories">Add a memory <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></div>}
        </section>
      </div>

      <section className="gentle-banner"><div className="gentle-banner-icon"><Activity aria-hidden="true" /></div><div><span className="section-kicker">A GENTLE REMINDER</span><p>Small steps count. Your care space is here to help keep them in view.</p></div><Link to="/app/profile" className="text-link">Review your profile <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link></section>
    </div>
  );
}
