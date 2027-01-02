import crypto from 'crypto';
import mongoose from 'mongoose';
import { Restaurant } from '../models/Restaurant.js';
import { Subscription } from '../models/Subscription.js';
import { PlatformInvoice } from '../models/PlatformInvoice.js';
import { SubscriptionHistory } from '../models/SubscriptionHistory.js';
import { INVOICE_STATUS } from '../constants/adminConstants.js';
import {
  SUBSCRIPTION_PLAN_CATALOG,
  BILLING_CYCLES,
  PAYMENT_PROVIDERS,
  getPlanById,
  getBillingCycleByKey,
  resolveSubscriptionPeriodDates,
} from '../constants/subscriptionPlans.js';
import {
  createSubscriptionInvoiceService,
  calculateSubscriptionInvoiceTotals,
  normalizeSubscriptionInvoice,
} from './subscriptionInvoiceService.js';
import { getRazorpayInstance, isRazorpayConfigured } from '../config/razorpay.js';
import { createRestaurantNotification } from './notificationService.js';
import { emitToRestaurant } from '../config/socket.js';
import env from '../config/env.js';

/**
 * Verifies a Razorpay checkout payment signature using HMAC-SHA256 + timing-safe comparison.
 * Strictly for Craviti subscription payments.
 */
export const verifyRazorpayOrderSignature = ({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  keySecret = env.RAZORPAY_KEY_SECRET,
} = {}) => {
  const orderId = String(razorpayOrderId || '').trim();
  const paymentId = String(razorpayPaymentId || '').trim();
  const signature = String(razorpaySignature || '').trim();
  const secret = String(keySecret || '').trim();

  if (!orderId || !paymentId || !signature || !secret) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
};

/**
 * Returns authoritative plan catalog, billing cycles, GST config, and active expiry dates
 * so checkout preview matches server calculation exactly.
 */
export const getCheckoutOptionsService = async (restaurantId) => {
  const restId = new mongoose.Types.ObjectId(restaurantId);
  const [restaurant, pendingInvoice] = await Promise.all([
    Restaurant.findById(restId).select('restaurantName ownerName ownerPhone address taxInfo subscription').lean(),
    PlatformInvoice.findOne({
      restaurantId: restId,
      status: INVOICE_STATUS.PENDING,
      approvalStatus: 'pending_approval',
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  if (!restaurant) {
    const err = new Error('Restaurant not found');
    err.statusCode = 404;
    throw err;
  }

  const now = new Date();
  const { periodStart, isExtension } = resolveSubscriptionPeriodDates(restaurant, 1, now);
  const gstApplicable = Boolean(env.SUBSCRIPTION_GST_APPLICABLE && Number(env.SUBSCRIPTION_GST_RATE) > 0);
  const gstRate = gstApplicable ? Number(env.SUBSCRIPTION_GST_RATE) : 0;

  return {
    plans: Object.values(SUBSCRIPTION_PLAN_CATALOG),
    defaultPlanId: 'pro',
    billingCycles: BILLING_CYCLES,
    defaultCycleKey: 'yearly',
    gstConfig: {
      applicable: gstApplicable,
      rate: gstRate,
      sellerState: env.COMPANY_STATE || 'Assam',
      buyerState: restaurant.address?.state || '',
    },
    currentPeriod: {
      status: restaurant.subscription?.status || 'trial',
      planName: restaurant.subscription?.planName || 'Craviti Pro',
      nextStartDate: periodStart,
      isExtension,
    },
    paymentMethods: [
      {
        id: 'razorpay_online',
        label: 'Online Payment (UPI, Card, Netbanking)',
        description: 'Pay securely online for instant subscription activation and invoice.',
        provider: 'razorpay',
        enabled: isRazorpayConfigured(),
      },
      {
        id: 'manual_upi',
        label: 'Manual Transfer (Admin Verification)',
        description: 'Submit a payment request and get activated after admin confirmation.',
        provider: PAYMENT_PROVIDERS.MANUAL,
        enabled: true,
      },
    ],
    razorpayConfigured: isRazorpayConfigured(),
    pendingRequest: pendingInvoice ? normalizeSubscriptionInvoice(pendingInvoice) : null,
  };
};

/**
 * Submits a Subscription Checkout Request (Manual Payment / Admin Approval).
 * IMPORTANT: Does NOT activate or extend the subscription until payment is confirmed/approved.
 */
export const submitCheckoutRequestService = async ({
  restaurantId,
  planId = 'pro',
  billingCycle = 'yearly',
  mode = 'renew',
  paymentMethod = 'UPI / Bank Transfer (Manual)',
  referenceNumber = '',
  notes = '',
  user = null,
}) => {
  const restId = new mongoose.Types.ObjectId(restaurantId);
  const restaurant = await Restaurant.findById(restId);
  if (!restaurant || restaurant.isDeleted) {
    const err = new Error('Restaurant not found');
    err.statusCode = 404;
    throw err;
  }

  const plan = getPlanById(planId);
  const cycle = getBillingCycleByKey(billingCycle);
  if (!cycle) {
    const err = new Error('Invalid billing cycle selected');
    err.statusCode = 400;
    throw err;
  }

  const now = new Date();
  const { periodStart, periodEnd, isExtension } = resolveSubscriptionPeriodDates(
    restaurant,
    cycle.months,
    now
  );

  const eventType =
    mode === 'upgrade'
      ? 'upgrade'
      : mode === 'new' || !isExtension
      ? restaurant.subscription?.status === 'active'
        ? 'renewal'
        : 'new_subscription'
      : 'renewal';

  // Server computes authoritative basePrice, discount, GST, and grand total
  const invoice = await createSubscriptionInvoiceService({
    restaurantId: restId,
    plan: plan.id,
    planName: plan.name,
    billingCycle: cycle.key,
    durationMonths: cycle.months,
    paymentProvider: PAYMENT_PROVIDERS.MANUAL,
    approvalStatus: 'pending_approval',
    eventType,
    subscriptionId: restaurant.subscription?.subscriptionId || 'CRAVITI-PRO-DIRECT',
    amount: cycle.basePrice,
    discount: cycle.discount,
    status: INVOICE_STATUS.PENDING,
    paymentMethod: paymentMethod || 'UPI / Bank Transfer (Manual)',
    transactionId: '',
    referenceNumber: String(referenceNumber || '').trim(),
    billingPeriodStart: periodStart,
    billingPeriodEnd: periodEnd,
    invoiceDate: now,
    dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    paidAt: null,
    description: `${plan.name} — ${cycle.label} (${cycle.months} ${cycle.months === 1 ? 'Month' : 'Months'})`,
    notes: String(notes || '').trim(),
    issuedBy: user?.email || restaurant.ownerName || 'merchant',
  });

  // Record audit event without mutating subscription status or expiry
  try {
    await SubscriptionHistory.create({
      restaurantId: restId,
      planId: plan.id,
      planName: plan.name,
      eventType: 'renewed',
      amount: invoice.totalAmount,
      notes: `Checkout payment request submitted (${invoice.invoiceNumber}) for ${cycle.label} — awaiting admin approval.`,
      performedBy: user?.email || restaurant.ownerName || 'Merchant',
      metadata: {
        invoiceId: invoice._id,
        invoiceNumber: invoice.invoiceNumber,
        billingCycle: cycle.key,
        durationMonths: cycle.months,
        approvalStatus: 'pending_approval',
      },
    });
  } catch (histErr) {
    console.warn('[Subscription Checkout] History record note:', histErr.message);
  }

  return {
    success: true,
    requiresAdminApproval: true,
    activated: false,
    message: 'Payment request submitted successfully. Your subscription will activate once payment is confirmed by admin.',
    invoice,
    periodStart,
    periodEnd,
  };
};

/**
 * Admin approves a pending subscription payment request invoice.
 * Marks invoice paid and activates/extends the restaurant subscription by its exact durationMonths.
 */
export const approveSubscriptionInvoiceService = async ({
  invoiceId,
  transactionId = '',
  paymentMethod = '',
  notes = '',
  admin = null,
}) => {
  if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
    const err = new Error('Invalid invoice ID');
    err.statusCode = 400;
    throw err;
  }

  const invoice = await PlatformInvoice.findById(invoiceId);
  if (!invoice) {
    const err = new Error('Subscription invoice not found');
    err.statusCode = 404;
    throw err;
  }

  if (invoice.status === INVOICE_STATUS.PAID && invoice.approvalStatus === 'approved') {
    return {
      success: true,
      alreadyApproved: true,
      invoice: normalizeSubscriptionInvoice(invoice),
    };
  }

  const restaurant = await Restaurant.findById(invoice.restaurantId);
  if (!restaurant || restaurant.isDeleted) {
    const err = new Error('Restaurant not found');
    err.statusCode = 404;
    throw err;
  }

  const now = new Date();
  const months = Math.max(1, Number(invoice.durationMonths) || 1);
  const { periodStart, periodEnd } = resolveSubscriptionPeriodDates(restaurant, months, now);

  // Only update operational payment/approval fields (immutable financial snapshots remain locked)
  invoice.status = INVOICE_STATUS.PAID;
  invoice.approvalStatus = 'approved';
  invoice.paidAt = now;
  invoice.approvedAt = now;
  invoice.approvedBy = admin?.email || admin?.name || 'admin';
  if (transactionId && String(transactionId).trim()) {
    invoice.transactionId = String(transactionId).trim();
  } else if (!invoice.transactionId) {
    invoice.transactionId = invoice.referenceNumber || `apr_${Date.now()}`;
  }
  if (paymentMethod && String(paymentMethod).trim()) {
    invoice.paymentMethod = String(paymentMethod).trim();
  }
  if (notes && String(notes).trim()) {
    invoice.notes = invoice.notes ? `${invoice.notes}\n${notes.trim()}` : notes.trim();
  }
  await invoice.save();

  // Activate / extend subscription
  restaurant.subscription = restaurant.subscription || {};
  restaurant.subscription.status = 'active';
  restaurant.subscription.planName = invoice.planName || 'Craviti Pro';
  restaurant.subscription.planId = invoice.plan || 'pro';
  restaurant.subscription.subscriptionStartDate = periodStart;
  restaurant.subscription.subscriptionEndDate = periodEnd;
  restaurant.subscription.subscriptionStart = periodStart;
  restaurant.subscription.subscriptionEnd = periodEnd;
  restaurant.subscription.nextBillingDate = periodEnd;
  restaurant.subscription.lastPaymentId = invoice.transactionId || invoice.invoiceNumber;
  await restaurant.save();

  await Subscription.findOneAndUpdate(
    { restaurantId: restaurant._id },
    {
      $set: {
        plan: invoice.planName || 'Craviti Pro',
        planId: invoice.plan || 'pro',
        status: 'active',
        billingCycle: invoice.billingCycle === 'yearly' ? 'yearly' : 'monthly',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        subscriptionStartDate: periodStart,
        subscriptionEndDate: periodEnd,
      },
    },
    { upsert: true }
  );

  try {
    await SubscriptionHistory.create({
      restaurantId: restaurant._id,
      planId: invoice.plan || 'pro',
      planName: invoice.planName || 'Craviti Pro',
      eventType: invoice.eventType === 'new_subscription' ? 'activated' : 'renewed',
      amount: invoice.totalAmount,
      notes: `Payment approved (${invoice.invoiceNumber}) by ${invoice.approvedBy}. Valid until ${periodEnd.toISOString().split('T')[0]}.`,
      performedBy: invoice.approvedBy,
    });
  } catch (histErr) {
    console.warn('[Approve Invoice] History note:', histErr.message);
  }

  try {
    await createRestaurantNotification({
      restaurantId: restaurant._id,
      type: 'SUBSCRIPTION',
      title: 'Subscription Activated',
      message: `Your payment for invoice ${invoice.invoiceNumber} has been approved. ${invoice.planName} is active until ${periodEnd.toLocaleDateString('en-IN')}.`,
      link: '/subscription',
    });
  } catch {
    /* ignore notification note */
  }

  try {
    emitToRestaurant(restaurant._id, 'subscription-updated', {
      status: 'active',
      subscription: restaurant.subscription,
    });
  } catch {
    /* ignore socket note */
  }

  return {
    success: true,
    invoice: normalizeSubscriptionInvoice(invoice),
    subscription: restaurant.subscription,
  };
};

/**
 * Admin rejects a pending subscription payment request invoice.
 * Subscription status and validity are NOT changed.
 */
export const rejectSubscriptionInvoiceService = async ({
  invoiceId,
  reason = '',
  admin = null,
}) => {
  if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
    const err = new Error('Invalid invoice ID');
    err.statusCode = 400;
    throw err;
  }

  const invoice = await PlatformInvoice.findById(invoiceId);
  if (!invoice) {
    const err = new Error('Subscription invoice not found');
    err.statusCode = 404;
    throw err;
  }

  if (invoice.status === INVOICE_STATUS.PAID && invoice.approvalStatus === 'approved') {
    const err = new Error('Cannot reject an already approved and paid invoice');
    err.statusCode = 409;
    throw err;
  }

  invoice.status = INVOICE_STATUS.FAILED;
  invoice.approvalStatus = 'rejected';
  invoice.rejectionReason = String(reason || 'Payment verification failed').trim();
  invoice.approvedBy = admin?.email || admin?.name || 'admin';
  invoice.approvedAt = new Date();
  await invoice.save();

  try {
    await createRestaurantNotification({
      restaurantId: invoice.restaurantId,
      type: 'SUBSCRIPTION',
      title: 'Subscription Payment Rejected',
      message: `Payment request for invoice ${invoice.invoiceNumber} was rejected: ${invoice.rejectionReason}`,
      link: '/subscription',
    });
  } catch {
    /* ignore notification note */
  }

  return {
    success: true,
    invoice: normalizeSubscriptionInvoice(invoice),
  };
};

/**
 * Creates a Razorpay Order strictly for Craviti subscription purchase, renewal, upgrade,
 * plan change, or pending subscription invoice payment.
 * Server is the single source of truth for price, discount, GST, and amount in paise.
 */
export const createSubscriptionRazorpayOrderService = async ({
  restaurantId,
  planId = 'pro',
  billingCycle = 'yearly',
  mode = 'renew',
  invoiceId = null,
  user = null,
}) => {
  if (!isRazorpayConfigured()) {
    const err = new Error(
      'Online subscription payment gateway is not configured. Please contact support or submit a manual transfer request.'
    );
    err.statusCode = 503;
    throw err;
  }

  const restId = new mongoose.Types.ObjectId(restaurantId);
  const restaurant = await Restaurant.findById(restId)
    .select('restaurantName ownerName ownerPhone address taxInfo subscription isDeleted')
    .lean();

  if (!restaurant || restaurant.isDeleted) {
    const err = new Error('Restaurant not found');
    err.statusCode = 404;
    throw err;
  }

  const now = new Date();
  let plan = getPlanById(planId);
  let cycle = getBillingCycleByKey(billingCycle);
  let periodStart;
  let periodEnd;
  let grandTotal;
  let pricing;
  let receipt;
  let targetInvoiceId = '';

  if (invoiceId && mongoose.Types.ObjectId.isValid(invoiceId)) {
    // Paying an existing pending subscription invoice
    const pendingInvoice = await PlatformInvoice.findOne({
      _id: new mongoose.Types.ObjectId(invoiceId),
      restaurantId: restId,
    }).lean();

    if (!pendingInvoice) {
      const err = new Error('Subscription invoice not found');
      err.statusCode = 404;
      throw err;
    }
    if (pendingInvoice.status === INVOICE_STATUS.PAID) {
      const err = new Error('This subscription invoice is already paid.');
      err.statusCode = 409;
      throw err;
    }

    plan = getPlanById(pendingInvoice.plan || 'pro');
    cycle = getBillingCycleByKey(pendingInvoice.billingCycle || 'monthly');
    periodStart = pendingInvoice.billingPeriod?.start || now;
    periodEnd = pendingInvoice.billingPeriod?.end || now;
    grandTotal = Number(pendingInvoice.totalAmount || 0);
    pricing = pendingInvoice.pricing || {
      basePrice: pendingInvoice.amount,
      discount: pendingInvoice.discountAmount || 0,
      taxableAmount: pendingInvoice.taxableAmount || pendingInvoice.amount,
      taxAmount: pendingInvoice.taxAmount || 0,
      grandTotal,
      currency: pendingInvoice.currency || 'INR',
    };
    receipt = String(pendingInvoice.invoiceNumber || `crv_inv_${Date.now()}`).slice(0, 40);
    targetInvoiceId = String(pendingInvoice._id);
  } else {
    const resolved = resolveSubscriptionPeriodDates(restaurant, cycle.months, now);
    periodStart = resolved.periodStart;
    periodEnd = resolved.periodEnd;

    const gstApplicable = Boolean(
      env.SUBSCRIPTION_GST_APPLICABLE && Number(env.SUBSCRIPTION_GST_RATE) > 0
    );
    const gstRate = gstApplicable ? Number(env.SUBSCRIPTION_GST_RATE) : 0;

    pricing = calculateSubscriptionInvoiceTotals({
      basePrice: cycle.basePrice,
      discount: cycle.discount,
      gstApplicable,
      gstRate,
      sellerState: env.COMPANY_STATE || 'Assam',
      buyerState: restaurant.address?.state || '',
      currency: 'INR',
    });
    grandTotal = pricing.grandTotal;
    receipt = `crv_sub_${String(restId).slice(-6)}_${Date.now()}`.slice(0, 40);
  }

  const amountPaise = Math.round(Number(grandTotal) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    const err = new Error('Invalid subscription payable amount');
    err.statusCode = 400;
    throw err;
  }

  const rzp = getRazorpayInstance();
  let rzpOrder;
  try {
    rzpOrder = await rzp.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        purpose: 'craviti_subscription',
        restaurantId: String(restId),
        restaurantName: String(restaurant.restaurantName || '').slice(0, 80),
        planId: plan.id,
        planName: plan.name,
        billingCycle: cycle.key,
        durationMonths: String(cycle.months),
        mode: String(mode || 'renew'),
        invoiceId: targetInvoiceId,
        userEmail: String(user?.email || '').slice(0, 80),
      },
    });
  } catch (rzpErr) {
    console.error('[Subscription Razorpay Order] Error:', rzpErr?.error || rzpErr?.message);
    const err = new Error(
      rzpErr?.error?.description || rzpErr?.message || 'Unable to initialize online payment order'
    );
    err.statusCode = 502;
    throw err;
  }

  return {
    keyId: env.RAZORPAY_KEY_ID,
    orderId: rzpOrder.id,
    amount: amountPaise,
    amountRupees: grandTotal,
    currency: rzpOrder.currency || 'INR',
    receipt: rzpOrder.receipt,
    planId: plan.id,
    planName: plan.name,
    billingCycle: cycle.key,
    cycleLabel: cycle.label,
    durationMonths: cycle.months,
    mode,
    invoiceId: targetInvoiceId || null,
    periodStart,
    periodEnd,
    pricing,
    prefill: {
      name: restaurant.ownerName || restaurant.restaurantName || '',
      email: user?.email || '',
      contact: restaurant.ownerPhone || '',
    },
  };
};

/**
 * Verifies Razorpay order signature + order metadata, generates/marks paid the unique
 * GST-ready Subscription Invoice, and ONLY THEN activates/extends the restaurant subscription.
 */
export const verifyAndActivateSubscriptionPaymentService = async ({
  restaurantId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  planId = 'pro',
  billingCycle = 'yearly',
  mode = 'renew',
  invoiceId = null,
  user = null,
}) => {
  if (!isRazorpayConfigured()) {
    const err = new Error('Online subscription payment gateway is not configured');
    err.statusCode = 503;
    throw err;
  }

  const orderId = String(razorpayOrderId || '').trim();
  const paymentId = String(razorpayPaymentId || '').trim();
  const signature = String(razorpaySignature || '').trim();

  if (!orderId || !paymentId || !signature) {
    const err = new Error('Missing payment verification fields (orderId, paymentId, signature)');
    err.statusCode = 400;
    throw err;
  }

  // 1. Strict HMAC-SHA256 signature verification
  const isValid = verifyRazorpayOrderSignature({
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    razorpaySignature: signature,
  });

  if (!isValid) {
    const err = new Error('Payment signature verification failed. Subscription was not activated.');
    err.statusCode = 400;
    err.code = 'INVALID_PAYMENT_SIGNATURE';
    throw err;
  }

  const restId = new mongoose.Types.ObjectId(restaurantId);
  const idempotencyKey = `sub_pay_${paymentId}`;

  // 2. Idempotency check (safe against double submissions / retries)
  const existingPaidInvoice = await PlatformInvoice.findOne({ idempotencyKey }).lean();
  if (existingPaidInvoice && existingPaidInvoice.status === INVOICE_STATUS.PAID) {
    const currentRest = await Restaurant.findById(restId).select('subscription').lean();
    return {
      success: true,
      activated: true,
      alreadyProcessed: true,
      invoice: normalizeSubscriptionInvoice(existingPaidInvoice),
      subscription: currentRest?.subscription || null,
    };
  }

  // 3. Cross-check order metadata & amount directly from Razorpay API
  const rzp = getRazorpayInstance();
  let fetchedOrder = null;
  try {
    fetchedOrder = await rzp.orders.fetch(orderId);
  } catch (fetchErr) {
    console.error('[Subscription Verify] Failed to fetch Razorpay order:', fetchErr?.message);
    const err = new Error('Unable to confirm payment order with payment gateway.');
    err.statusCode = 502;
    throw err;
  }

  if (
    fetchedOrder?.notes?.restaurantId &&
    String(fetchedOrder.notes.restaurantId) !== String(restId)
  ) {
    const err = new Error('Payment order does not belong to this restaurant.');
    err.statusCode = 403;
    throw err;
  }

  if (fetchedOrder?.notes?.purpose && fetchedOrder.notes.purpose !== 'craviti_subscription') {
    const err = new Error('Invalid payment order purpose.');
    err.statusCode = 400;
    throw err;
  }

  const restaurant = await Restaurant.findById(restId);
  if (!restaurant || restaurant.isDeleted) {
    const err = new Error('Restaurant not found');
    err.statusCode = 404;
    throw err;
  }

  const resolvedPlanId = fetchedOrder?.notes?.planId || planId || 'pro';
  const resolvedCycleKey = fetchedOrder?.notes?.billingCycle || billingCycle || 'yearly';
  const resolvedMode = fetchedOrder?.notes?.mode || mode || 'renew';
  const resolvedInvoiceId = fetchedOrder?.notes?.invoiceId || invoiceId || '';

  const plan = getPlanById(resolvedPlanId);
  const cycle = getBillingCycleByKey(resolvedCycleKey);
  const now = new Date();
  let invoice;
  let periodStart;
  let periodEnd;

  if (resolvedInvoiceId && mongoose.Types.ObjectId.isValid(resolvedInvoiceId)) {
    const pendingInv = await PlatformInvoice.findOne({
      _id: new mongoose.Types.ObjectId(resolvedInvoiceId),
      restaurantId: restId,
    });
    if (!pendingInv) {
      const err = new Error('Pending subscription invoice not found');
      err.statusCode = 404;
      throw err;
    }

    const expectedPaise = Math.round(Number(pendingInv.totalAmount || 0) * 100);
    if (fetchedOrder?.amount && Number(fetchedOrder.amount) !== expectedPaise) {
      const err = new Error('Payment amount mismatch for invoice.');
      err.statusCode = 400;
      throw err;
    }

    const months = Math.max(1, Number(pendingInv.durationMonths) || cycle.months || 1);
    const resolved = resolveSubscriptionPeriodDates(restaurant, months, now);
    periodStart = resolved.periodStart;
    periodEnd = resolved.periodEnd;

    pendingInv.status = INVOICE_STATUS.PAID;
    pendingInv.approvalStatus = 'approved';
    pendingInv.paymentProvider = 'razorpay';
    pendingInv.paymentMethod = 'Online Payment (Razorpay)';
    pendingInv.transactionId = paymentId;
    pendingInv.referenceNumber = orderId;
    pendingInv.razorpayOrderId = orderId;
    pendingInv.razorpayPaymentId = paymentId;
    pendingInv.razorpaySignature = signature;
    pendingInv.idempotencyKey = idempotencyKey;
    pendingInv.paidAt = now;
    pendingInv.approvedAt = now;
    pendingInv.approvedBy = 'razorpay_verified';
    await pendingInv.save();
    invoice = normalizeSubscriptionInvoice(pendingInv);
  } else {
    const gstApplicable = Boolean(
      env.SUBSCRIPTION_GST_APPLICABLE && Number(env.SUBSCRIPTION_GST_RATE) > 0
    );
    const gstRate = gstApplicable ? Number(env.SUBSCRIPTION_GST_RATE) : 0;
    const expectedTotals = calculateSubscriptionInvoiceTotals({
      basePrice: cycle.basePrice,
      discount: cycle.discount,
      gstApplicable,
      gstRate,
      sellerState: env.COMPANY_STATE || 'Assam',
      buyerState: restaurant.address?.state || '',
      currency: 'INR',
    });
    const expectedPaise = Math.round(expectedTotals.grandTotal * 100);
    if (fetchedOrder?.amount && Number(fetchedOrder.amount) !== expectedPaise) {
      const err = new Error('Payment amount does not match selected plan pricing.');
      err.statusCode = 400;
      throw err;
    }

    const resolved = resolveSubscriptionPeriodDates(restaurant, cycle.months, now);
    periodStart = resolved.periodStart;
    periodEnd = resolved.periodEnd;

    const eventType =
      resolvedMode === 'upgrade'
        ? 'upgrade'
        : resolvedMode === 'plan_change'
        ? 'upgrade'
        : resolved.isExtension
        ? 'renewal'
        : 'new_subscription';

    invoice = await createSubscriptionInvoiceService({
      restaurantId: restId,
      plan: plan.id,
      planName: plan.name,
      billingCycle: cycle.key,
      durationMonths: cycle.months,
      paymentProvider: 'razorpay',
      approvalStatus: 'approved',
      eventType,
      subscriptionId: restaurant.subscription?.subscriptionId || 'CRAVITI-PRO-DIRECT',
      amount: cycle.basePrice,
      discount: cycle.discount,
      status: INVOICE_STATUS.PAID,
      paymentMethod: 'Online Payment (Razorpay)',
      transactionId: paymentId,
      referenceNumber: orderId,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: signature,
      billingPeriodStart: periodStart,
      billingPeriodEnd: periodEnd,
      invoiceDate: now,
      dueDate: now,
      paidAt: now,
      description: `${plan.name} — ${cycle.label} (${cycle.months} ${cycle.months === 1 ? 'Month' : 'Months'})`,
      issuedBy: user?.email || restaurant.ownerName || 'merchant',
      idempotencyKey,
    });
  }

  // 4. Activate / extend restaurant subscription ONLY AFTER verified payment
  restaurant.subscription = restaurant.subscription || {};
  restaurant.subscription.status = 'active';
  restaurant.subscription.planName = plan.name;
  restaurant.subscription.planId = plan.id;
  restaurant.subscription.subscriptionStartDate = periodStart;
  restaurant.subscription.subscriptionEndDate = periodEnd;
  restaurant.subscription.subscriptionStart = periodStart;
  restaurant.subscription.subscriptionEnd = periodEnd;
  restaurant.subscription.nextBillingDate = periodEnd;
  restaurant.subscription.lastPaymentId = paymentId;
  await restaurant.save();

  await Subscription.findOneAndUpdate(
    { restaurantId: restId },
    {
      $set: {
        plan: plan.name,
        planId: plan.id,
        status: 'active',
        billingCycle: cycle.key === 'yearly' ? 'yearly' : 'monthly',
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        subscriptionStartDate: periodStart,
        subscriptionEndDate: periodEnd,
      },
    },
    { upsert: true }
  );

  try {
    await SubscriptionHistory.create({
      restaurantId: restId,
      planId: plan.id,
      planName: plan.name,
      eventType: invoice.eventType === 'new_subscription' ? 'activated' : 'renewed',
      amount: invoice.totalAmount,
      razorpayPaymentId: paymentId,
      notes: `Verified online subscription payment (${invoice.invoiceNumber}) — valid until ${periodEnd.toISOString().split('T')[0]}.`,
      performedBy: user?.email || restaurant.ownerName || 'Merchant',
    });
  } catch (histErr) {
    console.warn('[Subscription Verify] History note:', histErr.message);
  }

  try {
    await createRestaurantNotification({
      restaurantId: restId,
      type: 'SUBSCRIPTION',
      title: 'Subscription Activated',
      message: `Payment verified for ${invoice.invoiceNumber}. ${plan.name} is active until ${periodEnd.toLocaleDateString('en-IN')}.`,
      link: '/subscription',
    });
  } catch {
    /* ignore */
  }

  try {
    emitToRestaurant(restId, 'subscription-updated', {
      status: 'active',
      subscription: restaurant.subscription,
    });
  } catch {
    /* ignore */
  }

  return {
    success: true,
    activated: true,
    message: 'Payment verified and subscription activated successfully!',
    invoice,
    subscription: restaurant.subscription,
    periodStart,
    periodEnd,
  };
};
