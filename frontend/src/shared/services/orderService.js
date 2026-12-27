import { api, publicApi } from './api';

/**
 * Public Customer Ordering APIs (No authentication headers, no cookies)
 */
export const fetchCustomerMenuApi = (restaurantSlug, tableId, guestId, deviceId, token = '', sessionId = '') => {
  const url = tableId
    ? `/order/menu/${restaurantSlug}/${tableId}`
    : `/order/menu/${restaurantSlug}`;

  const params = {};
  if (guestId) params.guestId = guestId;
  if (deviceId) params.deviceId = deviceId;
  if (token) params.token = token;
  if (sessionId) params.sessionId = sessionId;

  return publicApi.get(url, { params }).then((r) => r.data);
};

export const fetchCustomerCategoriesApi = (restaurantSlug) =>
  publicApi.get(`/customer/categories/${restaurantSlug}`).then((r) => r.data);

export const fetchCustomerMenuItemsApi = (restaurantSlug, params = {}) =>
  publicApi.get(`/customer/menu-items/${restaurantSlug}`, { params }).then((r) => r.data);

export const fetchActiveCustomerOrderApi = (restaurantSlug, tableId, guestId, deviceId, sessionId = '') =>
  publicApi
    .get(`/order/active-session/${restaurantSlug}/${tableId}`, {
      params: { guestId, deviceId, ...(sessionId ? { sessionId } : {}) },
    })
    .then((r) => r.data);

export const placeCustomerOrderApi = (orderData) =>
  publicApi.post('/order/place', orderData).then((r) => r.data);

export const calculateCustomerBillPreviewApi = (payload) =>
  publicApi.post('/order/calculate-preview', payload).then((r) => r.data);

export const validateGeofenceApi = (payload) =>
  publicApi.post('/menu/geofence/validate', payload).then((r) => r.data);

export const sendOrderLocationUpdateApi = (payload) =>
  publicApi.post('/menu/geofence/location-update', payload).then((r) => r.data);

export const fetchCustomerOrderTrackApi = (orderId) =>
  publicApi.get(`/order/track/${orderId}`).then((r) => r.data);

export const fetchOrderReceiptApi = (orderId) =>
  publicApi.get(`/order/receipt/${orderId}`).then((r) => r.data);

export const callWaiterApi = (payload) =>
  publicApi.post('/order/service/waiter', payload).then((r) => r.data);

export const requestWaterApi = (payload) =>
  publicApi.post('/order/service/water', payload).then((r) => r.data);

export const fetchWaterOptionsApi = (restaurantSlug) =>
  publicApi.get(`/order/service/water-options/${restaurantSlug}`).then((r) => r.data);

/**
 * Authenticated Restaurant Management APIs
 */

export const handleServiceRequestApi = (orderId, requestId, action = 'handled') =>
  api.patch(`/orders/${orderId}/service/${requestId}`, { action }).then((r) => r.data);

export const applyOrderDiscountApi = (orderId, payload) =>
  api.patch(`/orders/${orderId}/discount`, payload).then((r) => r.data);

export const editOngoingOrderApi = (orderId, items) =>
  api.patch(`/orders/${orderId}/items`, { items }).then((r) => r.data);

export const generateKitchenSlipApi = (orderId) =>
  api.post(`/orders/${orderId}/kitchen-slip`).then((r) => r.data);

export const updateOrderStatusApi = (orderId, status, note = '') =>
  api.patch(`/orders/${orderId}/status`, { status, note }).then(r => r.data);

export const updateOrderPaymentStatusApi = (orderId, paymentStatus, paymentMethod = 'cash', note = '') =>
  api.patch(`/orders/${orderId}/payment`, { paymentStatus, paymentMethod, note }).then(r => r.data);

export const fetchLiveOrdersApi = (params = {}) =>
  api.get('/orders/live', { params }).then(r => r.data);

export const fetchHistoricalOrdersApi = (params = {}) =>
  api.get('/orders/history', { params }).then(r => r.data);

export const fetchOrderMetricsApi = () =>
  api.get('/orders/metrics').then(r => r.data);

export const softDeleteOrderApi = (orderId) =>
  api.delete(`/orders/${orderId}`).then(r => r.data);

/**
 * Manual Billing (POS) APIs
 */
export const createManualOrderApi = (payload) =>
  api.post('/manual-orders', payload).then((r) => r.data);

export const fetchManualOrdersApi = (params = {}) =>
  api.get('/manual-orders', { params }).then((r) => r.data);

export const fetchManualOrderByIdApi = (id) =>
  api.get(`/manual-orders/${id}`).then((r) => r.data);

export const updateManualOrderApi = (id, payload) =>
  api.patch(`/manual-orders/${id}`, payload).then((r) => r.data);

export const markManualOrderPaidApi = (id, payload) =>
  api.patch(`/manual-orders/${id}/pay`, payload).then((r) => r.data);

export const cancelManualOrderApi = (id, reason = '') =>
  api.delete(`/manual-orders/${id}`, { data: { reason } }).then((r) => r.data);

export const printManualOrderReceiptApi = (id) =>
  api.post(`/manual-orders/${id}/print`).then((r) => r.data);

