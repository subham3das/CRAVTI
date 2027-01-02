import { Router } from 'express';
import {
  createSubscription,
  cancelSubscription,
  getSubscriptionStatus,
  confirmSubscription,
  renewSubscription,
  getSubscriptionInvoices,
  getSubscriptionInvoiceById,
  getSubscriptionCheckoutOptions,
  submitSubscriptionCheckout,
  createSubscriptionRazorpayOrder,
  verifySubscriptionRazorpayPayment,
} from '../controllers/subscriptionController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireRestaurant } from '../middleware/tenantMiddleware.js';

const router = Router();

// Authenticated Restaurant Subscription APIs (Razorpay strictly for Craviti subscriptions)
router.post('/create', protect, requireRestaurant, createSubscription);
router.post('/confirm', protect, requireRestaurant, confirmSubscription);
router.post('/renew', protect, requireRestaurant, renewSubscription);
router.post('/cancel', protect, requireRestaurant, cancelSubscription);
router.get('/status', protect, requireRestaurant, getSubscriptionStatus);
router.get('/checkout-options', protect, requireRestaurant, getSubscriptionCheckoutOptions);
router.post('/checkout', protect, requireRestaurant, submitSubscriptionCheckout);
router.post('/razorpay/create-order', protect, requireRestaurant, createSubscriptionRazorpayOrder);
router.post('/razorpay/verify-payment', protect, requireRestaurant, verifySubscriptionRazorpayPayment);
router.get('/invoices', protect, requireRestaurant, getSubscriptionInvoices);
router.get('/invoices/:invoiceId', protect, requireRestaurant, getSubscriptionInvoiceById);

export default router;
