import mongoose from 'mongoose';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Receipt } from '../models/Receipt.js';
import { Table } from '../models/Table.js';
import { OfflineSyncOperation } from '../models/OfflineSyncOperation.js';
import { createManualOrderService } from './manualOrderService.js';
import {
  updateOrderStatusService,
  updatePaymentStatusService,
  generateReceiptSnapshot,
} from './orderService.js';
import { emitToTable, emitToRestaurant } from '../config/socket.js';

function createHttpError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function extractLocalOrderId(localOrderId, payload = {}) {
  return (
    localOrderId ||
    payload?.localUuid ||
    payload?.orderId ||
    payload?.localOrderId ||
    payload?.id ||
    payload?.orderNumber ||
    null
  );
}

async function resolveServerOrderId({ restaurantId, serverOrderId, localOrderId, payload }) {
  if (serverOrderId && mongoose.Types.ObjectId.isValid(serverOrderId)) {
    const existing = await Order.findOne({ _id: serverOrderId, restaurantId, isDeleted: false }).select('_id');
    if (existing) return existing._id;
  }

  const lookupKey = extractLocalOrderId(localOrderId, payload);
  if (lookupKey) {
    const mapping = await OfflineSyncOperation.findOne({
      restaurantId,
      operationType: { $in: ['CREATE_ORDER', 'Create Order'] },
      $or: [
        { localOrderId: String(lookupKey) },
        { 'result.localOrderNumber': String(lookupKey) },
      ],
      serverOrderId: { $ne: null },
    }).lean();
    if (mapping?.serverOrderId) {
      return mapping.serverOrderId;
    }
  }

  return null;
}

async function handleCreateOrderSync({ restaurantId, user, payload = {}, localOrderId }) {
  const key = String(localOrderId || payload.localUuid || payload.orderNumber || '');
  if (key) {
    const existingCreate = await OfflineSyncOperation.findOne({
      restaurantId,
      operationType: { $in: ['CREATE_ORDER', 'Create Order'] },
      $or: [{ localOrderId: key }, { 'result.localOrderNumber': key }],
      serverOrderId: { $ne: null },
    }).lean();

    if (existingCreate?.serverOrderId) {
      return {
        duplicate: true,
        serverOrderId: existingCreate.serverOrderId,
        result: existingCreate.result,
      };
    }
  }

  const manualPayload = {
    action: 'generate_live_order',
    billType: payload.tableId ? 'dine_in' : 'walk_in',
    tableId: payload.tableId || null,
    tableNumber: payload.tableNumber || undefined,
    customerName: payload.customerName || '',
    customerPhone: payload.customerPhone || '',
    sendToKitchen: true,
    generateKitchenSlip: Boolean(payload.kitchenSlipGenerated || payload.generateKitchenSlip),
    notes: payload.notes || '',
    items: Array.isArray(payload.items) ? payload.items : [],
  };

  const created = await createManualOrderService({
    restaurantId,
    user,
    payload: manualPayload,
  });

  const order = created?.order || created;
  return {
    duplicate: false,
    serverOrderId: order._id,
    result: {
      serverOrderId: order._id,
      orderNumber: order.orderNumber,
      localOrderNumber: payload.orderNumber || null,
      status: order.status,
    },
  };
}

async function handleUpdateOrderStatusSync({
  restaurantId,
  user,
  payload = {},
  localOrderId,
  serverOrderId,
}) {
  const resolvedId = await resolveServerOrderId({
    restaurantId,
    serverOrderId,
    localOrderId,
    payload,
  });
  if (!resolvedId) {
    throw createHttpError('Parent order not yet synced to server', 409);
  }

  const targetStatus = String(payload.status || '').trim().toLowerCase();
  const order = await Order.findOne({ _id: resolvedId, restaurantId, isDeleted: false });
  if (!order) {
    throw createHttpError('Target order not found on server', 404);
  }

  // Do not regress an already completed/cancelled order
  if (
    order.status === targetStatus ||
    (['completed', 'cancelled'].includes(order.status) && !['completed', 'cancelled'].includes(targetStatus))
  ) {
    return {
      duplicate: false,
      serverOrderId: order._id,
      result: { serverOrderId: order._id, orderNumber: order.orderNumber, status: order.status },
    };
  }

  const updated = await updateOrderStatusService(
    resolvedId,
    targetStatus,
    user?.name || 'offline-sync',
    payload.note || 'Synced from offline POS'
  );

  return {
    duplicate: false,
    serverOrderId: updated._id,
    result: {
      serverOrderId: updated._id,
      orderNumber: updated.orderNumber,
      status: updated.status,
    },
  };
}

async function handlePaymentSync({
  restaurantId,
  user,
  uuid,
  payload = {},
  localOrderId,
  serverOrderId,
}) {
  const resolvedId = await resolveServerOrderId({
    restaurantId,
    serverOrderId,
    localOrderId,
    payload,
  });
  if (!resolvedId) {
    throw createHttpError('Parent order not yet synced for payment', 409);
  }

  const order = await Order.findOne({ _id: resolvedId, restaurantId, isDeleted: false });
  if (!order) {
    throw createHttpError('Order not found for offline payment sync', 404);
  }

  const method = String(payload.method || payload.paymentMethod || 'cash').trim().toLowerCase();
  const normalizedMethod = ['cash', 'upi', 'card', 'online', 'split'].includes(method) ? method : 'cash';
  const paymentStatus = normalizedMethod === 'cash' ? 'paid_cash' : 'paid_online';
  const amount = Number(payload.amount ?? order.grandTotal ?? 0);
  const offlinePaymentRef = `OFFLINE-PAY-${uuid}`;

  if (order.paymentStatus !== paymentStatus || order.paymentMethod !== normalizedMethod) {
    await updatePaymentStatusService(
      resolvedId,
      paymentStatus,
      normalizedMethod,
      payload.staff?.name || user?.name || 'offline-sync'
    );
  }

  const receipt = await generateReceiptSnapshot(resolvedId);
  let paymentDoc = await Payment.findOne({
    restaurantId,
    $or: [{ paymentId: offlinePaymentRef }, { orderId: resolvedId, paymentSource: 'MANUAL' }],
  });

  if (!paymentDoc) {
    paymentDoc = await Payment.create({
      restaurantId,
      orderId: resolvedId,
      receiptId: receipt?._id || null,
      tableId: order.tableId || null,
      paymentSource: 'MANUAL',
      cashierId: user?._id || null,
      paymentId: offlinePaymentRef,
      amount,
      currency: 'INR',
      status: 'captured',
      method: normalizedMethod,
      capturedAt: payload.timestamp ? new Date(payload.timestamp) : new Date(),
      notes: {
        orderNumber: order.orderNumber,
        localOrderNumber: payload.orderNumber || null,
        syncedFromOfflineUuid: uuid,
      },
      auditHistory: [
        {
          action: 'OFFLINE_PAYMENT_SYNCED',
          status: 'captured',
          actor: payload.staff?.name || user?.name || 'offline-sync',
          timestamp: payload.timestamp ? new Date(payload.timestamp) : new Date(),
          details: { method: normalizedMethod, amount, uuid },
        },
      ],
    });
  } else if (receipt?._id && !paymentDoc.receiptId) {
    paymentDoc.receiptId = receipt._id;
    await paymentDoc.save();
  }

  return {
    duplicate: false,
    serverOrderId: resolvedId,
    result: {
      serverOrderId: resolvedId,
      orderNumber: order.orderNumber,
      paymentId: paymentDoc._id,
      receiptId: receipt?._id || null,
      paymentMethod: normalizedMethod,
      paymentStatus,
    },
  };
}

async function handleCreateBillSync({
  restaurantId,
  payload = {},
  localOrderId,
  serverOrderId,
}) {
  const resolvedId = await resolveServerOrderId({
    restaurantId,
    serverOrderId,
    localOrderId,
    payload,
  });
  if (!resolvedId) {
    throw createHttpError('Parent order not yet synced for bill generation', 409);
  }

  const receipt = await generateReceiptSnapshot(resolvedId);
  if (receipt?._id) {
    await Payment.updateMany(
      { restaurantId, orderId: resolvedId, receiptId: null },
      { $set: { receiptId: receipt._id } }
    );
  }

  return {
    duplicate: false,
    serverOrderId: resolvedId,
    result: {
      serverOrderId: resolvedId,
      receiptId: receipt?._id || null,
      receiptNumber: receipt?.receiptNumber || null,
    },
  };
}

async function handleUpdateTableStatusSync({
  restaurantId,
  payload = {},
  localOrderId,
  serverOrderId,
}) {
  if (!payload.tableId || !mongoose.Types.ObjectId.isValid(payload.tableId)) {
    return { duplicate: false, serverOrderId: serverOrderId || null, result: { skipped: true } };
  }

  const table = await Table.findOne({ _id: payload.tableId, restaurantId, isDeleted: { $ne: true } });
  if (!table) {
    return { duplicate: false, serverOrderId: serverOrderId || null, result: { skipped: true } };
  }

  const resolvedId = await resolveServerOrderId({
    restaurantId,
    serverOrderId,
    localOrderId,
    payload,
  });

  const targetStatus = String(payload.status || '').trim().toLowerCase();
  if (!['available', 'occupied', 'reserved', 'disabled'].includes(targetStatus)) {
    return { duplicate: false, serverOrderId: resolvedId, result: { skipped: true } };
  }

  if (targetStatus === 'occupied' && resolvedId) {
    const ord = await Order.findById(resolvedId).select('status').lean();
    // Skip stale 'occupied' update if this order is already completed/cancelled
    if (ord && ['completed', 'cancelled'].includes(ord.status)) {
      return {
        duplicate: false,
        serverOrderId: resolvedId,
        result: { tableId: table._id, status: table.status, skippedStaleOccupied: true },
      };
    }
    table.status = 'occupied';
    table.currentOrderId = resolvedId;
    table.occupiedAt = new Date();
  } else if (targetStatus === 'available') {
    if (
      !table.currentOrderId ||
      !resolvedId ||
      String(table.currentOrderId) === String(resolvedId)
    ) {
      table.status = 'available';
      table.currentOrderId = null;
      table.vacatedAt = new Date();
    }
  } else {
    table.status = targetStatus;
  }

  await table.save();

  try {
    emitToTable(table._id, 'table-updated', {
      tableId: table._id,
      status: table.status,
      currentOrderId: table.currentOrderId,
    });
    emitToRestaurant(restaurantId, 'table-updated', {
      tableId: table._id,
      status: table.status,
      currentOrderId: table.currentOrderId,
    });
  } catch {
    // non-fatal socket update
  }

  return {
    duplicate: false,
    serverOrderId: resolvedId,
    result: { tableId: table._id, status: table.status },
  };
}

export async function processOfflineSyncOperation({
  restaurantId,
  user,
  uuid,
  operationType,
  timestamp,
  localOrderId = null,
  serverOrderId = null,
  payload = {},
}) {
  if (!uuid || !operationType) {
    throw createHttpError('Sync operation requires uuid and operationType', 400);
  }

  // 1. Global UUID idempotency check
  const existing = await OfflineSyncOperation.findOne({ restaurantId, uuid: String(uuid) }).lean();
  if (existing) {
    return {
      uuid,
      operationType,
      duplicate: true,
      serverOrderId: existing.serverOrderId,
      data: existing.result,
    };
  }

  const normalizedOp = String(operationType).trim();
  const resolvedLocalId = extractLocalOrderId(localOrderId, payload);
  let outcome;

  if (normalizedOp === 'CREATE_ORDER' || normalizedOp === 'Create Order') {
    outcome = await handleCreateOrderSync({
      restaurantId,
      user,
      payload,
      localOrderId: resolvedLocalId,
    });
  } else if (normalizedOp === 'UPDATE_ORDER_STATUS') {
    outcome = await handleUpdateOrderStatusSync({
      restaurantId,
      user,
      payload,
      localOrderId: resolvedLocalId,
      serverOrderId,
    });
  } else if (normalizedOp === 'PAYMENT' || normalizedOp === 'Payment') {
    outcome = await handlePaymentSync({
      restaurantId,
      user,
      uuid: String(uuid),
      payload,
      localOrderId: resolvedLocalId,
      serverOrderId,
    });
  } else if (normalizedOp === 'CREATE_BILL') {
    outcome = await handleCreateBillSync({
      restaurantId,
      payload,
      localOrderId: resolvedLocalId,
      serverOrderId,
    });
  } else if (normalizedOp === 'UPDATE_TABLE_STATUS') {
    outcome = await handleUpdateTableStatusSync({
      restaurantId,
      payload,
      localOrderId: resolvedLocalId,
      serverOrderId,
    });
  } else {
    throw createHttpError(`Unsupported offline sync operationType: ${operationType}`, 400);
  }

  try {
    await OfflineSyncOperation.create({
      uuid: String(uuid),
      restaurantId,
      operationType: normalizedOp,
      localOrderId: resolvedLocalId ? String(resolvedLocalId) : null,
      serverOrderId: outcome.serverOrderId || null,
      clientTimestamp: timestamp ? new Date(timestamp) : new Date(),
      result: outcome.result || {},
    });
  } catch (err) {
    // Handle concurrent duplicate race gracefully via unique index
    if (err?.code === 11000) {
      const winner = await OfflineSyncOperation.findOne({ restaurantId, uuid: String(uuid) }).lean();
      return {
        uuid,
        operationType: normalizedOp,
        duplicate: true,
        serverOrderId: winner?.serverOrderId || outcome.serverOrderId || null,
        data: winner?.result || outcome.result || {},
      };
    }
    throw err;
  }

  return {
    uuid,
    operationType: normalizedOp,
    duplicate: Boolean(outcome.duplicate),
    serverOrderId: outcome.serverOrderId || null,
    data: outcome.result || {},
  };
}
