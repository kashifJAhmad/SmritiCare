import { AlertCircle, LoaderCircle, RefreshCw } from "lucide-react";

export function LoadingState({ label = "Loading your care space…" }: { label?: string }) {
  return (
    <div className="state-card" role="status" aria-live="polite">
      <LoaderCircle className="state-icon animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function FullPageLoading({ label }: { label: string }) {
  return (
    <main className="full-page-loading">
      <LoadingState label={label} />
    </main>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <div className="error-copy">
        <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <p>{message}</p>
      </div>
      {onRetry ? (
        <button className="button button-soft" type="button" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-mark" aria-hidden="true">✳</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function InlineNotice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "success" | "warning" }) {
  return <div className={`inline-notice inline-notice-${tone}`} role={tone === "warning" ? "alert" : "status"}>{children}</div>;
}
