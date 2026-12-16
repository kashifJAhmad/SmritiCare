import { useEffect } from "react";
import { AppState } from "react-native";

/** Refresh a mounted screen periodically and when Android returns to foreground. */
export function useForegroundRefresh(refresh: () => void | Promise<void>, intervalMs = 30_000): void {
  useEffect(() => {
    const run = () => {
      if (AppState.currentState === "active") {
        Promise.resolve(refresh()).catch(() => undefined);
      }
    };
    const interval = setInterval(run, intervalMs);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [intervalMs, refresh]);
}
