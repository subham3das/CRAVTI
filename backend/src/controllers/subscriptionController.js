import crypto from 'crypto';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess, sendError } from '../utils/apiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import env from '../config/env.js';
import {
  createSubscriptionService,
  cancelSubscriptionService,
  getSubscriptionStatusService,
  confirmSubscriptionService,
  renewSubscriptionService,
  handleSubscriptionWebhookService,
} from '../services/subscriptionService.js';
import {
  listRestaurantSubscriptionInvoicesService,
  getRestaurantSubscriptionInvoiceByIdService,
} from '../services/subscriptionInvoiceService.js';
import {
  getCheckoutOptionsService,
  submitCheckoutRequestService,
  createSubscriptionRazorpayOrderService,
  verifyAndActivateSubscriptionPaymentService,
} from '../services/subscriptionCheckoutService.js';

/**
 * POST /api/subscription/create
 * Authenticated Restaurant endpoint to initiate subscription
 */
export const createSubscription = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId;
  const { planName, planId } = req.body;

  const result = await createSubscriptionService({
    restaurantId,
    user: req.user,
    planName: planName || 'Craviti Pro',
    planId,
  });

  return sendSuccess(res, 'Subscription initialized successfully', result, HTTP_STATUS.CREATED);
});

/**
 * POST /api/subscription/confirm
 * Authenticated Restaurant endpoint to verify & activate subscription post-checkout
 */
export const confirmSubscription = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId;
  const { razorpayPaymentId, razorpaySubscriptionId, razorpaySignature } = req.body;

  const result = await confirmSubscriptionService({
    restaurantId,
    razorpayPaymentId,
    razorpaySubscriptionId,
    razorpaySignature,
  });

  return sendSuccess(res, result.message, result, HTTP_STATUS.OK);
});

/**
 * POST /api/subscription/renew
 * Authenticated Restaurant endpoint to renew active subscription
 */
export const renewSubscription = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId;
  const { months = 1 } = req.body;

  const result = await renewSubscriptionService({
    restaurantId,
    months,
    amount: 699,
  });

  return sendSuccess(res, 'Subscription renewed successfully', result, HTTP_STATUS.OK);
});

/**
 * POST /api/subscription/cancel
 * Authenticated Restaurant endpoint to cancel subscription
 */
export const cancelSubscription = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId;
  const { cancelImmediately } = req.body;

  const result = await cancelSubscriptionService({
    restaurantId,
    user: req.user,
    cancelImmediately,
  });

  return sendSuccess(res, result.message, result, HTTP_STATUS.OK);
});

/**
 * GET /api/subscription/status
 * Authenticated Restaurant endpoint to retrieve status & entitlements
 */
export const getSubscriptionStatus = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId || req.restaurantId;

  const status = await getSubscriptionStatusService(restaurantId);

  return sendSuccess(res, 'Subscription status retrieved', status, HTTP_STATUS.OK);
});

/**
 * GET /api/subscription/invoices
 * Authenticated Restaurant endpoint to list its own subscription invoices
 */
export const getSubscriptionInvoices = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId || req.restaurantId;
  const data = await listRestaurantSubscriptionInvoicesService(restaurantId, req.query);
  return sendSuccess(res, 'Subscription invoices retrieved', data, HTTP_STATUS.OK);
});

/**
 * GET /api/subscription/invoices/:invoiceId
 * Authenticated Restaurant endpoint to retrieve a single subscription invoice
 */
export const getSubscriptionInvoiceById = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId || req.restaurantId;
  const invoice = await getRestaurantSubscriptionInvoiceByIdService(restaurantId, req.params.invoiceId);
  return sendSuccess(res, 'Subscription invoice retrieved', { invoice }, HTTP_STATUS.OK);
});

/**
 * GET /api/subscription/checkout-options
 * Returns plan catalog, billing cycles, GST config, and active renewal start date
 */
export const getSubscriptionCheckoutOptions = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId || req.restaurantId;
  const data = await getCheckoutOptionsService(restaurantId);
  return sendSuccess(res, 'Checkout options retrieved', data, HTTP_STATUS.OK);
});

/**
 * POST /api/subscription/checkout
 * Submits a manual payment request & generates a pending invoice (does NOT activate yet)
 */
export const submitSubscriptionCheckout = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId || req.restaurantId;
  const { planId, billingCycle, mode, paymentMethod, referenceNumber, notes } = req.body || {};
  const result = await submitCheckoutRequestService({
    restaurantId,
    planId,
    billingCycle,
    mode,
    paymentMethod,
    referenceNumber,
    notes,
    user: req.user,
  });
  return sendSuccess(res, result.message, result, HTTP_STATUS.CREATED);
});

/**
 * POST /api/subscription/razorpay/create-order
 * Creates a Razorpay order ONLY for Craviti subscription purchase, renewal, upgrade, or invoice payment.
 */
export const createSubscriptionRazorpayOrder = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId || req.restaurantId;
  const { planId, billingCycle, mode, invoiceId } = req.body || {};
  const result = await createSubscriptionRazorpayOrderService({
    restaurantId,
    planId,
    billingCycle,
    mode,
    invoiceId,
    user: req.user,
  });
  return sendSuccess(res, 'Subscription payment order created', result, HTTP_STATUS.CREATED);
});

/**
 * POST /api/subscription/razorpay/verify-payment
 * Strictly verifies Razorpay signature + order before generating invoice & activating subscription.
 */
export const verifySubscriptionRazorpayPayment = asyncHandler(async (req, res) => {
  const restaurantId = req.restaurant?._id || req.user?.restaurantId || req.restaurantId;
  const {
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    planId,
    billingCycle,
    mode,
    invoiceId,
  } = req.body || {};

  const result = await verifyAndActivateSubscriptionPaymentService({
    restaurantId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    planId,
    billingCycle,
    mode,
    invoiceId,
    user: req.user,
  });

  return sendSuccess(res, result.message || 'Payment verified', result, HTTP_STATUS.OK);
});

/**
 * POST /api/webhooks/razorpay
 * Public webhook endpoint for Razorpay Subscription events
 * Signature verified via HMAC-SHA256
 */
export const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const webhookSignature = req.headers['x-razorpay-signature'];
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;

  let eventBody = req.body;

  // If raw body buffer is present, verify signature
  if (Buffer.isBuffer(req.body)) {
    if (webhookSecret && webhookSignature) {
      try {
        const expectedSignature = crypto
          .createHmac('sha256', webhookSecret)
          .update(req.body)
          .digest('hex');

        if (expectedSignature !== webhookSignature) {
          console.warn('[Razorpay Webhook] Invalid webhook signature');
          return sendError(res, 'Invalid webhook signature', 'SIGNATURE_VERIFICATION_FAILED', HTTP_STATUS.BAD_REQUEST);
        }
      } catch (sigErr) {
        console.error('[Razorpay Webhook] Signature verification error:', sigErr.message);
      }
    }
    try {
      eventBody = JSON.parse(req.body.toString('utf8'));
    } catch {
      eventBody = {};
    }
  }

  const { event, payload } = eventBody;
  console.log(`[Razorpay Webhook] Received event: ${event}`);

  if (event && event.startsWith('subscription.')) {
    const result = await handleSubscriptionWebhookService(event, payload);
    return res.status(HTTP_STATUS.OK).json({ status: 'ok', handled: true, result });
  }

  // Cross-route payment, order, and refund events if sent to subscription webhook URL
  if (
    event &&
    (event.startsWith('payment.') || event.startsWith('order.') || event.startsWith('refund.'))
  ) {
    try {
      const { processRazorpayWebhook } = await import('../services/webhookService.js');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}), 'utf8');
      const result = await processRazorpayWebhook({
        rawBody,
        signature: webhookSignature,
        headers: req.headers,
      });
      return res.status(HTTP_STATUS.OK).json({ status: 'ok', handled: true, result });
    } catch (routeErr) {
      console.warn(`[Webhook Interop] Payment event error: ${routeErr.message}`);
    }
  }

  // Acknowledge all events promptly to avoid Razorpay retries
  return res.status(HTTP_STATUS.OK).json({ status: 'ok', received: true });
});

