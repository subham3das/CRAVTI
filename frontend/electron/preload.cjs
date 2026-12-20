const { contextBridge, ipcRenderer } = require('electron');

const ALLOWED_CHANNELS = new Set([
  'desktop:ping',
  'db:status',
  'db:query',
  'db:get',
  'db:insert',
  'db:update',
  'db:delete',
  'db:cacheMenu',
  'db:getCachedMenu',
  'db:createOfflineOrder',
  'db:getOfflineLiveOrders',
  'db:getOfflineHistoricalOrders',
  'db:updateOfflineOrderStatus',
  'db:completeOfflineOrderPayment',
  'db:getOfflineReceipt',
  'db:generateOfflineKitchenSlip',
  'db:getOfflineTables',
  'db:updateOfflineTableStatus',
  'syncQueue:enqueue',
  'syncQueue:list',
  'syncQueue:listSyncable',
  'syncQueue:update',
  'syncQueue:archive',
  'sync:saveIdMapping',
  'sync:getIdMapping',
  'sync:getAllIdMappings',
  'network:status',
  'bootstrap:getState',
  'bootstrap:saveBundle',
  'bootstrap:cacheImages',
  'bootstrap:clearAuth',
  'auth:saveSession',
  'auth:getSession',
  'auth:clearSession',
  'db:cacheServerOrders',
  'db:getOfflineDashboard',
  'db:getOfflineAnalytics',
]);

function invokeChannel(channel, payload) {
  if (!ALLOWED_CHANNELS.has(channel)) {
    return Promise.reject(new Error(`Blocked IPC channel: ${channel}`));
  }
  return ipcRenderer.invoke(channel, payload);
}

// Bridge exposing desktop runtime info, local SQLite gateway, and sync queue IPC
// so React components never touch SQLite directly.
contextBridge.exposeInMainWorld('cravitiDesktop', {
  isElectron: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  db: {
    status: () => invokeChannel('db:status'),
    query: (table, filters = {}, options = {}) =>
      invokeChannel('db:query', { table, filters, options }),
    get: (table, id, idColumn = 'id') =>
      invokeChannel('db:get', { table, id, idColumn }),
    insert: (table, record) => invokeChannel('db:insert', { table, record }),
    update: (table, id, patch, idColumn = 'id') =>
      invokeChannel('db:update', { table, id, patch, idColumn }),
    delete: (table, id, idColumn = 'id') =>
      invokeChannel('db:delete', { table, id, idColumn }),
    cacheMenu: (data) => invokeChannel('db:cacheMenu', data),
    getCachedMenu: (filters = {}) => invokeChannel('db:getCachedMenu', filters),
    createOfflineOrder: (data) => invokeChannel('db:createOfflineOrder', data),
    getOfflineLiveOrders: (filters = {}) => invokeChannel('db:getOfflineLiveOrders', filters),
    getOfflineHistoricalOrders: (filters = {}) =>
      invokeChannel('db:getOfflineHistoricalOrders', filters),
    updateOfflineOrderStatus: (data) => invokeChannel('db:updateOfflineOrderStatus', data),
    completeOfflineOrderPayment: (data) => invokeChannel('db:completeOfflineOrderPayment', data),
    getOfflineReceipt: (data) => invokeChannel('db:getOfflineReceipt', data),
    generateOfflineKitchenSlip: (data) => invokeChannel('db:generateOfflineKitchenSlip', data),
    getOfflineTables: (filters = {}) => invokeChannel('db:getOfflineTables', filters),
    updateOfflineTableStatus: (data) => invokeChannel('db:updateOfflineTableStatus', data),
    cacheServerOrders: (data) => invokeChannel('db:cacheServerOrders', data),
    getOfflineDashboard: (filters = {}) => invokeChannel('db:getOfflineDashboard', filters),
    getOfflineAnalytics: (filters = {}) => invokeChannel('db:getOfflineAnalytics', filters),
  },
  auth: {
    saveSession: (data) => invokeChannel('auth:saveSession', data),
    getSession: () => invokeChannel('auth:getSession'),
    clearSession: () => invokeChannel('auth:clearSession'),
  },
  syncQueue: {
    enqueue: (item) => invokeChannel('syncQueue:enqueue', item),
    list: (status = null) => invokeChannel('syncQueue:list', status),
    listSyncable: () => invokeChannel('syncQueue:listSyncable'),
    update: (uuid, patch) => invokeChannel('syncQueue:update', { uuid, patch }),
    archive: (uuid, localOrderId = null) =>
      invokeChannel('syncQueue:archive', { uuid, localOrderId }),
    saveIdMapping: (data) => invokeChannel('sync:saveIdMapping', data),
    getIdMapping: (localId) => invokeChannel('sync:getIdMapping', localId),
    getAllIdMappings: () => invokeChannel('sync:getAllIdMappings'),
  },
  network: {
    status: () => invokeChannel('network:status'),
  },
  bootstrap: {
    getState: () => invokeChannel('bootstrap:getState'),
    saveBundle: (bundle) => invokeChannel('bootstrap:saveBundle', bundle),
    cacheImages: (urls) => invokeChannel('bootstrap:cacheImages', urls),
    clearAuth: () => invokeChannel('bootstrap:clearAuth'),
  },
  sync: {
    invoke: (channel, payload) => invokeChannel(channel, payload),
  },
});
