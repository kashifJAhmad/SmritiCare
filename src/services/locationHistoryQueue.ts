import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_BASE_URL } from "../constants/api";
import { getAuthenticatedUserId, getToken } from "./authStorage";
import { networkMonitor } from "./networkMonitor";

export type QueuedLocation = {
  id: string;
  userId: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recordedAt: string;
  source: string;
  sessionId: string;
};
const keyFor = (userId: string) => `@smriticCare_pending_location_history:${encodeURIComponent(userId)}`;

export async function enqueueLocation(record: QueuedLocation): Promise<number> {
  const activeUserId = await getAuthenticatedUserId();
  if (!activeUserId || record.userId !== activeUserId) throw new Error("Location queue account mismatch.");
  const key = keyFor(activeUserId);
  const records = JSON.parse((await AsyncStorage.getItem(key)) || "[]") as QueuedLocation[];
  if (!records.some((item) => item.id === record.id)) records.push(record);
  const bounded = records.slice(-1000);
  await AsyncStorage.setItem(key, JSON.stringify(bounded));
  return bounded.length;
}

export async function getPendingLocationCount(): Promise<number> {
  const userId = await getAuthenticatedUserId();
  if (!userId) return 0;
  try { return (JSON.parse((await AsyncStorage.getItem(keyFor(userId))) || "[]") as unknown[]).length; } catch { return 0; }
}

export async function clearPendingLocations(): Promise<void> {
  const userId = await getAuthenticatedUserId();
  if (userId) await AsyncStorage.removeItem(keyFor(userId));
}

export async function flushPendingLocations(): Promise<number> {
  const userId = await getAuthenticatedUserId();
  const token = await getToken();
  if (!userId || !token || !(await networkMonitor.refresh())) return getPendingLocationCount();
  const key = keyFor(userId);
  let records: QueuedLocation[];
  try { records = JSON.parse((await AsyncStorage.getItem(key)) || "[]") as QueuedLocation[]; } catch { return 0; }
  const pending: QueuedLocation[] = [];
  for (const item of records) {
    if (item.userId !== userId) continue;
    try {
      const response = await fetch(`${API_BASE_URL}/api/caregiver-ecosystem/location-history`, { method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, latitude: item.latitude, longitude: item.longitude, accuracy: item.accuracy, recordedAt: item.recordedAt, source: item.source, sessionId: item.sessionId }) });
      // Authorization/validation failures are permanent (for example, patient
      // consent was revoked while the device was offline). Retrying them would
      // retain stale sensitive coordinates indefinitely.
      if (!response.ok && (response.status === 408 || response.status === 429 || response.status >= 500)) pending.push(item);
    } catch { pending.push(item); break; }
  }
  if (pending.length) await AsyncStorage.setItem(key, JSON.stringify(pending));
  else await AsyncStorage.removeItem(key);
  return pending.length;
}
