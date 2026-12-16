import { API_BASE_URL } from '../constants/api';
import { getToken } from './authStorage';
import { networkMonitor } from './networkMonitor';
import {
  getPendingSyncItems,
  markSyncItemSynced,
  markSyncItemFailed,
  markSyncItemProcessing,
  getPendingCount,
} from '../database/repositories/syncQueueRepository';
import {
  markGameResultSynced,
  markCognitiveScoreSynced,
  upsertServerGameResults,
  upsertServerCognitiveScores,
} from '../database/repositories/gameRepository';
import { markMemorySynced, upsertServerMemories } from '../database/repositories/memoryRepository';
import { markTaskSynced, upsertServerTasks } from '../database/repositories/taskRepository';
import { markProfileSynced, saveServerProfile } from '../database/repositories/profileRepository';
import { upsertServerAlerts, markAlertSynced } from '../database/repositories/alertRepository';
import { resetStaleProcessingItems } from '../database/repositories/syncQueueRepository';

export type SyncState = 'SYNCED' | 'OFFLINE' | 'SYNCING' | 'PENDING';
type SyncListener = (state: SyncState, pendingCount: number) => void;

class SyncManager {
  private isSyncing: boolean = false;
  private syncRequestedWhileBusy: boolean = false;
  private currentUserId: string | null = null;
  private listeners: Set<SyncListener> = new Set();
  private lastSyncTimestamp: string | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.init();
  }

  private init() {
    resetStaleProcessingItems().catch(() => {});
    networkMonitor.subscribe((isOnline) => {
      if (isOnline) {
        this.triggerSync();
      } else {
        this.notifyListeners('OFFLINE');
      }
    });
  }

  public setUserId(userId: string | null) {
    const normalizedUserId = userId?.trim() || null;
    if (this.currentUserId !== normalizedUserId) {
      this.lastSyncTimestamp = null;
    }
    this.currentUserId = normalizedUserId;
    if (!normalizedUserId && this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (normalizedUserId) {
      this.triggerSync();
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    this.updateStatus();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async notifyListeners(forcedState?: SyncState) {
    // Never expose or upload another account's queued work when the active
    // authenticated user has not been established.
    const pending = this.currentUserId
      ? await getPendingCount(this.currentUserId)
      : 0;
    let state: SyncState = forcedState || 'SYNCED';

    if (!forcedState) {
      if (!networkMonitor.getIsOnline()) {
        state = 'OFFLINE';
      } else if (this.isSyncing) {
        state = 'SYNCING';
      } else if (pending > 0) {
        state = 'PENDING';
      } else {
        state = 'SYNCED';
      }
    }

    this.listeners.forEach((listener) => {
      try {
        listener(state, pending);
      } catch (e) {
        console.error('Error in sync listener:', e);
      }
    });
  }

  public async updateStatus() {
    await this.notifyListeners();
  }

  /**
   * Triggers background synchronization.
   */
  public async triggerSync(forceRetry = false): Promise<void> {
    if (this.isSyncing) {
      this.syncRequestedWhileBusy = true;
      return;
    }
    if (!this.currentUserId) {
      await this.notifyListeners();
      return;
    }
    if (!networkMonitor.getIsOnline()) {
      await this.notifyListeners('OFFLINE');
      return;
    }

    const token = await getToken();
    if (!token) {
      // Not logged in yet; cannot sync with server
      await this.notifyListeners();
      return;
    }

    this.isSyncing = true;
    await this.notifyListeners('SYNCING');

    try {
      // 1. Process pending outgoing changes (Push)
      await this.processPushQueue(token, forceRetry);

      // 2. Fetch server changes (Pull)
      await this.processPull(token);

      await this.notifyListeners('SYNCED');
    } catch (error) {
      console.warn('Sync attempt encountered an error:', error);
      await this.notifyListeners();
    } finally {
      this.isSyncing = false;
      await this.notifyListeners();
      if (this.syncRequestedWhileBusy) {
        this.syncRequestedWhileBusy = false;
        void this.triggerSync(forceRetry);
      }
    }
  }

  /**
   * Push pending items to backend.
   */
  private async processPushQueue(token: string, forceRetry: boolean): Promise<void> {
    const queuedItems = await getPendingSyncItems(this.currentUserId || undefined);
    const now = Date.now();
    const pendingItems = queuedItems.filter((item) => {
      if (forceRetry || item.retryCount <= 0) return true;
      const backoffMs = Math.min(60 * 60 * 1000, 30_000 * 2 ** Math.min(item.retryCount - 1, 7));
      return now - new Date(item.updatedAt).getTime() >= backoffMs;
    });
    if (queuedItems.length > 0 && pendingItems.length === 0) {
      const earliest = Math.min(...queuedItems.map((item) => {
        const backoffMs = Math.min(60 * 60 * 1000, 30_000 * 2 ** Math.min(Math.max(0, item.retryCount - 1), 7));
        return new Date(item.updatedAt).getTime() + backoffMs;
      }));
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        void this.triggerSync();
      }, Math.max(1000, earliest - now));
    }
    if (pendingItems.length === 0) return;

    for (const item of pendingItems) {
      await markSyncItemProcessing(item.id);
    }

    const payloadItems = pendingItems.map((item) => ({
      id: item.id,
      entityType: item.entityType,
      entityId: item.entityId,
      operation: item.operation,
      payload: item.payload,
      clientTimestamp: item.createdAt,
    }));

    try {
      const response = await fetch(`${API_BASE_URL}/api/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items: payloadItems }),
      });

      if (!response.ok) {
        const errorText = `Server returned ${response.status}`;
        for (const item of pendingItems) {
          await markSyncItemFailed(item.id, errorText);
        }
        return;
      }

      const data = await response.json();
      if (!data.success || !Array.isArray(data.results)) {
        for (const item of pendingItems) {
          await markSyncItemFailed(item.id, 'Invalid server response');
        }
        return;
      }

      const resultsById = new Map<string, any>(
        data.results.map((result: any) => [String(result.id), result]),
      );

      for (const item of pendingItems) {
        const res = resultsById.get(item.id);
        if (!res) {
          await markSyncItemFailed(item.id, 'Server did not return a result for this queued change.');
          continue;
        }
        if (res.status === 'SUCCESS') {
          // Update entity local sync status
          await this.markEntitySynced(res.entityType, res.entityId);
          // Remove from queue
          await markSyncItemSynced(res.id);
        } else {
          await markSyncItemFailed(res.id, res.error || 'Sync error');
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Network error during push';
      for (const item of pendingItems) {
        await markSyncItemFailed(item.id, errorMsg);
      }
      throw err;
    }
  }

  /**
   * Pull server updates into local database.
   */
  private async processPull(token: string): Promise<void> {
    try {
      let url = `${API_BASE_URL}/api/sync/pull`;
      if (this.lastSyncTimestamp) {
        url += `?since=${encodeURIComponent(this.lastSyncTimestamp)}`;
      }

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) return;

      const result = await response.json();
      if (!result.success || !result.data) return;

      const { data } = result;

      if (this.currentUserId) {
        if (Array.isArray(data.memories) && data.memories.length > 0) {
          await upsertServerMemories(this.currentUserId, data.memories);
        }

        if (Array.isArray(data.tasks) && data.tasks.length > 0) {
          await upsertServerTasks(this.currentUserId, data.tasks);
        }
        if (Array.isArray(data.alerts) && data.alerts.length > 0) {
          await upsertServerAlerts(data.alerts);
        }

        if (Array.isArray(data.gameResults) && data.gameResults.length > 0) {
          await upsertServerGameResults(this.currentUserId, data.gameResults);
        }

        if (Array.isArray(data.cognitiveScores) && data.cognitiveScores.length > 0) {
          await upsertServerCognitiveScores(this.currentUserId, data.cognitiveScores);
        }

        if (data.profile) {
          await saveServerProfile({
            userId: data.profile.id,
            fullName: data.profile.fullName,
            email: data.profile.email,
            role: data.profile.role,
            age: data.profile.age,
            phone: data.profile.phone,
            dateOfBirth: data.profile.dateOfBirth,
            gender: data.profile.gender,
            address: data.profile.address,
            city: data.profile.city,
            bloodGroup: data.profile.bloodGroup,
            medicalNotes: data.profile.medicalNotes,
            profileImageUrl: data.profile.profileImageUrl,
            language: data.profile.language,
            caregiverName: data.profile.caregiverName,
            caregiverAccess: data.profile.caregiverAccess,
            gpsSharing: data.profile.gpsSharing,
            textSize: data.profile.textSize,
            syncStatus: 'SYNCED',
          });
        }
      }

      this.lastSyncTimestamp = data.timestamp || new Date().toISOString();
    } catch (error) {
      console.warn('Pull sync error:', error);
    }
  }

  private async markEntitySynced(entityType: string, entityId: string): Promise<void> {
    switch (entityType) {
      case 'GAME_RESULT':
        await markGameResultSynced(entityId);
        break;
      case 'COGNITIVE_SCORE':
        await markCognitiveScoreSynced(entityId);
        break;
      case 'MEMORY':
        await markMemorySynced(entityId);
        break;
      case 'TASK':
        await markTaskSynced(entityId);
        break;
      case 'ALERT':
        await markAlertSynced(entityId);
        break;
      case 'PROFILE':
        await markProfileSynced(entityId);
        break;
    }
  }
}

export const syncManager = new SyncManager();
