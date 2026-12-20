/**
 * Database Service abstraction separating React/Repositories from storage engines.
 * Backend API remains the ONLY active source of truth; SQLite is preparation only.
 */
export const DATA_SOURCE = Object.freeze({
  API: 'api',
  SQLITE: 'sqlite',
});

function getDesktopDbBridge() {
  if (typeof window === 'undefined') return null;
  return window.cravitiDesktop?.db || null;
}

class DatabaseService {
  constructor() {
    // Kept locked to API while backend remains the sole source of truth.
    this._mode = DATA_SOURCE.API;
  }

  getDataSource() {
    return this._mode;
  }

  /**
   * Future hook for enabling local SQLite reads/writes when offline mode is activated.
   * Currently defaults to 'api' everywhere.
   */
  setDataSource(mode) {
    if (mode !== DATA_SOURCE.API && mode !== DATA_SOURCE.SQLITE) {
      throw new Error(`Unsupported data source mode: ${mode}`);
    }
    this._mode = mode;
  }

  isSqliteAvailable() {
    return Boolean(getDesktopDbBridge());
  }

  shouldUseLocalDb() {
    // Preparation phase: never read from SQLite yet; backend is sole source of truth.
    return this._mode === DATA_SOURCE.SQLITE && this.isSqliteAvailable();
  }

  async getSqliteStatus() {
    const bridge = getDesktopDbBridge();
    if (!bridge) {
      return { ready: false, available: false, tables: [] };
    }
    const status = await bridge.status();
    return { available: true, ...status };
  }

  /**
   * Unified execution router: defaults to onlineCall (Backend API).
   */
  async execute({ onlineCall, offlineCall } = {}) {
    if (this.shouldUseLocalDb() && typeof offlineCall === 'function') {
      return offlineCall();
    }
    if (typeof onlineCall === 'function') {
      return onlineCall();
    }
    throw new Error('DatabaseService.execute requires an onlineCall handler');
  }

  async localQuery(table, filters = {}, options = {}) {
    const bridge = getDesktopDbBridge();
    if (!bridge) return [];
    return bridge.query(table, filters, options);
  }

  async localGet(table, id, idColumn = 'id') {
    const bridge = getDesktopDbBridge();
    if (!bridge) return null;
    return bridge.get(table, id, idColumn);
  }

  async localInsert(table, record) {
    const bridge = getDesktopDbBridge();
    if (!bridge) return null;
    return bridge.insert(table, record);
  }

  async localUpdate(table, id, patch, idColumn = 'id') {
    const bridge = getDesktopDbBridge();
    if (!bridge) return null;
    return bridge.update(table, id, patch, idColumn);
  }

  async localDelete(table, id, idColumn = 'id') {
    const bridge = getDesktopDbBridge();
    if (!bridge) return { deleted: false, changes: 0 };
    return bridge.delete(table, id, idColumn);
  }

  async cacheMenu(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.cacheMenu) return null;
    return bridge.cacheMenu(data);
  }

  async getCachedMenu(filters = {}) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.getCachedMenu) return null;
    return bridge.getCachedMenu(filters);
  }

  async createOfflineOrder(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.createOfflineOrder) return null;
    return bridge.createOfflineOrder(data);
  }

  async getOfflineLiveOrders(filters = {}) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.getOfflineLiveOrders) return [];
    return bridge.getOfflineLiveOrders(filters);
  }

  async getOfflineHistoricalOrders(filters = {}) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.getOfflineHistoricalOrders) return [];
    return bridge.getOfflineHistoricalOrders(filters);
  }

  async updateOfflineOrderStatus(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.updateOfflineOrderStatus) return null;
    return bridge.updateOfflineOrderStatus(data);
  }

  async completeOfflineOrderPayment(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.completeOfflineOrderPayment) return null;
    return bridge.completeOfflineOrderPayment(data);
  }

  async getOfflineReceipt(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.getOfflineReceipt) return null;
    return bridge.getOfflineReceipt(data);
  }

  async generateOfflineKitchenSlip(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.generateOfflineKitchenSlip) return null;
    return bridge.generateOfflineKitchenSlip(data);
  }

  async getOfflineTables(filters = {}) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.getOfflineTables) return null;
    return bridge.getOfflineTables(filters);
  }

  async updateOfflineTableStatus(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.updateOfflineTableStatus) return null;
    return bridge.updateOfflineTableStatus(data);
  }

  async cacheServerOrders(data) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.cacheServerOrders) return null;
    return bridge.cacheServerOrders(data);
  }

  async getOfflineDashboard(filters = {}) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.getOfflineDashboard) return null;
    return bridge.getOfflineDashboard(filters);
  }

  async getOfflineAnalytics(filters = {}) {
    const bridge = getDesktopDbBridge();
    if (!bridge?.getOfflineAnalytics) return null;
    return bridge.getOfflineAnalytics(filters);
  }
}

export const databaseService = new DatabaseService();
export default databaseService;
