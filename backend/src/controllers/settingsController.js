import mongoose from 'mongoose';
import {
  getRestaurantSettingsService,
  updateRestaurantSettingsService,
  getBusinessHoursService,
  updateBusinessHoursService,
  getPaymentSettingsService,
  updatePaymentSettingsService,
} from '../services/settingsService.js';
import { generateReceiptSnapshot, calculateOrderPreviewService } from '../services/orderService.js';
import { Receipt } from '../models/Receipt.js';
import { Order } from '../models/Order.js';
import { Restaurant } from '../models/Restaurant.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { emitSyncEvent } from '../config/socket.js';
import { SOCKET_EVENTS } from '../constants/socketEvents.js';

export const getSettings = asyncHandler(async (req, res) => {
  const settings = await getRestaurantSettingsService(req.restaurantId);
  return sendSuccess(res, 'Settings fetched successfully', { settings }, HTTP_STATUS.OK, { settings });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const settings = await updateRestaurantSettingsService(req.restaurantId, req.body);
  emitSyncEvent({
    event: SOCKET_EVENTS.RESTAURANT_SETTINGS_UPDATED,
    restaurantId: req.restaurantId,
    data: { settings },
  });
  return sendSuccess(res, 'Restaurant settings updated successfully', { settings }, HTTP_STATUS.OK, { settings });
});

export const getBusinessHours = asyncHandler(async (req, res) => {
  const data = await getBusinessHoursService(req.restaurantId);
  return sendSuccess(res, 'Business hours fetched successfully', data, HTTP_STATUS.OK, { data });
});

export const updateBusinessHours = asyncHandler(async (req, res) => {
  const data = await updateBusinessHoursService(req.restaurantId, req.body);
  emitSyncEvent({
    event: SOCKET_EVENTS.RESTAURANT_SETTINGS_UPDATED,
    restaurantId: req.restaurantId,
    data: { businessHours: data },
  });
  return sendSuccess(res, 'Business hours and schedule updated successfully', data, HTTP_STATUS.OK, { data });
});

export const getPaymentSettings = asyncHandler(async (req, res) => {
  const payments = await getPaymentSettingsService(req.restaurantId);
  return sendSuccess(res, 'Payment settings fetched successfully', { payments }, HTTP_STATUS.OK, { payments });
});

export const updatePaymentSettings = asyncHandler(async (req, res) => {
  const payments = await updatePaymentSettingsService(req.restaurantId, req.body);
  emitSyncEvent({
    event: SOCKET_EVENTS.RESTAURANT_SETTINGS_UPDATED,
    restaurantId: req.restaurantId,
    data: { payments },
  });
  return sendSuccess(res, 'Payment settings updated successfully', { payments }, HTTP_STATUS.OK, { payments });
});

export const calculateRestaurantBill = asyncHandler(async (req, res) => {
  const { items = [], billDiscount = { type: 'none', value: 0 }, packagingCharge = 0 } = req.body || {};
  const totals = await calculateOrderPreviewService({
    restaurantId: req.restaurantId,
    items,
    billDiscount,
    packagingCharge,
    trustItemPrices: true,
  });
  return sendSuccess(res, 'Bill calculated successfully', totals, HTTP_STATUS.OK, totals);
});

export const getReceiptByOrder = asyncHandler(async (req, res) => {
  const { orderId } = req.params;
  const restId = req.restaurantId;

  let receipt = null;
  if (mongoose.Types.ObjectId.isValid(orderId)) {
    receipt = await Receipt.findOne({ orderId, restaurantId: restId, isDeleted: { $ne: true } }).lean();
    if (!receipt) {
      receipt = await Receipt.findOne({ _id: orderId, restaurantId: restId, isDeleted: { $ne: true } }).lean();
    }
  }
  if (!receipt) {
    receipt = await Receipt.findOne({ orderNumber: orderId, restaurantId: restId, isDeleted: { $ne: true } }).lean();
  }

  if (!receipt) {
    let order = null;
    if (mongoose.Types.ObjectId.isValid(orderId)) {
      order = await Order.findOne({ _id: orderId, restaurantId: restId, isDeleted: { $ne: true } });
    }
    if (!order) {
      order = await Order.findOne({ orderNumber: orderId, restaurantId: restId, isDeleted: { $ne: true } });
    }

    if (order) {
      receipt = await generateReceiptSnapshot(order._id);
      if (receipt && receipt.toObject) {
        receipt = receipt.toObject();
      }
    }
  }

  if (!receipt) {
    return res.status(HTTP_STATUS.NOT_FOUND).json({ success: false, message: 'Receipt not found' });
  }

  return sendSuccess(res, 'Receipt fetched successfully', { receipt }, HTTP_STATUS.OK, { receipt });
});

const DEFAULT_GEOFENCE = {
  enabled: true,
  latitude: null,
  longitude: null,
  radius: 100,
};

const normalizeGeofenceResponse = (geofence) => {
  const hasLat = typeof geofence?.latitude === 'number' && Number.isFinite(geofence.latitude);
  const hasLng = typeof geofence?.longitude === 'number' && Number.isFinite(geofence.longitude);
  const radius =
    typeof geofence?.radius === 'number' && Number.isFinite(geofence.radius)
      ? geofence.radius
      : DEFAULT_GEOFENCE.radius;

  return {
    enabled: typeof geofence?.enabled === 'boolean' ? geofence.enabled : DEFAULT_GEOFENCE.enabled,
    latitude: hasLat ? geofence.latitude : null,
    longitude: hasLng ? geofence.longitude : null,
    radius,
  };
};

export const getGeofence = asyncHandler(async (req, res) => {
  const restaurant = await Restaurant.findOne({
    _id: req.restaurantId,
    isDeleted: { $ne: true },
  })
    .select('geofence createdBy')
    .lean();

  if (!restaurant) {
    return res.status(HTTP_STATUS.NOT_FOUND).json({
      success: false,
      message: 'Restaurant not found.',
    });
  }

  const geofence = normalizeGeofenceResponse(restaurant.geofence);
  return sendSuccess(res, 'Geofence settings fetched successfully', { geofence }, HTTP_STATUS.OK, {
    geofence,
  });
});

export const updateGeofence = asyncHandler(async (req, res) => {
  const { enabled, latitude, longitude, radius } = req.body || {};

  // Verify restaurant exists and belongs to the authenticated tenant
  const restaurant = await Restaurant.findOne({
    _id: req.restaurantId,
    isDeleted: { $ne: true },
  }).select('_id createdBy geofence');

  if (!restaurant) {
    return res.status(HTTP_STATUS.NOT_FOUND).json({
      success: false,
      message: 'Restaurant not found.',
    });
  }

  // Ownership check: confirm user belongs to this restaurant (or is the creator)
  const isOwner = restaurant.createdBy && String(restaurant.createdBy) === String(req.user._id);
  const isTenantMember = req.user.restaurantId && String(req.user.restaurantId) === String(restaurant._id);
  if (!isOwner && !isTenantMember) {
    return res.status(HTTP_STATUS.FORBIDDEN).json({
      success: false,
      message: 'You do not have permission to update this restaurant location.',
    });
  }

  const latNum = Number(latitude);
  const lngNum = Number(longitude);
  const radiusNum = Number(radius);

  if (
    latitude === undefined ||
    latitude === null ||
    latitude === '' ||
    !Number.isFinite(latNum) ||
    latNum < -90 ||
    latNum > 90
  ) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Invalid latitude. Must be a number between -90 and 90.',
    });
  }

  if (
    longitude === undefined ||
    longitude === null ||
    longitude === '' ||
    !Number.isFinite(lngNum) ||
    lngNum < -180 ||
    lngNum > 180
  ) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Invalid longitude. Must be a number between -180 and 180.',
    });
  }

  if (radius === undefined || radius === null || radius === '' || !Number.isFinite(radiusNum)) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Invalid radius. Must be a number between 30 and 300 meters.',
    });
  }

  if (radiusNum < 30) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Minimum allowed radius is 30 meters.',
    });
  }

  if (radiusNum > 300) {
    return res.status(HTTP_STATUS.BAD_REQUEST).json({
      success: false,
      message: 'Maximum allowed radius is 300 meters.',
    });
  }

  const enabledBool = typeof enabled === 'boolean' ? enabled : DEFAULT_GEOFENCE.enabled;
  const nextGeofence = {
    enabled: enabledBool,
    latitude: Number(latNum.toFixed(6)),
    longitude: Number(lngNum.toFixed(6)),
    radius: Math.round(radiusNum),
  };

  await Restaurant.updateOne(
    { _id: restaurant._id },
    { $set: { geofence: nextGeofence } },
    { runValidators: true }
  );

  return sendSuccess(
    res,
    'Restaurant location updated successfully.',
    { geofence: nextGeofence },
    HTTP_STATUS.OK,
    { geofence: nextGeofence }
  );
});
