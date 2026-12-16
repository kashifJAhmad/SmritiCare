import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../constants/api';
import { getAuthenticatedUserId, getToken } from './authStorage';
import { networkMonitor } from './networkMonitor';

const CACHE_PREFIX = '@smriticCare_offline_api_cache:';
const MAX_CACHE_BYTES = 750_000;

type CachedApiResponse = {
  status: number;
  body: string;
  savedAt: string;
};

function cacheKey(userId: string, url: string): string {
  return `${CACHE_PREFIX}${encodeURIComponent(userId)}:${encodeURIComponent(url)}`;
}

function isCacheableRead(url: string, method: string): boolean {
  if (method !== 'GET' || !url.startsWith(`${API_BASE_URL}/`)) return false;
  // These endpoints contain fresh credentials or sensitive live location data.
  if (/\/api\/(auth|location)(\/|\?|$)/i.test(url)) return false;
  return true;
}

function cachedResponse(entry: CachedApiResponse): Response {
  const body = entry.body;
  // RN's fetch Response constructor is not available on every supported RN
  // runtime, so provide the Response methods used by our screens directly.
  return {
    ok: entry.status >= 200 && entry.status < 300,
    status: entry.status,
    statusText: 'Offline cache',
    headers: { get: (name: string) => name.toLowerCase() === 'x-smriticcare-cache' ? 'hit' : null } as any,
    json: async () => JSON.parse(body),
    text: async () => body,
    clone: () => cachedResponse(entry),
  } as Response;
}

async function readCache(userId: string, url: string): Promise<Response | null> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(userId, url));
    if (!raw) return null;
    const entry = JSON.parse(raw) as CachedApiResponse;
    if (typeof entry.body !== 'string' || !Number.isInteger(entry.status)) return null;
    return cachedResponse(entry);
  } catch (error) {
    console.warn('Could not read the offline API cache:', error);
    return null;
  }
}

/**
 * Network-first API fetch with a per-account cache for successful GETs.
 * Mutations are never replayed generically: only domain sync operations with
 * backend idempotency guarantees may be queued while offline.
 */
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = typeof input === 'string' ? input : input.toString();
  const method = String(init.method || 'GET').toUpperCase();
  if (!isCacheableRead(url, method)) return fetch(input, init);

  const [userId, token] = await Promise.all([getAuthenticatedUserId(), getToken()]);
  const hasAuth = Boolean(token || (init.headers as Record<string, string> | undefined)?.Authorization);
  if (!userId || !hasAuth) return fetch(input, init);

  const cached = await readCache(userId, url);
  if (!networkMonitor.getIsOnline()) await networkMonitor.refresh();
  if (!networkMonitor.getIsOnline()) {
    if (cached) return cached;
    throw new Error('You are offline and no saved copy of this information is available yet.');
  }

  try {
    const response = await fetch(input, init);
    if (response.ok) {
      const body = await response.clone().text();
      if (body.length <= MAX_CACHE_BYTES) {
        const entry: CachedApiResponse = {
          status: response.status,
          body,
          savedAt: new Date().toISOString(),
        };
        await AsyncStorage.setItem(cacheKey(userId, url), JSON.stringify(entry));
      }
    } else if (response.status >= 500 && cached) {
      return cached;
    }
    return response;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

export async function clearOfflineApiCache(userId: string): Promise<void> {
  try {
    const prefix = `${CACHE_PREFIX}${encodeURIComponent(userId)}:`;
    const keys = await AsyncStorage.getAllKeys();
    const matching = keys.filter(key => key.startsWith(prefix));
    await Promise.all(matching.map(key => AsyncStorage.removeItem(key)));
  } catch (error) {
    console.warn('Could not clear the offline API cache:', error);
  }
}
