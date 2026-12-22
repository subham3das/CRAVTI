import api from '../../../shared/services/api';

export const fetchSettingsApi = () =>
  api.get('/settings').then((r) => r.data);

export const updateSettingsApi = (data) =>
  api.put('/settings', data).then((r) => r.data);

export const fetchBusinessHoursApi = () =>
  api.get('/settings/business-hours').then((r) => r.data);

export const updateBusinessHoursApi = (data) =>
  api.put('/settings/business-hours', data).then((r) => r.data);

export const fetchPaymentSettingsApi = () =>
  api.get('/settings/payments').then((r) => r.data);

export const updatePaymentSettingsApi = (data) =>
  api.put('/settings/payments', data).then((r) => r.data);

export const fetchReceiptApi = (orderId) =>
  api.get(`/settings/receipt/${orderId}`).then((r) => r.data);

export const fetchGeofenceApi = () =>
  api.get('/settings/geofence').then((r) => r.data);

export const updateGeofenceApi = (data) =>
  api.put('/settings/geofence', data).then((r) => r.data);

export const calculateRestaurantBillApi = (payload) =>
  api.post('/settings/calculate-bill', payload).then((r) => r.data);

