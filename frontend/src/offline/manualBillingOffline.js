import { databaseService } from './databaseService.js';
import { syncQueue, SYNC_OPERATIONS, SYNC_STATUS } from './syncQueue.js';

// Memory fallback for non-Electron environments / unit checks
const memoryFallback = {
  categories: [],
  items: [],
  tables: [],
  settings: null,
  restaurantProfile: null,
  orders: [],
  orderItems: [],
  payments: [],
  bills: [],
};

function resolveRestaurantId(explicitId, categories = [], items = [], tables = []) {
  if (explicitId) return String(explicitId);
  const sample = items[0] || categories[0] || tables[0];
  return String(sample?.restaurantId || 'default');
}

export function isOfflineOrderId(orderId) {
  if (!orderId) return false;
  const val = String(orderId);
  return val.startsWith('LOCAL-ORDER-') || /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(val);
}

/**
 * Persist online menu/category/table/settings responses into SQLite cache.
 * Non-fatal by design: cache errors never disrupt online operations.
 */
export async function cacheManualBillingSnapshot({
  restaurantId = null,
  categories = [],
  menuItems = [],
  tables = [],
  settings = null,
  restaurantProfile = null,
  replaceItems = false,
} = {}) {
  const rId = resolveRestaurantId(restaurantId, categories, menuItems, tables);

  if (databaseService.isSqliteAvailable()) {
    return databaseService.cacheMenu({
      restaurantId: rId,
      categories,
      items: menuItems,
      tables,
      settings,
      restaurantProfile,
      replaceItems,
    });
  }

  if (categories.length > 0) memoryFallback.categories = [...categories];
  if (menuItems.length > 0 || replaceItems) memoryFallback.items = [...menuItems];
  if (tables.length > 0) memoryFallback.tables = [...tables];
  if (settings) memoryFallback.settings = { ...settings };
  if (restaurantProfile) memoryFallback.restaurantProfile = { ...restaurantProfile };
  return {
    cachedCategories: categories.length,
    cachedItems: menuItems.length,
    cachedTables: tables.length,
  };
}

/**
 * Load cached categories, menu items, tables, and tax settings from SQLite for offline billing.
 */
export async function loadCachedManualBillingData(restaurantId = null) {
  if (databaseService.isSqliteAvailable()) {
    let cached = await databaseService.getCachedMenu({ restaurantId });
    if (!cached?.items?.length && restaurantId) {
      cached = await databaseService.getCachedMenu({ restaurantId: null });
    }
    return {
      categories: cached?.categories || [],
      menuItems: cached?.items || [],
      tables: cached?.tables || [],
      settings: cached?.settings || null,
    };
  }

  return {
    categories: [...memoryFallback.categories],
    menuItems: [...memoryFallback.items],
    tables: [...memoryFallback.tables],
    settings: memoryFallback.settings ? { ...memoryFallback.settings } : null,
  };
}

/**
 * Create a local offline manual order inside SQLite (orders + order_items + CREATE_ORDER & UPDATE_TABLE_STATUS sync queue).
 * Never issues HTTP/Socket calls.
 */
export async function createOfflineManualOrder({
  restaurantId = null,
  payload = {},
  calculations = {},
  selectedTable = null,
} = {}) {
  const queueItem = syncQueue.createItem(SYNC_OPERATIONS.CREATE_ORDER, {});
  const localUuid = queueItem.uuid;
  const localOrderNumber = `LOCAL-ORDER-${localUuid}`;
  const createdAt = new Date().toISOString();
  const rId = String(restaurantId || selectedTable?.restaurantId || 'default');
  const totalAmount = Number(calculations.grandTotal || 0);

  const items = Array.isArray(payload.items) ? payload.items : [];
  const completeOrder = {
    id: localUuid,
    _id: localOrderNumber,
    localUuid,
    orderNumber: localOrderNumber,
    restaurantId: rId,
    tableId: payload.tableId || selectedTable?._id || null,
    tableNumber: selectedTable?.tableNumber ?? null,
    customerName: payload.customerName || '',
    customerPhone: payload.customerPhone || '',
    orderSource: 'MANUAL',
    orderType: 'DINE_IN',
    status: 'accepted',
    paymentStatus: 'pending',
    paymentMethod: 'none',
    subtotal: Number(calculations.subtotal || 0),
    discountType: 'none',
    discountValue: 0,
    discountAmount: Number(calculations.itemDiscounts || 0),
    taxAmount: Number(calculations.gstAmount || 0),
    serviceChargeAmount: Number(calculations.serviceChargeAmount || 0),
    grandTotal: totalAmount,
    totalAmount,
    kitchenSlipGenerated: Boolean(payload.generateKitchenSlip),
    notes: payload.notes || '',
    items,
    statusHistory: [
      {
        status: 'accepted',
        timestamp: createdAt,
        updatedBy: 'offline-pos',
        note: 'Created offline via Manual Billing',
      },
    ],
    createdAt,
    syncStatus: SYNC_STATUS.PENDING,
    isOffline: true,
  };

  const syncPayload = {
    uuid: localUuid,
    operationType: SYNC_OPERATIONS.CREATE_ORDER,
    payload: completeOrder,
    createdTime: createdAt,
    retryCount: 0,
    status: SYNC_STATUS.PENDING,
  };

  if (databaseService.isSqliteAvailable()) {
    const res = await databaseService.createOfflineOrder({
      order: completeOrder,
      items,
      syncItem: syncPayload,
    });
    return {
      success: true,
      offline: true,
      order: res?.order || completeOrder,
    };
  }

  memoryFallback.orders.push(completeOrder);
  memoryFallback.orderItems.push(...items.map((item) => ({ ...item, orderId: localUuid })));
  await syncQueue.enqueue(SYNC_OPERATIONS.CREATE_ORDER, completeOrder);

  if (completeOrder.tableId) {
    const tableIdx = memoryFallback.tables.findIndex((t) => t._id === completeOrder.tableId);
    if (tableIdx > -1) {
      memoryFallback.tables[tableIdx] = {
        ...memoryFallback.tables[tableIdx],
        status: 'occupied',
        currentOrderId: localOrderNumber,
      };
    }
    await syncQueue.enqueue(SYNC_OPERATIONS.UPDATE_TABLE_STATUS, {
      tableId: completeOrder.tableId,
      tableNumber: completeOrder.tableNumber,
      status: 'occupied',
      orderId: localUuid,
      orderNumber: localOrderNumber,
      updatedAt: createdAt,
    });
  }

  return {
    success: true,
    offline: true,
    order: completeOrder,
  };
}

export async function loadOfflineLiveOrders(restaurantId = null) {
  if (databaseService.isSqliteAvailable()) {
    return databaseService.getOfflineLiveOrders({ restaurantId });
  }
  return memoryFallback.orders.filter(
    (o) => !['completed', 'cancelled'].includes(String(o.status || '').toLowerCase())
  );
}

export async function loadOfflineHistoricalOrders(restaurantId = null, status = 'completed') {
  if (databaseService.isSqliteAvailable()) {
    return databaseService.getOfflineHistoricalOrders({ restaurantId, status });
  }
  const target = String(status || 'completed').toLowerCase();
  return memoryFallback.orders.filter(
    (o) => String(o.status || '').toLowerCase() === target
  );
}

export async function updateOfflineOrderStatus({ orderId, status, note = '' } = {}) {
  const nextStatus = String(status || '').trim().toLowerCase();
  if (databaseService.isSqliteAvailable()) {
    const updated = await databaseService.updateOfflineOrderStatus({
      orderId,
      status: nextStatus,
      note,
    });
    return { success: Boolean(updated), order: updated };
  }

  const now = new Date().toISOString();
  const idx = memoryFallback.orders.findIndex(
    (o) => o._id === orderId || o.id === orderId || o.orderNumber === orderId
  );
  if (idx === -1) throw new Error(`Offline order not found: ${orderId}`);

  const prev = memoryFallback.orders[idx];
  const updated = {
    ...prev,
    status: nextStatus,
    updatedAt: now,
    statusHistory: [
      ...(prev.statusHistory || []),
      { status: nextStatus, timestamp: now, updatedBy: 'offline-pos', note },
    ],
  };
  memoryFallback.orders[idx] = updated;

  await syncQueue.enqueue(SYNC_OPERATIONS.UPDATE_ORDER_STATUS, {
    orderId: updated.id,
    orderNumber: updated.orderNumber,
    tableId: updated.tableId,
    tableNumber: updated.tableNumber,
    previousStatus: prev.status,
    status: nextStatus,
    note,
    updatedAt: now,
  });

  if (['completed', 'cancelled'].includes(nextStatus) && updated.tableId) {
    const tIdx = memoryFallback.tables.findIndex((t) => t._id === updated.tableId);
    if (tIdx > -1) {
      memoryFallback.tables[tIdx] = {
        ...memoryFallback.tables[tIdx],
        status: 'available',
        currentOrderId: null,
      };
    }
    await syncQueue.enqueue(SYNC_OPERATIONS.UPDATE_TABLE_STATUS, {
      tableId: updated.tableId,
      tableNumber: updated.tableNumber,
      status: 'available',
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      updatedAt: now,
    });
  }

  return { success: true, order: updated };
}

function buildMemoryReceipt(order, restaurantOverride = null, paymentOverride = null) {
  const rest = { ...(memoryFallback.restaurantProfile || {}), ...(restaurantOverride || {}) };
  const payMethodUpper = String(paymentOverride?.method || order.paymentMethod || 'cash').toUpperCase();
  const receiptNumber = `BILL-${order.orderNumber || order.id}`;
  const grandTotal = Number(order.grandTotal ?? order.totalAmount ?? 0);
  const paidAt = paymentOverride?.paidAt || order.updatedAt || order.createdAt;
  return {
    receiptNumber,
    orderNumber: order.orderNumber,
    orderId: order.id || order._id,
    restaurantSnapshot: {
      restaurantName: rest.restaurantName || 'Craviti Restaurant',
      address: rest.address || '',
      phone: rest.phone || '',
      gstNumber: rest.gstNumber || rest.gstin || '',
      fssaiNumber: rest.fssaiNumber || '',
    },
    tableSnapshot: {
      tableNumber: order.tableNumber || 0,
      tableName: order.tableNumber ? `Table ${order.tableNumber}` : 'Walk-in',
    },
    guestSnapshot: {
      customerName: order.customerName || 'Guest',
      customerPhone: order.customerPhone || '',
    },
    itemsSnapshot: (order.items || []).map((i) => ({
      itemName: i.itemName || i.name || 'Item',
      quantity: Number(i.quantity || 1),
      originalPrice: Number(i.originalPrice ?? i.price ?? 0),
      sellingPrice: Number(i.sellingPrice ?? i.originalPrice ?? i.price ?? 0),
      specialInstructions: i.specialInstructions || i.notes || '',
    })),
    pricingSnapshot: {
      subtotal: Number(order.subtotal || 0),
      discount: Number(order.discountAmount || 0),
      gst: Number(order.taxAmount || 0),
      serviceCharge: Number(order.serviceChargeAmount || 0),
      grandTotal,
    },
    paymentSnapshot: {
      paymentMethod: payMethodUpper,
      paymentStatus: 'PAID',
    },
    subtotal: Number(order.subtotal || 0),
    discount: Number(order.discountAmount || 0),
    gst: Number(order.taxAmount || 0),
    serviceCharge: Number(order.serviceChargeAmount || 0),
    grandTotal,
    paymentMethod: payMethodUpper,
    paymentStatus: 'PAID',
    completionTime: paidAt,
    paidAt,
    createdAt: order.createdAt,
  };
}

export async function completeOfflineOrderPayment({
  orderId,
  paymentStatus = 'paid_cash',
  paymentMethod = 'cash',
  note = '',
  restaurantProfile = null,
  staffUser = null,
} = {}) {
  if (databaseService.isSqliteAvailable()) {
    const res = await databaseService.completeOfflineOrderPayment({
      orderId,
      paymentStatus,
      paymentMethod,
      note,
      restaurantProfile,
      staffUser,
    });
    return {
      success: Boolean(res?.order),
      order: res?.order || null,
      payment: res?.payment || null,
      bill: res?.bill || null,
      receipt: res?.receipt || null,
    };
  }

  const now = new Date().toISOString();
  const idx = memoryFallback.orders.findIndex(
    (o) => o._id === orderId || o.id === orderId || o.orderNumber === orderId
  );
  if (idx === -1) throw new Error(`Offline order not found: ${orderId}`);

  const methodUpper = String(paymentMethod || 'cash').toUpperCase();
  memoryFallback.orders[idx] = {
    ...memoryFallback.orders[idx],
    paymentStatus,
    paymentMethod: String(paymentMethod || 'cash').toLowerCase(),
    updatedAt: now,
  };

  const order = memoryFallback.orders[idx];
  const amount = Number(order.grandTotal ?? order.totalAmount ?? 0);
  const paymentRecord = {
    id: `pay_${Date.now()}`,
    localOrderId: order.id,
    orderNumber: order.orderNumber,
    amount,
    method: methodUpper,
    status: 'PAID',
    timestamp: now,
    staff: staffUser ? { name: staffUser.name, email: staffUser.email, role: staffUser.role } : null,
  };
  memoryFallback.payments.push(paymentRecord);

  const receipt = buildMemoryReceipt(order, restaurantProfile, {
    method: methodUpper,
    paidAt: now,
  });
  const billRecord = {
    id: `bill_${Date.now()}`,
    orderId: order.id,
    billNumber: receipt.receiptNumber,
    receipt,
    createdAt: now,
  };
  memoryFallback.bills.push(billRecord);

  await syncQueue.enqueue(SYNC_OPERATIONS.PAYMENT, paymentRecord);
  await syncQueue.enqueue(SYNC_OPERATIONS.CREATE_BILL, billRecord);

  const statusRes = await updateOfflineOrderStatus({ orderId, status: 'completed', note });
  return {
    success: true,
    order: statusRes.order,
    payment: paymentRecord,
    bill: billRecord,
    receipt,
  };
}

export async function getOfflineReceipt({ orderId, restaurantProfile = null } = {}) {
  if (databaseService.isSqliteAvailable()) {
    const receipt = await databaseService.getOfflineReceipt({ orderId, restaurantProfile });
    return { success: Boolean(receipt), receipt };
  }
  const existingBill = memoryFallback.bills.find(
    (b) => b.orderId === orderId || b.receipt?.orderNumber === orderId
  );
  if (existingBill?.receipt) {
    return { success: true, receipt: existingBill.receipt };
  }
  const ord = memoryFallback.orders.find(
    (o) => o._id === orderId || o.id === orderId || o.orderNumber === orderId
  );
  return {
    success: Boolean(ord),
    receipt: ord ? buildMemoryReceipt(ord, restaurantProfile) : null,
  };
}

export async function generateOfflineKitchenSlip({ orderId } = {}) {
  if (databaseService.isSqliteAvailable()) {
    const res = await databaseService.generateOfflineKitchenSlip({ orderId });
    return { success: Boolean(res?.order), ...res };
  }
  const idx = memoryFallback.orders.findIndex(
    (o) => o._id === orderId || o.id === orderId || o.orderNumber === orderId
  );
  if (idx === -1) throw new Error(`Offline order not found: ${orderId}`);
  const isReprint = Boolean(memoryFallback.orders[idx].kitchenSlipGenerated);
  const updated = {
    ...memoryFallback.orders[idx],
    kitchenSlipGenerated: true,
    generatedAt: memoryFallback.orders[idx].generatedAt || new Date().toISOString(),
  };
  memoryFallback.orders[idx] = updated;
  return { success: true, order: updated, slip: updated, isReprint };
}

export async function loadOfflineTables(filters = {}) {
  if (databaseService.isSqliteAvailable()) {
    return databaseService.getOfflineTables(filters);
  }
  const tables = [...memoryFallback.tables];
  const stats = tables.reduce(
    (acc, t) => {
      acc.total += 1;
      if (t.status === 'available') acc.available += 1;
      else if (t.status === 'occupied') acc.occupied += 1;
      else if (t.status === 'reserved') acc.reserved += 1;
      return acc;
    },
    { total: 0, available: 0, occupied: 0, reserved: 0, qrGenerated: 0 }
  );
  return { success: true, tables, total: tables.length, stats };
}

export async function updateOfflineTableStatus({ tableId, status } = {}) {
  if (databaseService.isSqliteAvailable()) {
    return databaseService.updateOfflineTableStatus({ tableId, status });
  }
  const idx = memoryFallback.tables.findIndex((t) => t._id === tableId);
  if (idx === -1) return null;
  memoryFallback.tables[idx] = { ...memoryFallback.tables[idx], status };
  await syncQueue.enqueue(SYNC_OPERATIONS.UPDATE_TABLE_STATUS, {
    tableId,
    tableNumber: memoryFallback.tables[idx].tableNumber,
    status,
    updatedAt: new Date().toISOString(),
  });
  return memoryFallback.tables[idx];
}

export async function cacheOfflineServerOrders(restaurantId = null, orders = []) {
  if (databaseService.isSqliteAvailable() && Array.isArray(orders) && orders.length > 0) {
    return databaseService.cacheServerOrders({ restaurantId, orders });
  }
  return { cachedOrders: 0 };
}

export async function loadOfflineDashboard(restaurantId = null) {
  if (databaseService.isSqliteAvailable()) {
    return databaseService.getOfflineDashboard({ restaurantId });
  }
  return { success: true, isOffline: true, data: null };
}

export async function loadOfflineAnalytics(params = {}) {
  if (databaseService.isSqliteAvailable()) {
    return databaseService.getOfflineAnalytics(params);
  }
  return { success: true, isOffline: true, data: null };
}

export function getMemoryOfflineSnapshot() {
  return memoryFallback;
}
