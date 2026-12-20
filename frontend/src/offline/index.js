import { databaseService, DATA_SOURCE } from './databaseService.js';
import { networkMonitor } from './networkMonitor.js';
import { syncQueue, SYNC_OPERATIONS, SYNC_STATUS } from './syncQueue.js';
import { syncManager } from './syncManager.js';
import { BaseRepository } from './repositories/BaseRepository.js';
import { OrderRepository, orderRepository } from './repositories/OrderRepository.js';
import { MenuRepository, menuRepository } from './repositories/MenuRepository.js';
import { TableRepository, tableRepository } from './repositories/TableRepository.js';
import { PaymentRepository, paymentRepository } from './repositories/PaymentRepository.js';
import { CustomerRepository, customerRepository } from './repositories/CustomerRepository.js';
import {
  isDesktopApp,
  getOfflineBootstrapState,
  saveDesktopAuthSession,
  getDesktopAuthSession,
  clearDesktopAuthCache,
  runOfflineBootstrap,
  runBackgroundDeltaRefresh,
} from './offlineBootstrap.js';
import {
  cacheManualBillingSnapshot,
  loadCachedManualBillingData,
  createOfflineManualOrder,
  loadOfflineLiveOrders,
  loadOfflineHistoricalOrders,
  updateOfflineOrderStatus,
  completeOfflineOrderPayment,
  loadOfflineTables,
  updateOfflineTableStatus,
  getOfflineReceipt,
  generateOfflineKitchenSlip,
  cacheOfflineServerOrders,
  loadOfflineDashboard,
  loadOfflineAnalytics,
  isOfflineOrderId,
} from './manualBillingOffline.js';

let initialized = false;

/**
 * Passively initializes offline architecture listeners (network detection + sync monitor).
 * Does not touch UI, React components, APIs, sockets, or read from SQLite.
 */
export function initOfflineFoundation() {
  if (!initialized) {
    networkMonitor.start();
    syncManager.start();
    initialized = true;
  }

  const foundation = {
    databaseService,
    networkMonitor,
    syncQueue,
    syncManager,
    repositories: {
      orders: orderRepository,
      menu: menuRepository,
      tables: tableRepository,
      payments: paymentRepository,
      customers: customerRepository,
    },
  };

  if (typeof window !== 'undefined') {
    window.__cravitiOffline = foundation;
  }

  return foundation;
}

export {
  databaseService,
  DATA_SOURCE,
  networkMonitor,
  syncQueue,
  SYNC_OPERATIONS,
  SYNC_STATUS,
  syncManager,
  BaseRepository,
  OrderRepository,
  orderRepository,
  MenuRepository,
  menuRepository,
  TableRepository,
  tableRepository,
  PaymentRepository,
  paymentRepository,
  CustomerRepository,
  customerRepository,
  cacheManualBillingSnapshot,
  loadCachedManualBillingData,
  createOfflineManualOrder,
  loadOfflineLiveOrders,
  loadOfflineHistoricalOrders,
  updateOfflineOrderStatus,
  completeOfflineOrderPayment,
  loadOfflineTables,
  updateOfflineTableStatus,
  getOfflineReceipt,
  generateOfflineKitchenSlip,
  cacheOfflineServerOrders,
  loadOfflineDashboard,
  loadOfflineAnalytics,
  isOfflineOrderId,
  isDesktopApp,
  getOfflineBootstrapState,
  saveDesktopAuthSession,
  getDesktopAuthSession,
  clearDesktopAuthCache,
  runOfflineBootstrap,
  runBackgroundDeltaRefresh,
};
