import mongoose from 'mongoose';
import { Restaurant } from '../models/Restaurant.js';
import { Table } from '../models/Table.js';
import { QRCodeModel } from '../models/QRCode.js';
import { Category } from '../models/Category.js';
import { MenuItem } from '../models/MenuItem.js';
import { Order } from '../models/Order.js';
import { GuestSession } from '../models/GuestSession.js';
import { RestaurantSettings } from '../models/RestaurantSettings.js';
import { Receipt } from '../models/Receipt.js';
import { getNextOrderNumber, getNextReceiptNumber } from '../models/Counter.js';
import { emitToRestaurant, emitToOrder, emitToTable, emitToAdmin } from '../config/socket.js';
import { SOCKET_EVENTS } from '../constants/socketEvents.js';
import { createRestaurantNotification } from './notificationService.js';
import { calculateSellingPrice } from '../utils/discountCalculator.js';
import { getImageUrl } from '../utils/imageUtils.js';
import { validateRestaurantGeofence } from '../utils/geofence.js';
import { resolveRestaurantTable } from '../utils/tableUtils.js';
import { calculateBillTotals, buildOrderTaxSnapshot } from '../utils/billCalculator.js';

const ACTIVE_ORDER_STATUSES = ['placed', 'accepted', 'served'];
const PAID_PAYMENT_STATUSES = ['paid', 'paid_online', 'paid_cash'];
const SESSION_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Strictly isolate customer QR order lookups to the caller's session token (sessionId)
 * or legacy guestId (only when no sessionId is provided). Never fall back to restaurant+table alone.
 */
export const buildCustomerSessionFilter = ({ sessionId = '', guestId = '' } = {}) => {
  const cleanSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
  const cleanGuestId = typeof guestId === 'string' ? guestId.trim() : '';

  if (cleanSessionId) {
    return { sessionId: cleanSessionId };
  }
  if (cleanGuestId) {
    return { guestId: cleanGuestId, sessionId: { $in: ['', null] } };
  }
  return null;
};

const getActiveSessionCutoff = () => new Date(Date.now() - SESSION_EXPIRY_MS);

const generateServerSessionId = () =>
  'ses_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 12);

/**
 * Helper to release table status to 'available' if no other active orders exist on that table
 * Automatically resets occupancy tracking fields
 */
const checkAndFreeTable = async (tableId, excludeOrderId) => {
  if (!tableId) return;
  try {
    const activeOrders = await Order.countDocuments({
      tableId,
      _id: { $ne: excludeOrderId },
      isDeleted: false,
      status: { $in: ['placed', 'accepted', 'served'] },
    });

    if (activeOrders === 0) {
      await Table.findByIdAndUpdate(tableId, {
        status: 'available',
        vacatedAt: new Date(),
        currentOrderId: null,
        currentGuestSessionId: null,
      });
      emitToTable(tableId, 'table-updated', { tableId, status: 'available' });
    }
  } catch (err) {
    console.warn('checkAndFreeTable error:', err.message);
  }
};

/**
 * Generate an immutable Receipt Snapshot document upon order completion
 * The snapshot must NEVER change even if menu, GST, or restaurant changes later.
 */
export const generateReceiptSnapshot = async (orderId) => {
  try {
    const order = await Order.findById(orderId);
    if (!order) return null;

    // Sync stale snapshot if Order payment/totals updated after initial snapshot creation
    const existing = await Receipt.findOne({ orderId: order._id });
    const resolvedMethod =
      order.paymentMethod && order.paymentMethod !== 'none'
        ? order.paymentMethod
        : order.paymentStatus === 'paid_online'
        ? 'online'
        : order.paymentStatus === 'paid_cash'
        ? 'cash'
        : 'none';
    const resolvedStatus = order.paymentStatus || 'pending';

    if (existing) {
      const needsSync =
        existing.paymentMethod !== resolvedMethod ||
        existing.paymentStatus !== resolvedStatus ||
        Number(existing.grandTotal || 0) !== Number(order.grandTotal || 0);

      if (needsSync) {
        existing.paymentMethod = resolvedMethod;
        existing.paymentStatus = resolvedStatus;
        existing.paidAt = order.paidAt || existing.paidAt || new Date();
        existing.subtotal = Number(order.subtotal || 0);
        existing.discount = Number(order.discount || 0);
        existing.gst = Number(order.gstAmount ?? order.tax ?? 0);
        existing.gstEnabled = order.gstEnabled !== false;
        existing.gstPercentage = Number(order.gstPercentage ?? 0);
        existing.serviceCharge = Number(order.serviceChargeAmount ?? order.serviceCharge ?? 0);
        existing.serviceChargeEnabled = Boolean(order.serviceChargeEnabled);
        existing.serviceChargeType = order.serviceChargeType || 'percentage';
        existing.serviceChargeValue = Number(order.serviceChargeValue ?? 0);
        existing.grandTotal = Number(order.grandTotal || 0);
        await existing.save();
      }
      return existing;
    }

    const [restaurant, settings, table] = await Promise.all([
      Restaurant.findById(order.restaurantId).lean(),
      RestaurantSettings.findOne({ restaurantId: order.restaurantId }).lean(),
      Table.findById(order.tableId).lean(),
    ]);

    const receiptPrefix = settings?.receiptPrefix || 'CRV';
    const receiptNumber = await getNextReceiptNumber(receiptPrefix);

    const isWalkIn =
      order.billType === 'walk_in' ||
      !order.tableId ||
      String(order.tableNumber || '').toLowerCase().includes('walk');

    const resolvedTableNumber = isWalkIn
      ? (typeof order.tableNumber === 'number' ? order.tableNumber : 0)
      : (table?.tableNumber || (typeof order.tableNumber === 'number' ? order.tableNumber : Number(order.tableNumber) || 1));

    const resolvedTableName =
      table?.tableName ||
      (isWalkIn ? 'Walk-in Customer' : (order.tableNumber ? `Table ${order.tableNumber}` : 'Table 1'));

    const resolvedFloor =
      table?.floor || (isWalkIn ? 'Counter' : 'Main Floor');

    const resolvedCustomerName =
      order.customerName?.trim() || (isWalkIn ? 'Walk-in Customer' : 'Guest');

    const receipt = await Receipt.create({
      receiptNumber,
      orderNumber: order.orderNumber,
      orderId: order._id,
      restaurantId: order.restaurantId,
      restaurantSnapshot: {
        restaurantName: restaurant?.restaurantName || 'Restaurant',
        logo: restaurant?.logo?.url || '',
        phone: restaurant?.phone || restaurant?.ownerPhone || '',
        email: restaurant?.email || '',
        address: restaurant?.address || {},
        gstNumber: restaurant?.taxInfo?.gstNumber || restaurant?.gstNumber || '',
        fssaiNumber: restaurant?.taxInfo?.fssaiNumber || restaurant?.fssaiNumber || '',
        website: restaurant?.website || '',
      },
      tableSnapshot: {
        tableNumber: resolvedTableNumber,
        tableName: resolvedTableName,
        floor: resolvedFloor,
      },
      guestSnapshot: {
        customerName: resolvedCustomerName,
        customerPhone: order.customerPhone || '',
        customerId: order.customerId || order.guestId || '',
        guestId: order.guestId || '',
        deviceId: order.deviceId || '',
      },
      itemsSnapshot: (order.items || []).map((i) => ({
        itemId: i.itemId || i.menuItemId || null,
        itemName: i.itemName || i.name || 'Item',
        originalPrice: Number(i.originalPrice || i.price || 0),
        sellingPrice: Number(i.sellingPrice || i.price || 0),
        quantity: Number(i.quantity || 1),
        foodType: i.foodType || 'veg',
        specialInstructions: i.specialInstructions || '',
      })),
      subtotal: Number(order.subtotal || 0),
      discount: Number(order.discount || 0),
      gst: Number(order.gstAmount ?? order.tax ?? 0),
      gstEnabled: order.gstEnabled !== false,
      gstPercentage: Number(order.gstPercentage ?? 0),
      serviceCharge: Number(order.serviceChargeAmount ?? order.serviceCharge ?? 0),
      serviceChargeEnabled: Boolean(order.serviceChargeEnabled),
      serviceChargeType: order.serviceChargeType || 'percentage',
      serviceChargeValue: Number(order.serviceChargeValue ?? 0),
      grandTotal: Number(order.grandTotal || 0),
      paymentMethod: resolvedMethod,
      paymentStatus: resolvedStatus,
      paidAt: order.paidAt || new Date(),
      completionTime: order.statusHistory?.find((s) => s.status === 'completed')?.timestamp || new Date(),
      receiptFooter: settings?.receiptFooter || 'Thank you for dining with us. Please visit again!',
    });

    try {
      emitToRestaurant(order.restaurantId, 'receipt-generated', receipt);
      emitToRestaurant(order.restaurantId, SOCKET_EVENTS.RECEIPT_GENERATED, receipt);
      emitToOrder(order._id, 'receipt-generated', receipt);
      emitToAdmin(SOCKET_EVENTS.RECEIPT_GENERATED, receipt);
    } catch (e) {
      console.warn('Socket emission non-fatal:', e.message);
    }

    return receipt;
  } catch (err) {
    console.error('generateReceiptSnapshot error:', err);
    return null;
  }
};

/**
 * Public Customer Menu + Active Session & Lock Status Detection
 */
export const getCustomerMenuService = async (restaurantSlug, tableIdentifier = '', guestId = '', deviceId = '', token = '', sessionId = '') => {
  if (!restaurantSlug) {
    const error = new Error('Restaurant slug or ID is required');
    error.statusCode = 400;
    throw error;
  }

  const isObjectId = mongoose.Types.ObjectId.isValid(restaurantSlug);
  const restaurantQuery = {
    $or: [
      { slug: restaurantSlug.toLowerCase() },
      ...(isObjectId ? [{ _id: new mongoose.Types.ObjectId(restaurantSlug) }] : []),
    ],
    isDeleted: { $ne: true },
  };

  const restaurant = await Restaurant.findOne(restaurantQuery)
    .select('restaurantName slug logo coverImage description address timing paymentEnabled verificationStatus isActive')
    .lean();

  if (!restaurant) {
    const error = new Error('Restaurant not found');
    error.statusCode = 404;
    throw error;
  }

  if (restaurant.isActive === false || restaurant.verificationStatus === 'rejected') {
    const error = new Error('Restaurant unavailable');
    error.statusCode = 403;
    throw error;
  }

  // Fetch settings dynamically (Do NOT hardcode)
  let settings = await RestaurantSettings.findOne({ restaurantId: restaurant._id }).lean();
  if (!settings) {
    settings = {
      restaurantStatus: 'open',
      acceptOrders: true,
      gstEnabled: true,
      gstPercentage: 5,
      serviceChargeEnabled: false,
      serviceChargeType: 'percentage',
      serviceChargeValue: 0,
      estimatedPreparationTime: 15,
      autoLockServedOrder: true,
      payments: { cashEnabled: true, onlineEnabled: true },
    };
  }

  let table = null;
  if (tableIdentifier) {
    table = await resolveRestaurantTable(restaurant._id, tableIdentifier);
    if (!table && token) {
      table = await resolveRestaurantTable(restaurant._id, token);
    }

    if (!table) {
      const error = new Error('Table not found');
      error.statusCode = 404;
      throw error;
    }

    if (table.isActive === false || table.status === 'disabled') {
      const error = new Error('Table is currently inactive or disabled for ordering');
      error.statusCode = 403;
      error.code = 'TABLE_DISABLED';
      throw error;
    }
  }

  // If table not found or not provided, fallback to first active table or default structure
  if (!table) {
    table = await Table.findOne({ restaurantId: restaurant._id, isActive: true, isDeleted: { $ne: true } })
      .sort({ tableNumber: 1 })
      .select('tableNumber tableName floor capacity status isActive qrUrl qrToken qrId occupiedAt currentOrderId')
      .lean();
  }

  if (!table) {
    table = {
      _id: new mongoose.Types.ObjectId(),
      tableNumber: 1,
      tableName: 'Dine-In',
      floor: 'Main Area',
      capacity: 4,
      status: 'available',
      isActive: true,
    };
  }

  // Track QR scan telemetry non-blockingly
  const qrRecord = await QRCodeModel.findOne({
    restaurantId: restaurant._id,
    tableId: table._id,
    isDeleted: false,
  });

  if (qrRecord) {
    QRCodeModel.findByIdAndUpdate(qrRecord._id, {
      $inc: { scansCount: 1 },
      lastScannedAt: new Date(),
    }).exec().catch(() => {});
  }

  // Live Categories & MenuItems with strict soft-delete and active checks
  const [categories, rawMenuItems] = await Promise.all([
    Category.find({
      restaurantId: restaurant._id,
      isActive: true,
      isDeleted: { $ne: true },
    })
      .sort({ displayOrder: 1, createdAt: 1 })
      .select('_id categoryName displayOrder isActive')
      .lean(),
    MenuItem.find({
      restaurantId: restaurant._id,
      isDeleted: { $ne: true },
    })
      .populate('categoryId', 'categoryName isActive isDeleted displayOrder')
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean(),
  ]);

  const activeCategoryIds = new Set(categories.map((c) => c._id.toString()));

  // Filter out orphaned items whose category was deleted or deactivated
  const menuItems = rawMenuItems
    .filter((item) => {
      if (item.isDeleted === true) return false;
      if (!item.categoryId) return false;

      const catObj = item.categoryId;
      const catIdStr = catObj?._id ? catObj._id.toString() : catObj.toString();

      // Must belong to an active, non-deleted category
      if (!activeCategoryIds.has(catIdStr)) return false;
      if (typeof catObj === 'object') {
        if (catObj.isActive === false || catObj.isDeleted === true) return false;
      }
      return true;
    })
    .map((item) => {
      const price = Number(item.price) || 0;
      const discountType = item.discountType || 'none';
      const discountValue = Number(item.discountValue) || 0;
      const calculatedSellingPrice = calculateSellingPrice(price, discountType, discountValue);

      return {
        ...item,
        price,
        discountType,
        discountValue,
        sellingPrice:
          item.sellingPrice !== undefined && Number(item.sellingPrice) > 0
            ? Number(item.sellingPrice)
            : calculatedSellingPrice,
        availability: item.availability || 'available',
      };
    });

  // Strict QR Customer Session Isolation:
  // Only resume an active unpaid, non-expired order belonging to THIS customer's sessionId.
  // Never look up active orders using only restaurant + table.
  const sessionFilter = buildCustomerSessionFilter({ sessionId, guestId });
  const activeTableOrder = sessionFilter
    ? await Order.findOne({
        restaurantId: restaurant._id,
        tableId: table._id,
        ...sessionFilter,
        status: { $in: ACTIVE_ORDER_STATUSES },
        paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
        createdAt: { $gte: getActiveSessionCutoff() },
        isDeleted: false,
      })
        .select('_id orderNumber sessionId guestId status grandTotal subtotal discount tax serviceCharge items paymentStatus paymentMethod createdAt')
        .sort({ createdAt: -1 })
        .lean()
    : null;

  let isOrderLocked = false;
  let lockReason = '';
  let waitingForPayment = false;

  if (activeTableOrder) {
    // If order has reached 'served' status, it becomes AUTOMATICALLY LOCKED
    if (activeTableOrder.status === 'served') {
      isOrderLocked = true;
      lockReason = 'Your previous order has already been served.';
      if (activeTableOrder.paymentStatus === 'pending') {
        waitingForPayment = true;
      }
    }
  }

  return {
    restaurant,
    table,
    categories,
    items: menuItems,
    menuItems,
    settings: {
      restaurantStatus: settings.restaurantStatus || 'open',
      acceptOrders: settings.acceptOrders !== false,
      estimatedPreparationTime: settings.estimatedPreparationTime || 15,
      gstEnabled: settings.gstEnabled !== false,
      gstPercentage: settings.gstPercentage !== undefined ? settings.gstPercentage : 5,
      serviceChargeEnabled: Boolean(settings.serviceChargeEnabled),
      serviceChargeType: settings.serviceChargeType || 'percentage',
      serviceChargeValue: settings.serviceChargeValue || 0,
      payments: settings.payments || { cashEnabled: true, onlineEnabled: true },
    },
    activeOrder: activeTableOrder
      ? {
          _id: activeTableOrder._id,
          orderNumber: activeTableOrder.orderNumber,
          sessionId: activeTableOrder.sessionId || '',
          guestId: activeTableOrder.guestId || '',
          status: activeTableOrder.status,
          grandTotal: activeTableOrder.grandTotal,
          subtotal: activeTableOrder.subtotal,
          tax: activeTableOrder.tax,
          serviceCharge: activeTableOrder.serviceCharge || 0,
          paymentStatus: activeTableOrder.paymentStatus,
          paymentMethod: activeTableOrder.paymentMethod,
          itemsCount: activeTableOrder.items?.length || 0,
          createdAt: activeTableOrder.createdAt,
        }
      : null,
    isOrderLocked,
    lockReason,
    waitingForPayment,
  };
};

/**
 * Check if THIS customer session has an active order on a table (strictly session-isolated)
 */
export const getActiveCustomerOrderService = async ({ restaurantSlug, tableIdentifier, guestId = '', deviceId = '', sessionId = '' }) => {
  const sessionFilter = buildCustomerSessionFilter({ sessionId, guestId });
  if (!sessionFilter) return null;

  const restaurant = await Restaurant.findOne({ slug: restaurantSlug.toLowerCase() })
    .select('_id slug restaurantName')
    .lean();
  if (!restaurant) return null;

  const table = await resolveRestaurantTable(restaurant._id, tableIdentifier);
  if (!table) return null;

  const query = {
    restaurantId: restaurant._id,
    tableId: table._id,
    ...sessionFilter,
    status: { $in: ACTIVE_ORDER_STATUSES },
    paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
    createdAt: { $gte: getActiveSessionCutoff() },
    isDeleted: false,
  };

  const order = await Order.findOne(query)
    .populate('restaurantId', 'restaurantName slug logo address')
    .populate('tableId', 'tableNumber floor')
    .sort({ createdAt: -1 })
    .lean();

  return order;
};

/**
 * Place Order or Append to Existing Active Order (One Bill Per Table Session)
 * Prices, GST, and Service Charges are completely recalculated using RestaurantSettings
 */
export const placeOrderService = async (payload) => {
  const {
    restaurantSlug,
    tableIdentifier,
    deviceId = '',
    sessionId = '',
    customerName = 'Guest',
    customerPhone = '',
    paymentMethod = 'cash',
    items = [],
  } = payload;

  let { guestId } = payload;

  if (!items || !items.length) {
    const error = new Error('Your cart is empty');
    error.statusCode = 400;
    throw error;
  }

  // 1. Resolve Restaurant
  const restaurant = await Restaurant.findOne({ slug: restaurantSlug.toLowerCase() })
    .select('_id restaurantName slug geofence')
    .lean();
  if (!restaurant) {
    const error = new Error('Restaurant not found');
    error.statusCode = 404;
    throw error;
  }

  // 1b. Enforce QR Geofencing on backend before ANY QR order is created (never trust frontend)
  const geofenceResult = validateRestaurantGeofence(
    restaurant,
    payload.latitude,
    payload.longitude
  );
  if (!geofenceResult.allowed) {
    const error = new Error(
      geofenceResult.code === 'GEOFENCE_NOT_CONFIGURED'
        ? 'Restaurant location has not been configured.'
        : 'You are outside the restaurant service area.'
    );
    error.statusCode = 403;
    error.code = geofenceResult.code || 'OUTSIDE_GEOFENCE';
    throw error;
  }

  // 2. Fetch RestaurantSettings for dynamic calculation
  let settings = await RestaurantSettings.findOne({ restaurantId: restaurant._id }).lean();
  if (!settings) {
    settings = {
      restaurantStatus: 'open',
      acceptOrders: true,
      gstEnabled: true,
      gstPercentage: 5,
      serviceChargeEnabled: false,
      serviceChargeType: 'percentage',
      serviceChargeValue: 0,
      estimatedPreparationTime: 15,
      autoCompleteOrder: true,
      autoLockServedOrder: true,
    };
  }

  // Operational status validation
  if (settings.restaurantStatus === 'closed') {
    const error = new Error('Restaurant is currently closed and not accepting orders.');
    error.statusCode = 403;
    error.code = 'RESTAURANT_CLOSED';
    throw error;
  }

  if (settings.restaurantStatus === 'pause_orders' || settings.acceptOrders === false) {
    const error = new Error('Restaurant has temporarily paused taking new orders. Active table orders are continuing.');
    error.statusCode = 403;
    error.code = 'ORDERS_PAUSED';
    throw error;
  }

  // 3. Resolve Table
  const rawTable = payload.tableId || payload.tableIdentifier || payload.tableNumber || payload.table;

  if (!rawTable || String(rawTable).trim() === '' || String(rawTable).trim() === 'undefined' || String(rawTable).trim() === 'null') {
    const error = new Error('Invalid table information. Please scan QR code again.');
    error.statusCode = 400;
    throw error;
  }

  const table = (await resolveRestaurantTable(restaurant._id, rawTable)) ||
    (payload.tableNumber ? await resolveRestaurantTable(restaurant._id, payload.tableNumber) : null) ||
    (payload.tableIdentifier ? await resolveRestaurantTable(restaurant._id, payload.tableIdentifier) : null);

  if (!table) {
    const error = new Error('Invalid table information. Please scan QR code again.');
    error.statusCode = 404;
    throw error;
  }

  if (!table.isActive || table.status === 'disabled') {
    const error = new Error('This table is currently disabled for ordering.');
    error.statusCode = 403;
    throw error;
  }

  // Strict QR Customer Session Isolation:
  // Only append to an active order that belongs to THIS customer session.
  // Never silently attach a new customer to another customer's order on the same table.
  const incomingSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
  const effectiveSessionId = incomingSessionId || generateServerSessionId();
  const sessionFilter = buildCustomerSessionFilter({ sessionId: incomingSessionId, guestId });

  let existingActiveTableOrder = null;
  const targetOrderId = payload.orderId || payload.activeOrderId;
  if (sessionFilter && targetOrderId && mongoose.Types.ObjectId.isValid(targetOrderId)) {
    existingActiveTableOrder = await Order.findOne({
      _id: targetOrderId,
      restaurantId: restaurant._id,
      tableId: table._id,
      ...sessionFilter,
      status: { $in: ACTIVE_ORDER_STATUSES },
      paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
      createdAt: { $gte: getActiveSessionCutoff() },
      isDeleted: false,
    });
  }
  if (!existingActiveTableOrder && incomingSessionId) {
    existingActiveTableOrder = await Order.findOne({
      restaurantId: restaurant._id,
      tableId: table._id,
      sessionId: incomingSessionId,
      status: { $in: ACTIVE_ORDER_STATUSES },
      paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
      createdAt: { $gte: getActiveSessionCutoff() },
      isDeleted: false,
    }).sort({ createdAt: -1 });
  }

  // If table order has been completed or paid, block appending to closed bill
  if (
    existingActiveTableOrder &&
    (existingActiveTableOrder.status === 'completed' ||
      ['paid', 'paid_cash', 'paid_online'].includes(existingActiveTableOrder.paymentStatus))
  ) {
    const error = new Error('Your previous order has already been completed. Please contact staff to start a new dining session.');
    error.statusCode = 400;
    error.code = 'ORDER_COMPLETED';
    throw error;
  }

  // 4. Guest Identity
  if (!guestId) {
    guestId = 'gst_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 7);
  }

  // 5. Server recalculates prices & captures immutable snapshot
  const itemIds = items.map(i => i.menuItemId || i.itemId);
  const dbItems = await MenuItem.find({
    _id: { $in: itemIds },
    restaurantId: restaurant._id,
    isDeleted: { $ne: true },
  }).lean();

  const dbItemMap = new Map(dbItems.map(item => [item._id.toString(), item]));
  const validatedNewItems = [];
  let maxPrepTime = settings.estimatedPreparationTime || 15;

  for (const requestedItem of items) {
    const idKey = (requestedItem.menuItemId || requestedItem.itemId || '').toString();
    const dbItem = dbItemMap.get(idKey);

    if (!dbItem) {
      const error = new Error(`Item "${requestedItem.name || 'Dish'}" is no longer on the menu`);
      error.statusCode = 400;
      throw error;
    }

    if (dbItem.availability === 'out_of_stock') {
      const error = new Error(`"${dbItem.itemName}" is currently out of stock`);
      error.statusCode = 400;
      throw error;
    }

    const qty = Math.max(1, parseInt(requestedItem.quantity, 10) || 1);
    const originalPrice = Number(dbItem.price) || 0;
    const sellingPrice = Number(dbItem.sellingPrice) || originalPrice;

    if (dbItem.preparationTime && dbItem.preparationTime > maxPrepTime) {
      maxPrepTime = dbItem.preparationTime;
    }

    validatedNewItems.push({
      itemId: dbItem._id,
      menuItemId: dbItem._id,
      itemName: dbItem.itemName,
      name: dbItem.itemName,
      originalPrice,
      price: originalPrice,
      sellingPrice,
      quantity: qty,
      specialInstructions: requestedItem.specialInstructions?.trim() || '',
      image: getImageUrl(dbItem.image),
      foodType: dbItem.foodType || 'veg',
    });
  }

  // =========================================================================
  // CASE A: ONE ACTIVE BILL PER TABLE — REUSE ACTIVE ORDER
  // =========================================================================
  if (existingActiveTableOrder) {
    existingActiveTableOrder.items.push(...validatedNewItems);

    let fullSubtotal = 0;
    let fullDiscount = 0;
    for (const item of existingActiveTableOrder.items) {
      const orig = Number(item.originalPrice) || Number(item.sellingPrice) || 0;
      const sell = Number(item.sellingPrice) || orig;
      const qty = item.quantity || 1;
      fullSubtotal += orig * qty;
      fullDiscount += (orig - sell) * qty;
    }

    fullSubtotal = Math.round(fullSubtotal * 100) / 100;
    fullDiscount = Math.round(fullDiscount * 100) / 100;
    recalculateOrderTotals(existingActiveTableOrder, settings);
    existingActiveTableOrder.updatedBy = 'customer';
    // If order was previously served, move back to accepted so kitchen/staff know more food was ordered
    if (existingActiveTableOrder.status === 'served') {
      existingActiveTableOrder.status = 'accepted';
    }
    existingActiveTableOrder.kitchenStatus = 'pending';
    existingActiveTableOrder.sendToKitchen = true;

    existingActiveTableOrder.statusHistory.push({
      status: existingActiveTableOrder.status,
      timestamp: new Date(),
      updatedBy: 'customer',
      note: `Added ${validatedNewItems.length} more item(s) to table bill: ${validatedNewItems.map((i) => i.itemName || i.name).join(', ')}`,
    });

    await existingActiveTableOrder.save();

    try {
      emitToRestaurant(restaurant._id, 'order-updated', existingActiveTableOrder);
      emitToRestaurant(restaurant._id, SOCKET_EVENTS.ORDER_UPDATED, existingActiveTableOrder);
      emitToRestaurant(restaurant._id, 'new-order', existingActiveTableOrder);
      emitToOrder(existingActiveTableOrder._id, 'order-updated', existingActiveTableOrder);
      emitToTable(table._id, 'order-updated', existingActiveTableOrder);
      emitToAdmin(SOCKET_EVENTS.ORDER_UPDATED, existingActiveTableOrder);

      createRestaurantNotification({
        restaurantId: restaurant._id,
        type: 'ORDER',
        title: `Order Updated #${existingActiveTableOrder.orderNumber}`,
        message: `Table ${table.tableNumber || 'N/A'} - Added ${validatedNewItems.length} item(s) (₹${existingActiveTableOrder.grandTotal})`,
        link: '/orders',
        metadata: { orderId: existingActiveTableOrder._id, orderNumber: existingActiveTableOrder.orderNumber, tableNumber: table.tableNumber },
      }).catch((e) => console.warn('[Order] In-app notification creation note:', e.message));
    } catch (socketErr) {
      console.warn('Socket notification error:', socketErr.message);
    }

    return { order: existingActiveTableOrder, appended: true, guestId, sessionId: existingActiveTableOrder.sessionId || effectiveSessionId };
  }

  // =========================================================================
  // CASE B: CREATE NEW ORDER (Table becomes occupied automatically)
  // =========================================================================
  const totals = calculateBillTotals({
    items: validatedNewItems,
    billDiscount: { type: 'none', value: 0 },
    settings,
    packagingCharge: 0,
  });
  const taxSnapshot = buildOrderTaxSnapshot(totals);

  const orderNumber = await getNextOrderNumber(2027);

  const isOnline = paymentMethod === 'online';
  const initialPaymentStatus = isOnline ? 'paid_online' : 'pending';

  const order = await Order.create({
    restaurantId: restaurant._id,
    tableId: table._id,
    tableNumber: table.tableNumber,
    guestId,
    deviceId: deviceId || '',
    sessionId: effectiveSessionId,
    orderNumber,
    items: validatedNewItems,
    ...taxSnapshot,
    status: 'placed',
    statusHistory: [
      {
        status: 'placed',
        timestamp: new Date(),
        updatedBy: 'customer',
        note: `Order placed via QR scan on Table ${table.tableNumber}`,
      },
    ],
    kitchenStatus: 'pending',
    cashierStatus: isOnline ? 'paid' : 'unpaid',
    paymentStatus: initialPaymentStatus,
    paymentMethod: isOnline ? 'online' : 'cash',
    customerName: customerName?.trim() || 'Guest',
    customerPhone: customerPhone?.trim() || '',
    estimatedPrepTime: maxPrepTime,
    createdBy: 'customer',
    updatedBy: 'customer',
    isDeleted: false,
  });

  // GuestSession update
  try {
    await GuestSession.findOneAndUpdate(
      { guestId },
      {
        $set: {
          deviceId: deviceId || 'unknown_device',
          sessionId: effectiveSessionId,
          customerName: customerName?.trim() || 'Guest',
          customerPhone: customerPhone?.trim() || '',
          activeOrder: order._id,
          lastActiveAt: new Date(),
        },
        $addToSet: { orders: order._id },
      },
      { upsert: true, new: true }
    );
  } catch (err) {
    console.warn('GuestSession update non-fatal:', err.message);
  }

  // Automatic Table Occupancy: Available -> Occupied
  table.status = 'occupied';
  if (!table.occupiedAt) {
    table.occupiedAt = new Date();
  }
  table.vacatedAt = null;
  table.currentOrderId = order._id;
  table.currentGuestSessionId = effectiveSessionId;
  await table.save();
  emitToTable(table._id, 'table-updated', {
    tableId: table._id,
    status: 'occupied',
    currentOrderId: order._id,
  });

  try {
    emitToRestaurant(restaurant._id, 'new-order', order);
    emitToRestaurant(restaurant._id, SOCKET_EVENTS.ORDER_CREATED, order);
    emitToRestaurant(restaurant._id, 'order-updated', order);
    emitToOrder(order._id, 'order-updated', order);
    emitToTable(table._id, 'order-updated', order);
    emitToAdmin(SOCKET_EVENTS.ORDER_CREATED, order);

    createRestaurantNotification({
      restaurantId: restaurant._id,
      type: 'ORDER',
      title: `New Order #${order.orderNumber}`,
      message: `Table ${table.tableNumber || 'N/A'} - ${order.items?.length || 0} item(s) (₹${order.grandTotal})`,
      link: '/orders',
      metadata: { orderId: order._id, orderNumber: order.orderNumber, tableNumber: table.tableNumber },
    }).catch((e) => console.warn('[Order] In-app notification creation note:', e.message));
  } catch (socketErr) {
    console.warn('Socket notification error:', socketErr.message);
  }

  return { order, appended: false, guestId, sessionId: effectiveSessionId };
};

/**
 * Fetch Order by ObjectId or sequential orderNumber
 */
export const getOrderByIdService = async (orderId) => {
  if (!orderId) {
    const error = new Error('Order ID is required');
    error.statusCode = 400;
    throw error;
  }

  const query = mongoose.Types.ObjectId.isValid(orderId)
    ? { _id: orderId, isDeleted: false }
    : { orderNumber: orderId, isDeleted: false };

  const order = await Order.findOne(query)
    .populate('restaurantId', 'restaurantName logo slug address')
    .populate('tableId', 'tableNumber floor tableName')
    .lean();

  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  return order;
};

/**
 * Simplified Order Status Update
 * ONLY: placed -> accepted -> served -> completed (plus cancelled)
 * Automatic completion logic:
 * If newStatus === 'served' AND paymentStatus === 'paid_online' -> automatically completes!
 * Automatically creates immutable Receipt Snapshot upon completion!
 */
export const updateOrderStatusService = async (orderId, newStatus, updatedBy = 'restaurant', note = '') => {
  const allowed = ['placed', 'accepted', 'preparing', 'served', 'completed', 'cancelled'];
  if (!allowed.includes(newStatus)) {
    const error = new Error(`Invalid order status "${newStatus}". Must be placed, accepted, served, completed, or cancelled.`);
    error.statusCode = 400;
    throw error;
  }

  const query = mongoose.Types.ObjectId.isValid(orderId)
    ? { _id: orderId, isDeleted: false }
    : { orderNumber: orderId, isDeleted: false };

  const order = await Order.findOne(query);
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  order.status = newStatus;
  order.updatedBy = updatedBy;

  order.statusHistory.push({
    status: newStatus,
    timestamp: new Date(),
    updatedBy,
    note: note || `Status updated to ${newStatus}`,
  });

  // Load RestaurantSettings for automatic completion rule
  const settings = await RestaurantSettings.findOne({ restaurantId: order.restaurantId }).lean();
  const shouldAutoComplete = settings ? settings.autoCompleteOrder !== false : true;

  // Clear any active Smart Exit Alert when order completes or cancels
  if (['completed', 'cancelled'].includes(newStatus)) {
    order.exitAlertActive = false;
    order.outsideReadingsCount = 0;
  }

  // 1. If status is served AND payment is paid_online -> auto complete!
  if (newStatus === 'served' && order.paymentStatus === 'paid_online' && shouldAutoComplete) {
    order.status = 'completed';
    order.statusHistory.push({
      status: 'completed',
      timestamp: new Date(),
      updatedBy: 'system',
      note: 'Order automatically completed upon serving (Paid Online)',
    });
  }

  await order.save();

  // When order completes or is cancelled:
  // - Clear activeOrder from GuestSession
  // - Release table (automatic occupancy tracking)
  // - Generate immutable Receipt Snapshot if completed (after order.save so DB has latest fields)
  if (order.status === 'completed' || order.status === 'cancelled') {
    await GuestSession.updateMany({ activeOrder: order._id }, { $set: { activeOrder: null } });
    await checkAndFreeTable(order.tableId, order._id);

    if (order.status === 'completed') {
      await generateReceiptSnapshot(order._id);
    }
  }

  try {
    emitToOrder(order._id, 'status-updated', order);
    emitToOrder(order._id, 'order-updated', order);
    emitToRestaurant(order.restaurantId, 'status-updated', order);
    emitToRestaurant(order.restaurantId, 'order-updated', order);
    emitToRestaurant(order.restaurantId, SOCKET_EVENTS.ORDER_UPDATED, order);
    emitToTable(order.tableId, 'order-updated', order);
    emitToAdmin(SOCKET_EVENTS.ORDER_UPDATED, order);
  } catch (socketErr) {
    console.warn('Socket emission error:', socketErr.message);
  }

  return order;
};

/**
 * Payment Status Update
 * Values: pending, paid_online, paid_cash, refunded
 * Automatic completion logic:
 * If order is in 'served' status and payment becomes 'paid_cash' -> automatically completes & creates immutable Receipt!
 */
export const updatePaymentStatusService = async (orderId, paymentStatus, paymentMethod = 'cash', updatedBy = 'cashier') => {
  const allowed = ['pending', 'paid_online', 'paid_cash', 'refunded'];
  if (!allowed.includes(paymentStatus)) {
    const error = new Error(`Invalid payment status "${paymentStatus}"`);
    error.statusCode = 400;
    throw error;
  }

  const query = mongoose.Types.ObjectId.isValid(orderId)
    ? { _id: orderId, isDeleted: false }
    : { orderNumber: orderId, isDeleted: false };

  const order = await Order.findOne(query);
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  order.paymentStatus = paymentStatus;
  order.paymentMethod = paymentMethod;
  order.cashierStatus = ['paid_online', 'paid_cash'].includes(paymentStatus) ? 'paid' : 'unpaid';
  if (['paid_online', 'paid_cash'].includes(paymentStatus)) {
    order.paidAt = order.paidAt || new Date();
  }
  order.updatedBy = updatedBy;

  order.statusHistory.push({
    status: order.status,
    timestamp: new Date(),
    updatedBy,
    note: `Payment marked ${paymentStatus} via ${paymentMethod}`,
  });

  if (['paid', 'paid_cash', 'paid_online'].includes(paymentStatus)) {
    order.exitAlertActive = false;
    order.outsideReadingsCount = 0;
  }

  // 2. If status is served AND payment becomes paid -> auto complete, save order first, then generate receipt!
  const shouldCompleteOnPayment =
    order.status === 'served' && ['paid_cash', 'paid_online'].includes(paymentStatus);

  if (shouldCompleteOnPayment) {
    order.status = 'completed';
    order.statusHistory.push({
      status: 'completed',
      timestamp: new Date(),
      updatedBy: 'system',
      note: 'Order automatically completed upon payment collection',
    });
  }

  await order.save();

  if (shouldCompleteOnPayment) {
    await GuestSession.updateMany({ activeOrder: order._id }, { $set: { activeOrder: null } });
    await checkAndFreeTable(order.tableId, order._id);
    await generateReceiptSnapshot(order._id);
  }

  try {
    emitToOrder(order._id, 'payment-updated', order);
    emitToOrder(order._id, 'status-updated', order);
    emitToOrder(order._id, 'order-updated', order);
    emitToRestaurant(order.restaurantId, 'payment-updated', order);
    emitToRestaurant(order.restaurantId, 'status-updated', order);
    emitToRestaurant(order.restaurantId, 'order-updated', order);
    emitToRestaurant(order.restaurantId, SOCKET_EVENTS.ORDER_UPDATED, order);
    emitToTable(order.tableId, 'order-updated', order);
    emitToAdmin(SOCKET_EVENTS.ORDER_UPDATED, order);
  } catch (socketErr) {
    console.warn('Socket emission error:', socketErr.message);
  }

  return order;
};

/**
 * Fetch Live Active Orders for Restaurant
 */
export const getLiveOrdersService = async (restaurantId, query = {}) => {
  const { tableId, search = '', sort = 'newest', status } = query;

  const filter = {
    restaurantId,
    isDeleted: false,
    status: status ? status : { $in: ['placed', 'accepted', 'served'] },
  };

  if (tableId) {
    filter.tableId = tableId;
  }

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }

  if (search) {
    const s = (search ?? '').toString().trim();
    if (s) {
      filter.$or = [
        { orderNumber: { $regex: s, $options: 'i' } },
        { customerName: { $regex: s, $options: 'i' } },
      ];
      const num = parseInt(s, 10);
      if (!isNaN(num)) {
        filter.$or.push({ tableNumber: num });
      }
    }
  }

  let sortCriteria = { createdAt: -1 };
  if (sort === 'oldest') {
    sortCriteria = { createdAt: 1 };
  } else if (sort === 'highest_value') {
    sortCriteria = { grandTotal: -1 };
  }

  const orders = await Order.find(filter)
    .populate('tableId', 'tableNumber floor tableName')
    .sort(sortCriteria)
    .lean();

  const sanitizedOrders = (orders || []).map((o) => ({
    ...o,
    customerName: o.customerName ?? '',
    customerPhone: o.customerPhone ?? '',
    tableName: o.tableName ?? (o.tableNumber ? `Table ${o.tableNumber}` : ''),
    tableNumber: o.tableNumber ?? '',
    status: (o.status ?? '').toString(),
    paymentStatus: (o.paymentStatus ?? '').toString(),
    billNumber: (o.billNumber ?? o.orderNumber ?? '').toString(),
  }));

  return sanitizedOrders;
};

/**
 * Fetch Historical Orders (Completed / Cancelled)
 */
export const getHistoricalOrdersService = async (restaurantId, query = {}) => {
  const {
    page = 1,
    limit = 20,
    status = 'completed',
    paymentStatus,
    search = '',
    sort = 'newest',
  } = query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const filter = {
    restaurantId,
    isDeleted: false,
    status: status || 'completed',
  };

  if (paymentStatus) {
    filter.paymentStatus = paymentStatus;
  }

  if (search) {
    const s = (search ?? '').toString().trim();
    if (s) {
      filter.$or = [
        { orderNumber: { $regex: s, $options: 'i' } },
        { customerName: { $regex: s, $options: 'i' } },
      ];
      const num = parseInt(s, 10);
      if (!isNaN(num)) {
        filter.$or.push({ tableNumber: num });
      }
    }
  }

  let sortCriteria = { createdAt: -1 };
  if (sort === 'oldest') {
    sortCriteria = { createdAt: 1 };
  } else if (sort === 'highest_value') {
    sortCriteria = { grandTotal: -1 };
  }

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate('tableId', 'tableNumber floor tableName')
      .sort(sortCriteria)
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Order.countDocuments(filter),
  ]);

  const sanitizedOrders = (orders || []).map((o) => ({
    ...o,
    customerName: o.customerName ?? '',
    customerPhone: o.customerPhone ?? '',
    tableName: o.tableName ?? (o.tableNumber ? `Table ${o.tableNumber}` : ''),
    tableNumber: o.tableNumber ?? '',
    status: (o.status ?? '').toString(),
    paymentStatus: (o.paymentStatus ?? '').toString(),
    billNumber: (o.billNumber ?? o.orderNumber ?? '').toString(),
  }));

  return {
    orders: sanitizedOrders,
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  };
};

/**
 * Live Operational Metrics for Dashboard
 */
export const getOrderMetricsService = async (restaurantId) => {
  const [liveOrders, served, pendingCash, allPrepTimes] = await Promise.all([
    Order.countDocuments({
      restaurantId,
      isDeleted: false,
      status: { $in: ['placed', 'accepted', 'served'] },
    }),
    Order.countDocuments({
      restaurantId,
      isDeleted: false,
      status: 'served',
    }),
    Order.countDocuments({
      restaurantId,
      isDeleted: false,
      status: { $in: ['placed', 'accepted', 'served'] },
      paymentStatus: 'pending',
    }),
    Order.find({ restaurantId, isDeleted: false })
      .select('estimatedPrepTime')
      .limit(50)
      .lean(),
  ]);

  const avgPrepTime = allPrepTimes.length
    ? Math.round(allPrepTimes.reduce((acc, curr) => acc + (curr.estimatedPrepTime || 15), 0) / allPrepTimes.length)
    : 15;

  return {
    liveOrders,
    served,
    pendingCash,
    avgPreparationTime: avgPrepTime,
  };
};

/**
 * Soft Delete Order
 */
export const softDeleteOrderService = async (orderId, restaurantId, userId) => {
  const query = mongoose.Types.ObjectId.isValid(orderId)
    ? { _id: orderId, restaurantId }
    : { orderNumber: orderId, restaurantId };

  const order = await Order.findOne(query);
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  order.isDeleted = true;
  order.deletedAt = new Date();
  order.deletedBy = userId;
  await order.save();

  await GuestSession.updateMany({ activeOrder: order._id }, { $set: { activeOrder: null } });
  await checkAndFreeTable(order.tableId, order._id);

  emitToRestaurant(restaurantId, 'order-updated', { orderId: order._id, isDeleted: true });
  return { message: 'Order removed' };
};

/**
 * =========================================================================
 * TABLE SERVICE: WAITER CALLS & WATER REQUESTS
 * =========================================================================
 */

/**
 * Get restaurant-configured water options with fallback presets
 */
export const getWaterOptionsService = async (restaurantSlug) => {
  if (!restaurantSlug) {
    return {
      hasWaterItem: false,
      waterItem: null,
      options: [],
      message: 'Water is currently unavailable.',
    };
  }

  try {
    const restaurant = await Restaurant.findOne({
      $or: [
        { slug: restaurantSlug.toLowerCase() },
        { _id: mongoose.Types.ObjectId.isValid(restaurantSlug) ? restaurantSlug : null },
      ],
    }).select('_id').lean();

    if (!restaurant) {
      return {
        hasWaterItem: false,
        waterItem: null,
        options: [],
        message: 'Water is currently unavailable.',
      };
    }

    // Look for explicitly configured water item
    const waterItem = await MenuItem.findOne({
      restaurantId: restaurant._id,
      isWaterItem: true,
      isDeleted: { $ne: true },
      availability: 'available',
    }).select('_id itemName name sellingPrice price description foodType image').lean();

    if (waterItem) {
      const price = Number(waterItem.sellingPrice) || Number(waterItem.price) || 0;
      const formatted = {
        id: waterItem._id.toString(),
        menuItemId: waterItem._id.toString(),
        name: waterItem.itemName || waterItem.name,
        price,
        isComplimentary: price === 0,
        description: waterItem.description || '',
      };

      return {
        hasWaterItem: true,
        waterItem: formatted,
        options: [formatted],
        message: 'Water item available',
      };
    }
  } catch (err) {
    console.warn('[Water Options] Note:', err.message);
  }

  return {
    hasWaterItem: false,
    waterItem: null,
    options: [],
    message: 'Water is currently unavailable.',
  };
};

/**
 * Call Waiter Service Request
 */
export const requestWaiterService = async ({ orderId, restaurantSlug, tableIdentifier, customerName, sessionId = '', guestId = '' }) => {
  const sessionFilter = buildCustomerSessionFilter({ sessionId, guestId });
  let order = null;

  if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
    order = await Order.findOne({
      _id: orderId,
      ...(sessionFilter || {}),
      status: { $in: ACTIVE_ORDER_STATUSES },
      paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
      isDeleted: false,
    });
  }

  if (!order && restaurantSlug && tableIdentifier && sessionFilter) {
    const restaurant = await Restaurant.findOne({ slug: restaurantSlug.toLowerCase() }).select('_id');
    if (restaurant) {
      const table = await resolveRestaurantTable(restaurant._id, tableIdentifier);
      if (table) {
        order = await Order.findOne({
          restaurantId: restaurant._id,
          tableId: table._id,
          ...sessionFilter,
          status: { $in: ACTIVE_ORDER_STATUSES },
          paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
          createdAt: { $gte: getActiveSessionCutoff() },
          isDeleted: false,
        }).sort({ createdAt: -1 });
      }
    }
  }

  if (!order) {
    const error = new Error('No active dining order found for this table. Please place an order first.');
    error.statusCode = 404;
    throw error;
  }

  // 30-Second Spam Cooldown
  const now = Date.now();
  const recentWaiterReq = (order.serviceRequests || []).find(
    (r) => r.type === 'waiter' && r.status === 'pending' && now - new Date(r.requestedAt).getTime() < 30000
  );

  if (recentWaiterReq) {
    const elapsedSec = Math.floor((now - new Date(recentWaiterReq.requestedAt).getTime()) / 1000);
    const remainingSec = Math.max(1, 30 - elapsedSec);
    return {
      success: true,
      cooldown: true,
      remainingSeconds: remainingSec,
      message: `Waiter already notified. Please wait ${remainingSec}s before calling again.`,
      order,
    };
  }

  const serviceRequest = {
    requestId: 'srv_wtr_' + Date.now().toString(36),
    type: 'waiter',
    status: 'pending',
    productName: 'Waiter Assistance',
    quantity: 1,
    price: 0,
    addedToBill: false,
    requestedAt: new Date(),
    notes: customerName ? `Called by ${customerName}` : '',
  };

  if (!Array.isArray(order.serviceRequests)) {
    order.serviceRequests = [];
  }
  order.serviceRequests.push(serviceRequest);

  order.statusHistory.push({
    status: order.status,
    timestamp: new Date(),
    updatedBy: 'customer',
    note: `Customer called waiter to table ${order.tableNumber || ''}`.trim(),
  });

  await order.save();

  // Socket & Notifications
  try {
    emitToRestaurant(order.restaurantId, 'waiter.requested', { order, serviceRequest });
    emitToRestaurant(order.restaurantId, 'waiter:requested', { order, serviceRequest });
    emitToRestaurant(order.restaurantId, 'order-updated', order);
    emitToRestaurant(order.restaurantId, SOCKET_EVENTS.ORDER_UPDATED, order);
    emitToOrder(order._id, 'waiter.requested', { order, serviceRequest });
    emitToOrder(order._id, 'order-updated', order);
    if (order.tableId) {
      emitToTable(order.tableId, 'waiter.requested', { order, serviceRequest });
    }

    createRestaurantNotification({
      restaurantId: order.restaurantId,
      type: 'SERVICE',
      title: `🔔 Waiter Called - Table ${order.tableNumber || 'N/A'}`,
      message: `Table ${order.tableNumber || 'N/A'} requested waiter assistance`,
      link: '/orders',
      metadata: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        tableNumber: order.tableNumber,
        serviceType: 'waiter',
      },
    }).catch((e) => console.warn('[Waiter Notification] Note:', e.message));
  } catch (sErr) {
    console.warn('[Waiter Call Socket] Note:', sErr.message);
  }

  return {
    success: true,
    message: 'Waiter has been notified.',
    order,
    serviceRequest,
  };
};

/**
 * Request Water Service
 */
export const requestWaterService = async ({
  orderId,
  restaurantSlug,
  tableIdentifier,
  productName,
  quantity = 1,
  price,
  customerName = 'Guest',
  sessionId = '',
  guestId = '',
}) => {
  const sessionFilter = buildCustomerSessionFilter({ sessionId, guestId });
  const effectiveSessionId = (typeof sessionId === 'string' && sessionId.trim()) || generateServerSessionId();
  let order = null;

  if (orderId && mongoose.Types.ObjectId.isValid(orderId)) {
    order = await Order.findOne({
      _id: orderId,
      ...(sessionFilter || {}),
      status: { $in: ACTIVE_ORDER_STATUSES },
      paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
      isDeleted: false,
    });
  }

  let restaurant = null;
  let table = null;

  if (order) {
    restaurant = await Restaurant.findById(order.restaurantId).select('_id slug restaurantName');
  } else if (restaurantSlug && tableIdentifier) {
    restaurant = await Restaurant.findOne({
      $or: [
        { slug: restaurantSlug.toLowerCase() },
        { _id: mongoose.Types.ObjectId.isValid(restaurantSlug) ? restaurantSlug : null },
      ],
    }).select('_id slug restaurantName');

    if (restaurant) {
      table = await resolveRestaurantTable(restaurant._id, tableIdentifier);
      if (table && sessionFilter) {
        order = await Order.findOne({
          restaurantId: restaurant._id,
          tableId: table._id,
          ...sessionFilter,
          status: { $in: ACTIVE_ORDER_STATUSES },
          paymentStatus: { $nin: PAID_PAYMENT_STATUSES },
          createdAt: { $gte: getActiveSessionCutoff() },
          isDeleted: false,
        }).sort({ createdAt: -1 });
      }
    }
  }

  // If this session has no order yet, create an isolated order for this customer session
  if (!order) {
    if (restaurant && table) {
      const nextOrderNum = await getNextOrderNumber();
      order = await Order.create({
        restaurantId: restaurant._id,
        tableId: table._id,
        tableNumber: table.tableNumber,
        guestId: (typeof guestId === 'string' && guestId.trim()) || ('gst_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 7)),
        sessionId: effectiveSessionId,
        orderNumber: nextOrderNum,
        customerName: customerName || 'Guest',
        status: 'placed',
        paymentStatus: 'pending',
        paymentMethod: 'cash',
        items: [],
        subtotal: 0,
        discount: 0,
        tax: 0,
        serviceCharge: 0,
        grandTotal: 0,
        serviceRequests: [],
      });
    } else {
      const error = new Error('No active dining order found for this table. Please place an order first.');
      error.statusCode = 404;
      throw error;
    }
  }

  const restId = order ? order.restaurantId : restaurant?._id;
  // Automatically find restaurant's configured water item
  const waterItem = await MenuItem.findOne({
    restaurantId: restId,
    isWaterItem: true,
    isDeleted: { $ne: true },
    availability: 'available',
  });

  if (!waterItem) {
    const error = new Error('Water is currently unavailable. No water item configured.');
    error.statusCode = 400;
    throw error;
  }

  const validQty = Math.max(1, parseInt(quantity, 10) || 1);
  const waterPrice = Number(waterItem.sellingPrice) || Number(waterItem.price) || 0;
  const waterName = waterItem.itemName || productName || 'Water Bottle';

  const serviceRequest = {
    requestId: 'srv_wtr_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
    type: 'water',
    status: 'pending',
    menuItemId: waterItem._id,
    productName: waterName,
    quantity: validQty,
    price: waterPrice,
    addedToBill: false,
    requestedByGuest: true,
    requestedAt: new Date(),
    notes: `${validQty}x ${waterName}${waterPrice > 0 ? ` (₹${waterPrice * validQty})` : ' (Complimentary)'}`,
  };

  if (!Array.isArray(order.serviceRequests)) {
    order.serviceRequests = [];
  }
  order.serviceRequests.push(serviceRequest);

  order.statusHistory.push({
    status: order.status,
    timestamp: new Date(),
    updatedBy: 'customer',
    note: `Water requested: ${validQty}x ${waterName}${waterPrice > 0 ? ` (₹${waterPrice * validQty})` : ' (Complimentary)'}`,
  });

  await order.save();

  // Socket & Notifications
  try {
    const socketPayload = {
      restaurantId: order.restaurantId,
      tableNumber: order.tableNumber,
      orderId: order._id,
      quantity: validQty,
      serviceRequestId: serviceRequest.requestId,
      productName: waterName,
      price: waterPrice,
      status: 'pending',
      order,
      serviceRequest,
    };

    emitToRestaurant(order.restaurantId, 'water.requested', socketPayload);
    emitToRestaurant(order.restaurantId, 'water:requested', socketPayload);
    emitToRestaurant(order.restaurantId, 'order-updated', order);
    emitToRestaurant(order.restaurantId, SOCKET_EVENTS.ORDER_UPDATED, order);
    emitToOrder(order._id, 'water.requested', socketPayload);
    emitToOrder(order._id, 'order-updated', order);
    if (order.tableId) {
      emitToTable(order.tableId, 'water.requested', socketPayload);
    }

    createRestaurantNotification({
      restaurantId: order.restaurantId,
      type: 'SERVICE',
      title: `💧 Water Requested - Table ${order.tableNumber || 'N/A'}`,
      message: `Table ${order.tableNumber || 'N/A'} requested ${validQty}x ${waterName}`,
      link: '/orders',
      metadata: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        tableNumber: order.tableNumber,
        serviceType: 'water',
      },
    }).catch((e) => console.warn('[Water Notification] Note:', e.message));
  } catch (sErr) {
    console.warn('[Water Socket] Note:', sErr.message);
  }

  return {
    success: true,
    message: 'Water request sent to staff!',
    order,
    serviceRequest,
  };
};

/**
 * Handle Service Request (Staff Action from Live Orders Card)
 */
export const handleServiceRequestService = async ({ orderId, restaurantId, requestId, action, user }) => {
  const restId = typeof restaurantId === 'string' ? new mongoose.Types.ObjectId(restaurantId) : restaurantId;
  const order = await Order.findOne({ _id: orderId, restaurantId: restId, isDeleted: false });

  if (!order) {
    const error = new Error('Order not found or unauthorized');
    error.statusCode = 404;
    throw error;
  }

  if (!Array.isArray(order.serviceRequests) || order.serviceRequests.length === 0) {
    const error = new Error('No service requests found for this order');
    error.statusCode = 404;
    throw error;
  }

  // Find target service request
  let srv = order.serviceRequests.find((r) => r.requestId === requestId || r._id?.toString() === requestId);
  if (!srv) {
    // Fallback: match by action type
    if (action === 'handled') {
      srv = order.serviceRequests.slice().reverse().find((r) => r.type === 'waiter' && r.status === 'pending');
    } else if (action === 'served' || action === 'add_to_bill') {
      srv = order.serviceRequests.slice().reverse().find((r) => r.type === 'water' && r.status === 'pending');
    }
  }

  if (!srv) {
    const error = new Error('Service request not found or already processed');
    error.statusCode = 404;
    throw error;
  }

  const staffName = user?.name || user?.email || 'Staff';

  if (srv.type === 'waiter' || action === 'handled') {
    srv.status = 'handled';
    srv.handledAt = new Date();
    srv.handledBy = staffName;

    order.statusHistory.push({
      status: order.status,
      timestamp: new Date(),
      updatedBy: staffName,
      note: `Waiter call handled by ${staffName}`,
    });

    try {
      emitToRestaurant(restId, 'waiter.handled', { order, serviceRequest: srv });
      emitToRestaurant(restId, 'waiter:handled', { order, serviceRequest: srv });
      emitToRestaurant(restId, 'order-updated', order);
      emitToRestaurant(restId, SOCKET_EVENTS.ORDER_UPDATED, order);
      emitToOrder(order._id, 'waiter.handled', { order, serviceRequest: srv });
      emitToOrder(order._id, 'order-updated', order);
    } catch (e) {}
  } else if (srv.type === 'water' || action === 'served' || action === 'add_to_bill' || action === 'dismiss') {
    if (action === 'dismiss') {
      srv.status = 'cancelled';
      srv.handledAt = new Date();
      srv.handledBy = staffName;

      order.statusHistory.push({
        status: order.status,
        timestamp: new Date(),
        updatedBy: staffName,
        note: `Water request dismissed by ${staffName}`,
      });

      try {
        emitToRestaurant(restId, 'order-updated', order);
        emitToRestaurant(restId, SOCKET_EVENTS.ORDER_UPDATED, order);
        emitToOrder(order._id, 'order-updated', order);
      } catch (e) {}

      await order.save();

      return {
        success: true,
        message: 'Water request dismissed',
        order,
        serviceRequest: srv,
      };
    }

    if (action === 'served') {
      srv.status = 'served';
      srv.handledAt = new Date();
      srv.handledBy = staffName;
    }

    // When Add To Bill, insert that SAME configured Menu Item into the existing order
    if (action === 'add_to_bill') {
      let waterMenuItem = null;
      if (srv.menuItemId) {
        waterMenuItem = await MenuItem.findOne({
          _id: srv.menuItemId,
          restaurantId: order.restaurantId,
          isDeleted: { $ne: true },
        });
      }
      if (!waterMenuItem) {
        waterMenuItem = await MenuItem.findOne({
          restaurantId: order.restaurantId,
          isWaterItem: true,
          isDeleted: { $ne: true },
        });
      }

      if (!waterMenuItem) {
        const error = new Error('No Water Item Configured. Please configure a water item in Menu Items.');
        error.statusCode = 400;
        throw error;
      }

      const origPrice = Number(waterMenuItem.price) || 0;
      const sellPrice = Number(waterMenuItem.sellingPrice) || origPrice;
      const qty = Math.max(1, parseInt(srv.quantity, 10) || 1);

      // Insert that exact Menu Item into order.items
      order.items.push({
        itemId: waterMenuItem._id,
        menuItemId: waterMenuItem._id,
        itemName: waterMenuItem.itemName,
        name: waterMenuItem.itemName,
        originalPrice: origPrice,
        price: origPrice,
        sellingPrice: sellPrice,
        quantity: qty,
        foodType: waterMenuItem.foodType || 'veg',
        specialInstructions: 'Water Bottle',
        image: getImageUrl(waterMenuItem.image),
      });

      let fullSubtotal = 0;
      let fullDiscount = 0;
      for (const item of order.items) {
        const orig = Number(item.originalPrice) || Number(item.sellingPrice) || 0;
        const sell = Number(item.sellingPrice) || orig;
        const q = item.quantity || 1;
        fullSubtotal += orig * q;
        fullDiscount += (orig - sell) * q;
      }

      const settings = (await RestaurantSettings.findOne({ restaurantId: order.restaurantId }).lean()) || {};
      recalculateOrderTotals(order, settings);
      srv.addedToBill = true;
      srv.status = 'served';
      srv.handledAt = new Date();
      srv.handledBy = staffName;

      order.statusHistory.push({
        status: order.status,
        timestamp: new Date(),
        updatedBy: staffName,
        note: `Water added to bill by ${staffName}: ${qty}x ${waterMenuItem.itemName} (₹${sellPrice * qty})`,
      });
    } else {
      order.statusHistory.push({
        status: order.status,
        timestamp: new Date(),
        updatedBy: staffName,
        note: `Water served to table by ${staffName}`,
      });
    }

    try {
      emitToRestaurant(restId, 'water.served', { order, serviceRequest: srv });
      emitToRestaurant(restId, 'water:served', { order, serviceRequest: srv });
      emitToRestaurant(restId, 'order-updated', order);
      emitToRestaurant(restId, SOCKET_EVENTS.ORDER_UPDATED, order);
      emitToOrder(order._id, 'water.served', { order, serviceRequest: srv });
      emitToOrder(order._id, 'order-updated', order);
    } catch (e) {}
  }

  await order.save();

  return {
    success: true,
    message: action === 'add_to_bill' ? 'Water added to bill' : (srv.type === 'waiter' ? 'Waiter call marked handled' : 'Water served'),
    order,
    serviceRequest: srv,
  };
};

/**
 * Shared recalculation helper preserving item discounts + bill-level discount + GST + service charge
 */
export const recalculateOrderTotals = (order, settings = {}) => {
  const totals = calculateBillTotals({
    items: order.items || [],
    billDiscount: order.billDiscount || { type: 'none', value: 0 },
    settings,
    packagingCharge: order.packagingCharge || 0,
  });

  const snapshot = buildOrderTaxSnapshot(totals);
  Object.assign(order, snapshot);
  order.billDiscount = totals.billDiscount;
  return totals;
};

/**
 * Server-side bill preview calculation for Customer Cart & Restaurant Panel.
 * Uses DB menu item prices (when menuItemId provided) and latest saved RestaurantSettings.
 */
export const calculateOrderPreviewService = async ({
  restaurantId = null,
  restaurantSlug = '',
  items = [],
  billDiscount = { type: 'none', value: 0 },
  packagingCharge = 0,
  trustItemPrices = false,
} = {}) => {
  let restaurant = null;
  if (restaurantId && mongoose.Types.ObjectId.isValid(restaurantId)) {
    restaurant = await Restaurant.findOne({ _id: restaurantId, isDeleted: { $ne: true } })
      .select('_id')
      .lean();
  } else if (restaurantSlug && typeof restaurantSlug === 'string') {
    const cleanSlug = restaurantSlug.trim().toLowerCase();
    const isObjId = mongoose.Types.ObjectId.isValid(cleanSlug);
    restaurant = await Restaurant.findOne({
      $or: [
        { slug: cleanSlug },
        ...(isObjId ? [{ _id: new mongoose.Types.ObjectId(cleanSlug) }] : []),
      ],
      isDeleted: { $ne: true },
    })
      .select('_id')
      .lean();
  }

  if (!restaurant) {
    const error = new Error('Restaurant not found');
    error.statusCode = 404;
    throw error;
  }

  const settings = (await RestaurantSettings.findOne({ restaurantId: restaurant._id }).lean()) || {
    gstEnabled: true,
    gstPercentage: 5,
    serviceChargeEnabled: false,
    serviceChargeType: 'percentage',
    serviceChargeValue: 0,
  };

  let hydratedItems = [];
  if (Array.isArray(items) && items.length > 0) {
    const itemIds = items
      .map((i) => i?.menuItemId || i?.itemId)
      .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

    const dbItems =
      itemIds.length > 0
        ? await MenuItem.find({
            _id: { $in: itemIds },
            restaurantId: restaurant._id,
            isDeleted: { $ne: true },
          })
            .select('_id price sellingPrice')
            .lean()
        : [];
    const dbMap = new Map(dbItems.map((m) => [m._id.toString(), m]));

    hydratedItems = items.map((reqItem) => {
      const idKey = (reqItem?.menuItemId || reqItem?.itemId || '').toString();
      const dbItem = dbMap.get(idKey);
      const qty = Math.max(1, parseInt(reqItem?.quantity, 10) || 1);

      if (dbItem) {
        const orig = Number(dbItem.price) || 0;
        const sell =
          trustItemPrices && reqItem?.sellingPrice !== undefined
            ? Number(reqItem.sellingPrice)
            : Number(dbItem.sellingPrice) || orig;
        return { originalPrice: orig, sellingPrice: sell, quantity: qty };
      }

      if (trustItemPrices) {
        const orig = Number(reqItem?.originalPrice ?? reqItem?.price ?? reqItem?.sellingPrice ?? 0);
        const sell = Number(reqItem?.sellingPrice ?? reqItem?.price ?? orig);
        return { originalPrice: orig, sellingPrice: sell, quantity: qty };
      }

      return { originalPrice: 0, sellingPrice: 0, quantity: qty };
    });
  }

  return calculateBillTotals({
    items: hydratedItems,
    billDiscount,
    settings,
    packagingCharge,
  });
};

const emitOrderUpdatedAll = (order) => {
  try {
    emitToOrder(order._id, 'order-updated', order);
    emitToRestaurant(order.restaurantId, 'order-updated', order);
    emitToRestaurant(order.restaurantId, SOCKET_EVENTS.ORDER_UPDATED, order);
    emitToTable(order.tableId, 'order-updated', order);
    emitToAdmin(SOCKET_EVENTS.ORDER_UPDATED, order);
  } catch (socketErr) {
    console.warn('Socket emission error:', socketErr.message);
  }
};

/**
 * Apply flat or percentage discount before payment (Restaurant Panel only)
 */
export const applyOrderDiscountService = async (
  orderId,
  restaurantId,
  { type = 'none', value = 0 } = {},
  updatedBy = 'staff'
) => {
  const restId = new mongoose.Types.ObjectId(restaurantId);
  const order = await Order.findOne({ _id: orderId, restaurantId: restId, isDeleted: false });
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  const isPaid = ['paid_cash', 'paid_online', 'paid', 'PAID'].includes(order.paymentStatus);
  if (['completed', 'cancelled'].includes(order.status) || isPaid) {
    const error = new Error('Cannot apply discount after payment or completion');
    error.statusCode = 400;
    throw error;
  }

  if (!['none', 'flat', 'percentage'].includes(type)) {
    const error = new Error('Invalid discount type');
    error.statusCode = 400;
    throw error;
  }

  const numVal = Number(value ?? 0);
  if (!Number.isFinite(numVal) || numVal < 0) {
    const error = new Error('Discount value must be a valid non-negative number');
    error.statusCode = 400;
    throw error;
  }

  let fullSubtotal = 0;
  let itemDiscounts = 0;
  for (const item of order.items || []) {
    const orig = Number(item.originalPrice) || Number(item.sellingPrice) || Number(item.price) || 0;
    const sell = Number(item.sellingPrice) || Number(item.price) || orig;
    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
    fullSubtotal += orig * qty;
    itemDiscounts += Math.max(0, (orig - sell) * qty);
  }
  const maxFlat = Math.max(0, Math.round((fullSubtotal - itemDiscounts) * 100) / 100);

  if (type === 'percentage' && (numVal < 0 || numVal > 100)) {
    const error = new Error('Percentage discount must be between 0% and 100%');
    error.statusCode = 400;
    throw error;
  }
  if (type === 'flat' && numVal > maxFlat) {
    const error = new Error(`Discount cannot exceed subtotal (₹${maxFlat})`);
    error.statusCode = 400;
    throw error;
  }

  order.billDiscount = {
    type,
    value: type === 'none' ? 0 : numVal,
    amount: 0,
  };

  const settings = (await RestaurantSettings.findOne({ restaurantId: order.restaurantId }).lean()) || {};
  recalculateOrderTotals(order, settings);

  order.updatedBy = updatedBy;
  order.statusHistory.push({
    status: order.status,
    timestamp: new Date(),
    updatedBy,
    note:
      type === 'none'
        ? 'Bill discount cleared'
        : `Discount applied (${type === 'percentage' ? `${numVal}%` : `₹${numVal}`})`,
  });

  await order.save();
  emitOrderUpdatedAll(order);
  return order;
};

/**
 * Edit menu items of an ongoing order (ACCEPTED / SERVED with pending payment)
 */
export const editOngoingOrderService = async (
  orderId,
  restaurantId,
  { items = [] } = {},
  updatedBy = 'staff'
) => {
  const restId = new mongoose.Types.ObjectId(restaurantId);
  const order = await Order.findOne({ _id: orderId, restaurantId: restId, isDeleted: false });
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  const isPaid = ['paid_cash', 'paid_online', 'paid', 'PAID'].includes(order.paymentStatus);
  if (!['accepted', 'served'].includes(order.status) || isPaid) {
    const error = new Error('Only ongoing Accepted or unpaid Served orders can be edited');
    error.statusCode = 400;
    throw error;
  }

  if (!Array.isArray(items) || items.length === 0) {
    const error = new Error('Order must contain at least one menu item');
    error.statusCode = 400;
    throw error;
  }

  const requestedIds = items
    .map((i) => i.menuItemId || i.itemId || i._id)
    .filter((id) => id && mongoose.Types.ObjectId.isValid(id));

  const dbItems = await MenuItem.find({
    _id: { $in: requestedIds },
    restaurantId: restId,
    isDeleted: { $ne: true },
  }).lean();
  const dbItemMap = new Map(dbItems.map((m) => [m._id.toString(), m]));

  const existingItemMap = new Map();
  for (const prev of order.items || []) {
    const key = (prev.menuItemId || prev.itemId || '').toString();
    if (key) existingItemMap.set(key, prev);
  }

  const nextItems = items.map((reqItem) => {
    const idKey = (reqItem.menuItemId || reqItem.itemId || reqItem._id || '').toString();
    const dbItem = dbItemMap.get(idKey);
    const prevItem = existingItemMap.get(idKey);
    const qty = Math.max(1, parseInt(reqItem.quantity, 10) || 1);
    const specialInstructions = (reqItem.specialInstructions ?? reqItem.notes ?? '').toString().trim();

    if (dbItem) {
      const origPrice = Number(dbItem.price) || 0;
      const sellPrice = Number(dbItem.sellingPrice) || origPrice;
      return {
        itemId: dbItem._id,
        menuItemId: dbItem._id,
        itemName: dbItem.itemName,
        name: dbItem.itemName,
        originalPrice: origPrice,
        price: origPrice,
        sellingPrice: sellPrice,
        quantity: qty,
        specialInstructions,
        image: getImageUrl(dbItem.image),
        foodType: dbItem.foodType || 'veg',
      };
    }

    if (prevItem) {
      const origPrice = Number(prevItem.originalPrice) || Number(prevItem.price) || Number(prevItem.sellingPrice) || 0;
      const sellPrice = Number(prevItem.sellingPrice) || Number(prevItem.price) || origPrice;
      return {
        itemId: prevItem.itemId || prevItem.menuItemId,
        menuItemId: prevItem.menuItemId || prevItem.itemId,
        itemName: prevItem.itemName || prevItem.name || 'Dish',
        name: prevItem.itemName || prevItem.name || 'Dish',
        originalPrice: origPrice,
        price: origPrice,
        sellingPrice: sellPrice,
        quantity: qty,
        specialInstructions,
        image: getImageUrl(prevItem.image),
        foodType: prevItem.foodType || 'veg',
      };
    }

    const error = new Error(`Menu item "${reqItem.itemName || reqItem.name || idKey}" not found`);
    error.statusCode = 400;
    throw error;
  });

  order.items = nextItems;
  const settings = (await RestaurantSettings.findOne({ restaurantId: order.restaurantId }).lean()) || {};
  recalculateOrderTotals(order, settings);

  order.updatedBy = updatedBy;
  order.statusHistory.push({
    status: order.status,
    timestamp: new Date(),
    updatedBy,
    note: `Order items edited (${nextItems.length} item line${nextItems.length === 1 ? '' : 's'}, Total ₹${order.grandTotal})`,
  });

  await order.save();
  emitOrderUpdatedAll(order);
  return order;
};

/**
 * Generate / Reprint Kitchen Slip (KOT) for an existing order without changing order status
 */
export const generateKitchenSlipService = async (
  orderId,
  restaurantId,
  updatedBy = 'staff'
) => {
  const restId = new mongoose.Types.ObjectId(restaurantId);
  const order = await Order.findOne({ _id: orderId, restaurantId: restId, isDeleted: false });
  if (!order) {
    const error = new Error('Order not found');
    error.statusCode = 404;
    throw error;
  }

  const isReprint = Boolean(order.kitchenSlipGenerated);
  const generatedAt = new Date();

  order.kitchenSlipGenerated = true;
  order.generatedAt = generatedAt;
  order.updatedBy = updatedBy;
  order.statusHistory.push({
    status: order.status,
    timestamp: generatedAt,
    updatedBy,
    note: isReprint ? 'Kitchen slip reprinted' : 'Kitchen slip generated',
  });

  await order.save();
  emitOrderUpdatedAll(order);

  const slip = {
    orderId: order._id,
    orderNumber: order.orderNumber,
    tableNumber: order.tableNumber,
    createdAt: order.createdAt,
    generatedAt,
    isReprint,
    notes: order.notes || '',
    items: (order.items || []).map((i) => ({
      itemName: i.itemName || i.name || 'Dish',
      quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
      specialInstructions: i.specialInstructions || i.notes || '',
    })),
  };

  return { order, slip, isReprint };
};
