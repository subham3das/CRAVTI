import { api } from '../../../shared/services/api';

/**
 * Restaurant Subscription APIs (Phase 1)
 */

export const fetchSubscriptionStatusApi = () =>
  api.get('/subscription/status').then((r) => r.data);

export const createSubscriptionApi = (data = {}) =>
  api.post('/subscription/create', data).then((r) => r.data);

export const confirmSubscriptionApi = (data = {}) =>
  api.post('/subscription/confirm', data).then((r) => r.data);

export const renewSubscriptionApi = (data = {}) =>
  api.post('/subscription/renew', data).then((r) => r.data);

export const cancelSubscriptionApi = (data = {}) =>
  api.post('/subscription/cancel', data).then((r) => r.data);

export const fetchCheckoutOptionsApi = () =>
  api.get('/subscription/checkout-options').then((r) => r.data);

export const submitSubscriptionCheckoutApi = (data = {}) =>
  api.post('/subscription/checkout', data).then((r) => r.data);

export const createSubscriptionRazorpayOrderApi = (data = {}) =>
  api.post('/subscription/razorpay/create-order', data).then((r) => r.data);

export const verifySubscriptionRazorpayPaymentApi = (data = {}) =>
  api.post('/subscription/razorpay/verify-payment', data).then((r) => r.data);

export const fetchSubscriptionInvoicesApi = (params = {}) =>
  api.get('/subscription/invoices', { params }).then((r) => r.data);

export const fetchSubscriptionInvoiceByIdApi = (invoiceId) =>
  api.get(`/subscription/invoices/${invoiceId}`).then((r) => r.data);

export default {
  fetchSubscriptionStatusApi,
  createSubscriptionApi,
  confirmSubscriptionApi,
  renewSubscriptionApi,
  cancelSubscriptionApi,
  fetchCheckoutOptionsApi,
  submitSubscriptionCheckoutApi,
  createSubscriptionRazorpayOrderApi,
  verifySubscriptionRazorpayPaymentApi,
  fetchSubscriptionInvoicesApi,
  fetchSubscriptionInvoiceByIdApi,
};

