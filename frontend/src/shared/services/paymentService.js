import { api } from './api';

export const fetchPaymentDetailsApi = async (paymentId) => {
  const response = await api.get(`/payment/${paymentId}`);
  return response.data;
};

/**
 * Restaurant Panel Payment & Billing Record APIs
 */
export const fetchRestaurantPaymentsSummaryApi = async () => {
  const response = await api.get('/payment/summary');
  return response.data;
};

export const fetchRestaurantPaymentsApi = async (params = {}) => {
  const response = await api.get('/payments', { params });
  return response.data;
};

export const fetchRestaurantRevenueChartApi = async (timeframe = '7days') => {
  const response = await api.get('/payment/chart', { params: { timeframe } });
  return response.data;
};

export const fetchRestaurantPaymentMethodsApi = async () => {
  const response = await api.get('/payment/methods');
  return response.data;
};

export const fetchRestaurantSettlementsApi = async () => {
  const response = await api.get('/payment/settlements');
  return response.data;
};

export const fetchRestaurantRefundsApi = async () => {
  const response = await api.get('/payment/refunds');
  return response.data;
};

export const fetchRestaurantFailedPaymentsApi = async () => {
  const response = await api.get('/payment/failed');
  return response.data;
};

export const exportRestaurantPaymentsCsvApi = async (params = {}) => {
  const response = await api.get('/payment/export', {
    params,
    responseType: 'blob',
  });
  return response.data;
};
