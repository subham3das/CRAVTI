import { networkMonitor } from './networkMonitor.js';
import { syncQueue, SYNC_OPERATIONS, SYNC_STATUS } from './syncQueue.js';

const OPERATION_PRIORITY = Object.freeze({
  [SYNC_OPERATIONS.CREATE_ORDER]: 1,
  'Create Order': 1,
  [SYNC_OPERATIONS.UPDATE_ORDER_STATUS]: 2,
  [SYNC_OPERATIONS.PAYMENT]: 3,
  Payment: 3,
  [SYNC_OPERATIONS.CREATE_BILL]: 4,
  [SYNC_OPERATIONS.UPDATE_TABLE_STATUS]: 5,
});

function parsePayload(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function getLocalOrderKey(payload = {}) {
  return (
    payload.localUuid ||
    payload.localOrderId ||
    payload.orderId ||
    payload.id ||
    payload.orderNumber ||
    null
  );
}

function hasStoredAuthToken() {
  if (typeof localStorage === 'undefined') return true;
  return Boolean(
    localStorage.getItem('restaurantAccessToken') || localStorage.getItem('craviti_token')
  );
}

async function defaultSyncTransport(body) {
  const { api } = await import('../shared/services/api.js');
  const response = await api.post('/sync/offline', body);
  return response.data;
}

/**
 * Automatic Offline Sync Engine.
 * Monitors connectivity, runs dependency-ordered queue synchronization with duplicate protection,
 * maps local IDs to server IDs, and retries failed operations automatically.
 */
class SyncManager {
  constructor({ monitor = networkMonitor, queue = syncQueue, transport = null } = {}) {
    this._monitor = monitor;
    this._queue = queue;
    this._transport = transport;
    this._unsubscribe = null;
    this._retryInterval = null;
    this._bootTimer = null;
    this._syncing = false;
    this._lastReadPendingCount = 0;
    this._lastSyncedCount = 0;
    this._lastFailedCount = 0;
    this._lastCheckedAt = null;
  }

  setTransport(transportFn) {
    this._transport = transportFn;
  }

  start() {
    if (this._unsubscribe) return;

    this._unsubscribe = this._monitor.subscribe(async (current, previous) => {
      if (current.online && (!previous || !previous.online)) {
        await this.onNetworkRestored();
      }
    });

    // Startup sync check if app reopened while internet is available
    if (typeof window !== 'undefined' && this._monitor.isOnline()) {
      this._bootTimer = setTimeout(() => {
        if (this._monitor.isOnline()) {
          this.syncPendingQueue().catch(() => {});
        }
      }, 1500);
    }

    // Periodic retry loop while online if failed/pending operations exist
    if (typeof setInterval !== 'undefined') {
      this._retryInterval = setInterval(() => {
        if (this._monitor.isOnline() && !this._syncing) {
          this.syncPendingQueue().catch(() => {});
        }
      }, 30000);
    }
  }

  stop() {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
    }
    if (this._bootTimer) {
      clearTimeout(this._bootTimer);
      this._bootTimer = null;
    }
    if (this._retryInterval) {
      clearInterval(this._retryInterval);
      this._retryInterval = null;
    }
  }

  async onNetworkRestored() {
    console.info('[DesktopDebug] Sync Triggered (network restored)');
    const result = await this.syncPendingQueue();
    if (!result?.stoppedOffline && !result?.skipped && typeof window !== 'undefined' && window.cravitiDesktop?.isElectron) {
      try {
        const { runBackgroundDeltaRefresh } = await import('./offlineBootstrap.js');
        await runBackgroundDeltaRefresh({ force: true });
        if (typeof CustomEvent !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('craviti:offline-data-refreshed', {
              detail: { syncedCount: result?.syncedCount || 0 },
            })
          );
        }
      } catch {
        // non-fatal background refresh
      }
    }
    return result;
  }

  async readPendingQueue() {
    const items = await this._queue.getSyncable();
    this._lastReadPendingCount = items.length;
    this._lastCheckedAt = new Date().toISOString();
    return items;
  }

  /**
   * Sort by timestamp first so lifecycle transitions (occupied -> available) stay chronological,
   * then break ties by dependency priority (CREATE_ORDER -> STATUS -> PAYMENT -> BILL -> TABLE).
   */
  _sortQueueItems(items = []) {
    return [...items].sort((a, b) => {
      const timeA = String(a.created_time || '');
      const timeB = String(b.created_time || '');
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      const prioA = OPERATION_PRIORITY[a.operation_type] ?? 99;
      const prioB = OPERATION_PRIORITY[b.operation_type] ?? 99;
      return prioA - prioB;
    });
  }

  async _sendOperation(body) {
    const fn = this._transport || defaultSyncTransport;
    return fn(body);
  }

  async syncPendingQueue({ skipAuthCheck = false } = {}) {
    if (this._syncing || this._monitor.isOffline()) {
      return { skipped: true, syncedCount: 0, failedCount: 0, skippedCount: 0, stoppedOffline: this._monitor.isOffline() };
    }

    if (!skipAuthCheck && !hasStoredAuthToken()) {
      return { skipped: true, reason: 'no_auth_token', syncedCount: 0, failedCount: 0, skippedCount: 0 };
    }

    console.info('[DesktopDebug] Sync Triggered (pending queue check)');

    this._syncing = true;
    this._emitSyncStatus({ syncing: true });
    let syncedCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    let stoppedOffline = false;

    try {
      const rawItems = await this.readPendingQueue();
      if (rawItems.length === 0) {
        return { syncedCount: 0, failedCount: 0, skippedCount: 0, stoppedOffline: false };
      }

      const orderedItems = this._sortQueueItems(rawItems);
      const idMappings = await this._queue.getAllIdMappings();
      const failedParentOrderIds = new Set();

      for (const item of orderedItems) {
        if (this._monitor.isOffline()) {
          stoppedOffline = true;
          break;
        }

        const opType = item.operation_type;
        const payload = parsePayload(item.payload);
        const localOrderKey = getLocalOrderKey(payload);
        const mappedServer =
          (localOrderKey && idMappings[String(localOrderKey)]?.serverId) ||
          (payload.orderNumber && idMappings[String(payload.orderNumber)]?.serverId) ||
          null;

        const isCreateOrder = opType === SYNC_OPERATIONS.CREATE_ORDER || opType === 'Create Order';
        const requiresParentOrder = [
          SYNC_OPERATIONS.UPDATE_ORDER_STATUS,
          SYNC_OPERATIONS.PAYMENT,
          'Payment',
          SYNC_OPERATIONS.CREATE_BILL,
        ].includes(opType);

        // Never sync dependent order operations before parent order has a server ID
        if (requiresParentOrder && !mappedServer) {
          if (localOrderKey && failedParentOrderIds.has(String(localOrderKey))) {
            skippedCount += 1;
            continue;
          }
          // Skip safely until parent CREATE_ORDER succeeds
          skippedCount += 1;
          continue;
        }

        await this._queue.updateStatus(item.uuid, SYNC_STATUS.SYNCING);

        try {
          const res = await this._sendOperation({
            uuid: item.uuid,
            operationType: opType,
            timestamp: item.created_time,
            localOrderId: localOrderKey,
            serverOrderId: mappedServer,
            payload,
          });

          const responseData = res?.data || res;
          const serverId = responseData?.serverOrderId || res?.serverOrderId || mappedServer;
          const serverOrderNumber = responseData?.orderNumber || null;

          if (isCreateOrder && serverId) {
            await this._queue.saveIdMapping({
              localId: payload.localUuid || payload.id || localOrderKey,
              localOrderNumber: payload.orderNumber || null,
              serverId,
              serverOrderNumber,
              entityType: 'order',
            });
            if (localOrderKey) {
              idMappings[String(localOrderKey)] = { localId: String(localOrderKey), serverId };
            }
            if (payload.orderNumber) {
              idMappings[String(payload.orderNumber)] = { localId: String(payload.orderNumber), serverId };
            }
          }

          await this._queue.archive(item.uuid, localOrderKey);
          syncedCount += 1;
        } catch (err) {
          const nextRetry = Number(item.retry_count || 0) + 1;
          await this._queue.updateStatus(item.uuid, SYNC_STATUS.FAILED, {
            retry_count: nextRetry,
            last_error: err?.response?.data?.message || err?.message || 'Sync error',
          });
          failedCount += 1;

          if (isCreateOrder && localOrderKey) {
            failedParentOrderIds.add(String(localOrderKey));
          }

          // Stop batch if network went offline mid-sync (avoid cascading failures)
          const isNetworkDisconnect = this._monitor.isOffline() || !err?.response;
          if (isNetworkDisconnect) {
            stoppedOffline = true;
            break;
          }
        }
      }

      this._lastSyncedCount += syncedCount;
      this._lastFailedCount = failedCount;
      if (syncedCount > 0 && typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('craviti:offline-sync-complete', {
            detail: { syncedCount, failedCount, stoppedOffline },
          })
        );
      }
      return { syncedCount, failedCount, skippedCount, stoppedOffline };
    } finally {
      this._syncing = false;
      this._emitSyncStatus({ syncing: false, syncedCount, failedCount, stoppedOffline });
    }
  }

  _emitSyncStatus(detail = {}) {
    if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.__CRAVITI_SYNC_STATE__ = { ...this.getState(), ...detail };
      window.dispatchEvent(
        new CustomEvent('craviti:offline-sync-status', {
          detail: { ...this.getState(), ...detail },
        })
      );
    }
  }

  getState() {
    return {
      running: Boolean(this._unsubscribe),
      syncing: this._syncing,
      lastReadPendingCount: this._lastReadPendingCount,
      lastSyncedCount: this._lastSyncedCount,
      lastFailedCount: this._lastFailedCount,
      lastCheckedAt: this._lastCheckedAt,
    };
  }
}

export const syncManager = new SyncManager();
export default syncManager;
