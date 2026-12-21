import mongoose from 'mongoose';
import { Restaurant } from '../models/Restaurant.js';
import { Order } from '../models/Order.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  validateRestaurantGeofence,
  isValidCoordinate,
  getAcceptableAccuracy,
} from '../utils/geofence.js';
import { emitToRestaurant } from '../config/socket.js';
import { HTTP_STATUS } from '../constants/index.js';

const PAID_STATUSES = new Set(['paid', 'paid_online', 'paid_cash']);
const FINISHED_STATUSES = new Set(['completed', 'cancelled']);
const CONSECUTIVE_OUTSIDE_THRESHOLD = 2;

/**
 * POST /api/menu/geofence/validate
 * Public endpoint for QR customer menu geofencing validation.
 */
export const validateMenuGeofence = asyncHandler(async (req, res) => {
  const { restaurantId, restaurantSlug, latitude, longitude, accuracy } = req.body || {};

  let restaurant = null;

  if (restaurantId) {
    if (!mongoose.Types.ObjectId.isValid(restaurantId)) {
      return res.status(HTTP_STATUS.NOT_FOUND).json({
        allowed: false,
        reason: 'Restaurant not found.',
      });
    }
    restaurant = await Restaurant.findOne({
      _id: restaurantId,
      isDeleted: { $ne: true },
    })
      .select('_id slug geofence')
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
      .select('_id slug geofence')
      .lean();
  }

  if (!restaurant) {
    return res.status(HTTP_STATUS.NOT_FOUND).json({
      allowed: false,
      reason: 'Restaurant not found.',
    });
  }

  const result = validateRestaurantGeofence(restaurant, latitude, longitude);

  if (result.allowed) {
    const payload = { allowed: true };
    if (typeof result.distance === 'number') payload.distance = result.distance;
    if (typeof result.radius === 'number') payload.radius = result.radius;
    if (typeof result.acceptableAccuracy === 'number') {
      payload.acceptableAccuracy = result.acceptableAccuracy;
    }
    return res.status(HTTP_STATUS.OK).json(payload);
  }

  const accNum =
    accuracy !== undefined && accuracy !== null && accuracy !== ''
      ? Number(accuracy)
      : null;

  const acceptableAccuracy =
    typeof result.acceptableAccuracy === 'number'
      ? result.acceptableAccuracy
      : getAcceptableAccuracy(result.radius);

  // Poor GPS accuracy (> acceptableAccuracy) is never proof that the customer is outside
  if (
    result.code === 'OUTSIDE_GEOFENCE' &&
    accNum !== null &&
    Number.isFinite(accNum) &&
    accNum > acceptableAccuracy
  ) {
    const roundedAcc = Math.round(accNum);
    return res.status(HTTP_STATUS.OK).json({
      allowed: false,
      lowAccuracy: true,
      accuracy: roundedAcc,
      acceptableAccuracy,
      distance: result.distance,
      radius: result.radius,
      reason: 'Unable to obtain an accurate GPS signal. Please move near a window or open area.',
    });
  }

  const payload = {
    allowed: false,
    reason: result.reason,
  };
  if (typeof result.distance === 'number') payload.distance = result.distance;
  if (typeof result.radius === 'number') payload.radius = result.radius;
  if (typeof result.acceptableAccuracy === 'number') {
    payload.acceptableAccuracy = acceptableAccuracy;
  }
  return res.status(HTTP_STATUS.OK).json(payload);
});

/**
 * POST /api/menu/geofence/location-update
 * Silent background GPS telemetry for active unpaid QR orders.
 * Never exposes alert/exit status to the customer response.
 */
export const recordCustomerLocationUpdate = asyncHandler(async (req, res) => {
  const { orderId, latitude, longitude } = req.body || {};

  if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: false });
  }

  if (!isValidCoordinate(latitude, longitude)) {
    return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: true });
  }

  const order = await Order.findOne({ _id: orderId, isDeleted: { $ne: true } });
  if (!order) {
    return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: false });
  }

  // Only monitor active unpaid QR orders
  const isQrOrder = String(order.orderSource || 'QR').toUpperCase() === 'QR';
  const isPaid = PAID_STATUSES.has(order.paymentStatus);
  const isFinished = FINISHED_STATUSES.has(order.status);

  if (!isQrOrder || isPaid || isFinished) {
    if (order.exitAlertActive || order.outsideReadingsCount > 0) {
      order.exitAlertActive = false;
      order.outsideReadingsCount = 0;
      await order.save();
    }
    return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: false });
  }

  const restaurant = await Restaurant.findOne({
    _id: order.restaurantId,
    isDeleted: { $ne: true },
  })
    .select('_id geofence')
    .lean();

  if (!restaurant || restaurant.geofence?.enabled === false) {
    return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: false });
  }

  const check = validateRestaurantGeofence(restaurant, latitude, longitude);
  if (check.code === 'GEOFENCE_NOT_CONFIGURED' || check.code === 'LOCATION_REQUIRED') {
    return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: false });
  }

  const now = new Date();
  const latNum = Number(Number(latitude).toFixed(6));
  const lngNum = Number(Number(longitude).toFixed(6));

  order.lastKnownLatitude = latNum;
  order.lastKnownLongitude = lngNum;
  order.lastSeenAt = now;
  order.lastDistance = typeof check.distance === 'number' ? check.distance : null;

  if (check.allowed) {
    order.outsideReadingsCount = 0;
    order.exitStatus = 'inside';
    await order.save();
    return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: true });
  }

  // Outside geofence — require TWO consecutive outside readings to prevent GPS drift false alarms
  order.outsideReadingsCount = (Number(order.outsideReadingsCount) || 0) + 1;
  order.exitStatus = 'outside';

  const shouldTriggerAlert =
    order.outsideReadingsCount >= CONSECUTIVE_OUTSIDE_THRESHOLD && !order.exitAlertTriggered;

  if (shouldTriggerAlert) {
    order.exitAlertTriggered = true;
    order.exitAlertActive = true;
    order.exitAlertTime = now;
  }

  await order.save();

  if (shouldTriggerAlert) {
    console.warn(
      '[SmartExitAlert] Triggered',
      JSON.stringify({
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        restaurantId: String(order.restaurantId),
        tableNumber: order.tableNumber,
        distance: order.lastDistance,
        exitTime: now.toISOString(),
        lastCoordinates: { latitude: latNum, longitude: lngNum },
        alertTriggerTime: now.toISOString(),
      })
    );

    const alertPayload = {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      customerName: order.customerName || 'Guest',
      distance: order.lastDistance,
      lastSeenAt: now.toISOString(),
      alertTime: now.toISOString(),
      latitude: latNum,
      longitude: lngNum,
    };

    try {
      // Strictly restaurant-scoped — never broadcast globally or to customer
      emitToRestaurant(order.restaurantId, 'customer_exit_alert', alertPayload);
      emitToRestaurant(order.restaurantId, 'order-updated', order);
    } catch (socketErr) {
      console.warn('[SmartExitAlert] Socket emit error:', socketErr.message);
    }
  } else if (order.exitAlertActive) {
    try {
      emitToRestaurant(order.restaurantId, 'order-updated', order);
    } catch {
      // non-fatal
    }
  }

  // Silent response — never tell the customer they triggered an exit alert
  return res.status(HTTP_STATUS.OK).json({ success: true, monitoring: true });
});
