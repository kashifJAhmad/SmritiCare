import { useCallback, useEffect, useState } from "react";

export function useResource<T>(load: () => Promise<T>, refreshIntervalMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    load()
      .then((value) => {
        if (active) setData(value);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load this information.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [load, revision]);

  useEffect(() => {
    if (refreshIntervalMs <= 0) return;
    let active = true;
    const refresh = () => {
      if (document.visibilityState === "hidden") return;
      load().then((value) => {
        if (active) {
          setData(value);
          setError(null);
        }
      }).catch(() => {
        // Preserve the last successful snapshot during a transient refresh failure.
      });
    };
    const interval = window.setInterval(refresh, refreshIntervalMs);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [load, refreshIntervalMs]);

  const reload = useCallback(() => setRevision((value) => value + 1), []);
  return { data, loading, error, reload, setData };
}
