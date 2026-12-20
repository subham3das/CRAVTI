/**
 * Sync Queue infrastructure for offline operation persistence & sync engine tracking.
 * Persists operations in Electron SQLite when available (fallback memory list in tests/browser).
 */
export const SYNC_OPERATIONS = Object.freeze({
  CREATE_ORDER: 'CREATE_ORDER',
  UPDATE_ORDER: 'Update Order',
  UPDATE_ORDER_STATUS: 'UPDATE_ORDER_STATUS',
  UPDATE_TABLE_STATUS: 'UPDATE_TABLE_STATUS',
  PAYMENT: 'PAYMENT',
  CREATE_BILL: 'CREATE_BILL',
  TABLE_UPDATE: 'Table Update',
  MENU_UPDATE: 'Menu Update',
});

export const SYNC_STATUS = Object.freeze({
  PENDING: 'PENDING',
  SYNCING: 'SYNCING',
  PROCESSING: 'PROCESSING',
  SYNCED: 'SYNCED',
  FAILED: 'FAILED',
});

const ALLOWED_OPERATIONS = new Set([
  ...Object.values(SYNC_OPERATIONS),
  'Create Order',
  'Payment',
]);

function generateUuid() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getQueueBridge() {
  if (typeof window === 'undefined') return null;
  return window.cravitiDesktop?.syncQueue || null;
}

class SyncQueue {
  constructor() {
    this._memoryQueue = [];
    this._archivedQueue = [];
    this._idMappings = {};
  }

  createItem(operationType, payload = {}) {
    if (!ALLOWED_OPERATIONS.has(operationType)) {
      throw new Error(`Unsupported sync operation type: ${operationType}`);
    }
    return {
      uuid: generateUuid(),
      operationType,
      payload,
      createdTime: new Date().toISOString(),
      retryCount: 0,
      status: SYNC_STATUS.PENDING,
    };
  }

  async enqueue(operationType, payload = {}) {
    const item = this.createItem(operationType, payload);
    const bridge = getQueueBridge();
    if (bridge) {
      return bridge.enqueue(item);
    }
    const stored = {
      uuid: item.uuid,
      operation_type: item.operationType,
      payload: JSON.stringify(item.payload),
      created_time: item.createdTime,
      retry_count: item.retryCount,
      status: item.status,
    };
    this._memoryQueue.push(stored);
    return stored;
  }

  async list(status = null) {
    const bridge = getQueueBridge();
    if (bridge) {
      return bridge.list(status);
    }
    if (!status) return [...this._memoryQueue];
    const target = String(status).toUpperCase();
    return this._memoryQueue.filter((item) => String(item.status || '').toUpperCase() === target);
  }

  async getPending() {
    return this.list(SYNC_STATUS.PENDING);
  }

  async getSyncable() {
    const bridge = getQueueBridge();
    if (bridge?.listSyncable) {
      return bridge.listSyncable();
    }
    return this._memoryQueue.filter((item) =>
      ['PENDING', 'FAILED'].includes(String(item.status || '').toUpperCase())
    );
  }

  async updateStatus(uuid, status, extra = {}) {
    const bridge = getQueueBridge();
    if (bridge) {
      return bridge.update(uuid, { status, ...extra });
    }
    const target = this._memoryQueue.find((item) => item.uuid === uuid);
    if (!target) return null;
    Object.assign(target, { status, ...extra, updated_at: new Date().toISOString() });
    return { ...target };
  }

  async archive(uuid, localOrderId = null) {
    const bridge = getQueueBridge();
    if (bridge?.archive) {
      return bridge.archive(uuid, localOrderId);
    }
    const idx = this._memoryQueue.findIndex((item) => item.uuid === uuid);
    if (idx === -1) return { archived: false, uuid };
    const [removed] = this._memoryQueue.splice(idx, 1);
    this._archivedQueue.push({
      ...removed,
      status: SYNC_STATUS.SYNCED,
      archived_at: new Date().toISOString(),
    });
    return { archived: true, uuid };
  }

  async saveIdMapping({
    localId,
    localOrderNumber = null,
    serverId,
    serverOrderNumber = null,
    entityType = 'order',
  }) {
    const bridge = getQueueBridge();
    if (bridge?.saveIdMapping) {
      return bridge.saveIdMapping({
        localId,
        localOrderNumber,
        serverId,
        serverOrderNumber,
        entityType,
      });
    }
    if (localId) {
      this._idMappings[String(localId)] = {
        localId: String(localId),
        serverId: String(serverId),
        serverOrderNumber,
        entityType,
      };
    }
    if (localOrderNumber) {
      this._idMappings[String(localOrderNumber)] = {
        localId: String(localOrderNumber),
        serverId: String(serverId),
        serverOrderNumber,
        entityType,
      };
    }
    return this._idMappings[String(localId || localOrderNumber)] || null;
  }

  async getIdMapping(localId) {
    if (!localId) return null;
    const bridge = getQueueBridge();
    if (bridge?.getIdMapping) {
      return bridge.getIdMapping(localId);
    }
    return this._idMappings[String(localId)] || null;
  }

  async getAllIdMappings() {
    const bridge = getQueueBridge();
    if (bridge?.getAllIdMappings) {
      return bridge.getAllIdMappings();
    }
    return { ...this._idMappings };
  }
}

export const syncQueue = new SyncQueue();
export default syncQueue;
