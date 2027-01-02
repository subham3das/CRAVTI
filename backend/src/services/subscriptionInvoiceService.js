import mongoose from 'mongoose';
import { PlatformInvoice } from '../models/PlatformInvoice.js';
import { Restaurant } from '../models/Restaurant.js';
import { RestaurantUser } from '../models/RestaurantUser.js';
import { SystemSettings } from '../models/SystemSettings.js';
import { getNextSubscriptionInvoiceNumber } from '../models/Counter.js';
import { INVOICE_STATUS } from '../constants/adminConstants.js';
import env from '../config/env.js';

export const round2 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

const formatAddressParts = (address) => {
  if (!address) return '';
  if (typeof address === 'string') return address.trim();
  const parts = [address.street, address.city, address.state, address.pincode]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean);
  return parts.join(', ');
};

const normalizeState = (state) => String(state || '').trim().toLowerCase();

/**
 * Pure GST-ready subscription invoice totals calculator.
 * Determines intra-state (CGST + SGST) vs inter-state (IGST) automatically when GST applies.
 */
export const calculateSubscriptionInvoiceTotals = ({
  basePrice = 699,
  discount = 0,
  gstApplicable = false,
  gstRate = 0,
  sellerState = '',
  buyerState = '',
  currency = 'INR',
} = {}) => {
  const safeBasePrice = Math.max(0, round2(basePrice));
  const safeDiscount = Math.min(safeBasePrice, Math.max(0, round2(discount)));
  const taxableAmount = round2(Math.max(0, safeBasePrice - safeDiscount));

  const parsedRate = Number(gstRate);
  const effectiveGstRate =
    gstApplicable && Number.isFinite(parsedRate) && parsedRate > 0
      ? Math.min(100, round2(parsedRate))
      : 0;

  let gstType = 'none';
  let cgstRate = 0;
  let cgstAmount = 0;
  let sgstRate = 0;
  let sgstAmount = 0;
  let igstRate = 0;
  let igstAmount = 0;

  if (effectiveGstRate > 0 && taxableAmount > 0) {
    const sState = normalizeState(sellerState);
    const bState = normalizeState(buyerState);

    if (sState && bState && sState !== bState) {
      gstType = 'inter_state';
      igstRate = effectiveGstRate;
      igstAmount = round2((taxableAmount * igstRate) / 100);
    } else {
      gstType = 'intra_state';
      const halfRate = round2(effectiveGstRate / 2);
      cgstRate = halfRate;
      sgstRate = halfRate;
      cgstAmount = round2((taxableAmount * halfRate) / 100);
      sgstAmount = round2((taxableAmount * halfRate) / 100);
    }
  }

  const taxAmount = round2(cgstAmount + sgstAmount + igstAmount);
  const grandTotal = round2(taxableAmount + taxAmount);

  return {
    basePrice: safeBasePrice,
    discount: safeDiscount,
    taxableAmount,
    gstApplicable: effectiveGstRate > 0,
    gstRate: effectiveGstRate,
    gstType,
    cgstRate,
    cgstAmount,
    sgstRate,
    sgstAmount,
    igstRate,
    igstAmount,
    taxAmount,
    grandTotal,
    currency: String(currency || 'INR').toUpperCase(),
  };
};

const EVENT_TYPE_DESCRIPTIONS = {
  new_subscription: 'New Subscription Activation',
  renewal: 'Subscription Renewal',
  upgrade: 'Subscription Plan Upgrade',
  downgrade: 'Subscription Plan Downgrade',
  manual_payment: 'Manual Subscription Payment',
};

export const buildSellerSnapshot = (systemSettings = null) => ({
  legalName: env.COMPANY_LEGAL_NAME || 'Craviti Technologies Private Limited',
  brandName: systemSettings?.platformName || env.COMPANY_BRAND_NAME || 'Craviti',
  address: env.COMPANY_ADDRESS || 'Dibrugarh, Assam, India',
  supportEmail: systemSettings?.supportEmail || env.COMPANY_SUPPORT_EMAIL || 'support@craviti.com',
  supportPhone: systemSettings?.supportPhone || env.COMPANY_SUPPORT_PHONE || '+91 98765 43210',
  website: systemSettings?.platformWebsite || env.COMPANY_WEBSITE || 'https://craviti.com',
  gstin: env.COMPANY_GSTIN || '',
  pan: env.COMPANY_PAN || '',
  state: env.COMPANY_STATE || 'Assam',
});

export const buildBuyerSnapshot = (restaurant = null, ownerEmail = '') => ({
  restaurantName: restaurant?.restaurantName || restaurant?.name || 'Restaurant',
  ownerName: restaurant?.ownerName || '',
  address: formatAddressParts(restaurant?.address),
  phone: restaurant?.ownerPhone || restaurant?.phone || '',
  email: ownerEmail || restaurant?.email || '',
  gstin: restaurant?.taxInfo?.gstNumber || '',
  state: restaurant?.address?.state || '',
});

/**
 * Normalizes both new snapshot-backed invoices and any pre-existing legacy PlatformInvoice documents
 * so UI previews and PDF downloads always receive a complete, consistent shape.
 */
export const normalizeSubscriptionInvoice = (inv) => {
  if (!inv) return null;
  const doc = typeof inv.toObject === 'function' ? inv.toObject() : inv;
  const populatedRest =
    doc.restaurantId && typeof doc.restaurantId === 'object' ? doc.restaurantId : null;

  const basePrice = round2(doc.pricing?.basePrice ?? doc.amount ?? doc.totalAmount ?? 0);
  const discount = round2(doc.pricing?.discount ?? doc.discountAmount ?? 0);
  const taxableAmount = round2(doc.pricing?.taxableAmount ?? doc.taxableAmount ?? Math.max(0, basePrice - discount));
  const taxAmount = round2(doc.pricing?.taxAmount ?? doc.taxAmount ?? 0);
  const grandTotal = round2(doc.pricing?.grandTotal ?? doc.totalAmount ?? taxableAmount + taxAmount);

  const hasSavedGst = typeof doc.pricing?.gstRate === 'number' && doc.pricing.gstRate > 0;
  const inferredGstRate =
    !hasSavedGst && taxAmount > 0 && taxableAmount > 0
      ? round2((taxAmount / taxableAmount) * 100)
      : 0;
  const gstRate = hasSavedGst ? doc.pricing.gstRate : inferredGstRate;
  const gstApplicable = Boolean(doc.pricing?.gstApplicable || gstRate > 0);
  const gstType = doc.pricing?.gstType && doc.pricing.gstType !== 'none'
    ? doc.pricing.gstType
    : gstApplicable
    ? 'intra_state'
    : 'none';

  const sellerDefaults = buildSellerSnapshot(null);
  const seller = {
    legalName: doc.seller?.legalName || sellerDefaults.legalName,
    brandName: doc.seller?.brandName || sellerDefaults.brandName,
    address: doc.seller?.address || sellerDefaults.address,
    supportEmail: doc.seller?.supportEmail || sellerDefaults.supportEmail,
    supportPhone: doc.seller?.supportPhone || sellerDefaults.supportPhone,
    website: doc.seller?.website || sellerDefaults.website,
    gstin: doc.seller?.gstin || sellerDefaults.gstin,
    pan: doc.seller?.pan || sellerDefaults.pan,
    state: doc.seller?.state || sellerDefaults.state,
  };

  const billedTo = {
    restaurantName: doc.billedTo?.restaurantName || populatedRest?.restaurantName || populatedRest?.name || 'Restaurant',
    ownerName: doc.billedTo?.ownerName || populatedRest?.ownerName || '',
    address: doc.billedTo?.address || formatAddressParts(populatedRest?.address) || '',
    phone: doc.billedTo?.phone || populatedRest?.ownerPhone || populatedRest?.phone || '',
    email: doc.billedTo?.email || populatedRest?.email || '',
    gstin: doc.billedTo?.gstin || populatedRest?.taxInfo?.gstNumber || '',
    state: doc.billedTo?.state || populatedRest?.address?.state || '',
  };

  const billingPeriodStart = doc.billingPeriod?.start || doc.invoiceDate || doc.createdAt;
  const billingPeriodEnd =
    doc.billingPeriod?.end ||
    new Date(new Date(billingPeriodStart).getTime() + 30 * 24 * 60 * 60 * 1000);

  return {
    _id: String(doc._id || ''),
    invoiceNumber: doc.invoiceNumber || '',
    restaurantId: populatedRest ? String(populatedRest._id) : String(doc.restaurantId || ''),
    subscriptionId: doc.subscriptionId || populatedRest?.subscription?.razorpaySubscriptionId || 'CRAVITI-PRO-DIRECT',
    plan: doc.plan || 'pro',
    planName: doc.planName || (doc.plan && doc.plan !== 'starter' ? doc.plan : 'Craviti Pro'),
    billingCycle: doc.billingCycle || 'monthly',
    durationMonths: Number(doc.durationMonths || 1),
    paymentProvider: doc.paymentProvider || 'manual',
    approvalStatus: doc.approvalStatus || 'not_required',
    approvedBy: doc.approvedBy || '',
    approvedAt: doc.approvedAt || null,
    rejectionReason: doc.rejectionReason || '',
    eventType: doc.eventType || 'new_subscription',
    description:
      doc.description ||
      `${doc.planName || 'Craviti Pro'} — ${EVENT_TYPE_DESCRIPTIONS[doc.eventType] || 'Subscription Charge'}`,
    hsnSac: doc.hsnSac || env.SUBSCRIPTION_HSN_SAC || '998314',
    status: doc.status || INVOICE_STATUS.PAID,
    currency: doc.currency || doc.pricing?.currency || 'INR',
    invoiceDate: doc.invoiceDate || doc.createdAt,
    dueDate: doc.dueDate || doc.invoiceDate || doc.createdAt,
    paidAt: doc.paidAt || null,
    billingPeriod: {
      start: billingPeriodStart,
      end: billingPeriodEnd,
    },
    paymentMethod: doc.paymentMethod || 'Online',
    transactionId: doc.transactionId || doc.razorpayPaymentId || '',
    referenceNumber: doc.referenceNumber || doc.razorpayOrderId || doc.transactionId || '',
    razorpayOrderId: doc.razorpayOrderId || '',
    razorpayPaymentId: doc.razorpayPaymentId || doc.transactionId || '',
    issuedBy: doc.issuedBy || 'system',
    notes: doc.notes || '',
    seller,
    billedTo,
    pricing: {
      basePrice,
      discount,
      taxableAmount,
      gstApplicable,
      gstRate,
      gstType,
      cgstRate: round2(doc.pricing?.cgstRate ?? (gstType === 'intra_state' ? gstRate / 2 : 0)),
      cgstAmount: round2(doc.pricing?.cgstAmount ?? (gstType === 'intra_state' ? taxAmount / 2 : 0)),
      sgstRate: round2(doc.pricing?.sgstRate ?? (gstType === 'intra_state' ? gstRate / 2 : 0)),
      sgstAmount: round2(doc.pricing?.sgstAmount ?? (gstType === 'intra_state' ? taxAmount / 2 : 0)),
      igstRate: round2(doc.pricing?.igstRate ?? (gstType === 'inter_state' ? gstRate : 0)),
      igstAmount: round2(doc.pricing?.igstAmount ?? (gstType === 'inter_state' ? taxAmount : 0)),
      taxAmount,
      grandTotal,
      currency: doc.currency || doc.pricing?.currency || 'INR',
    },
    amount: basePrice,
    discountAmount: discount,
    taxableAmount,
    taxAmount,
    totalAmount: grandTotal,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

/**
 * Generates and persists a unique, immutable Subscription Tax Invoice for Craviti -> Restaurant billing.
 */
export const createSubscriptionInvoiceService = async ({
  restaurantId,
  plan = 'pro',
  planName = 'Craviti Pro',
  billingCycle = 'monthly',
  durationMonths = 1,
  paymentProvider = 'manual',
  approvalStatus = 'not_required',
  eventType = 'new_subscription',
  subscriptionId = '',
  amount = 699,
  discount = 0,
  gstApplicable = null,
  gstRate = null,
  currency = 'INR',
  status = INVOICE_STATUS.PAID,
  paymentMethod = 'Online / UPI',
  transactionId = '',
  referenceNumber = '',
  razorpayOrderId = '',
  razorpayPaymentId = '',
  razorpaySignature = '',
  billingPeriodStart = null,
  billingPeriodEnd = null,
  invoiceDate = null,
  dueDate = null,
  paidAt = null,
  description = '',
  notes = '',
  issuedBy = 'system',
  idempotencyKey = '',
} = {}) => {
  if (!restaurantId || !mongoose.Types.ObjectId.isValid(restaurantId)) {
    const err = new Error('Valid restaurantId is required to generate a subscription invoice.');
    err.statusCode = 400;
    throw err;
  }

  // Idempotency check (prevents duplicate invoices when webhook & frontend confirm fire together)
  const cleanIdempotencyKey = String(idempotencyKey || '').trim();
  if (cleanIdempotencyKey) {
    const existing = await PlatformInvoice.findOne({ idempotencyKey: cleanIdempotencyKey }).lean();
    if (existing) {
      return normalizeSubscriptionInvoice(existing);
    }
  }

  const restId = new mongoose.Types.ObjectId(restaurantId);
  const [restaurant, ownerUser, systemSettings] = await Promise.all([
    Restaurant.findById(restId).lean(),
    RestaurantUser.findOne({ restaurantId: restId, role: 'owner', isDeleted: { $ne: true } })
      .select('email')
      .lean(),
    SystemSettings.findOne().sort({ updatedAt: -1 }).lean().catch(() => null),
  ]);

  if (!restaurant) {
    const err = new Error('Restaurant not found');
    err.statusCode = 404;
    throw err;
  }

  const seller = buildSellerSnapshot(systemSettings);
  const billedTo = buildBuyerSnapshot(restaurant, ownerUser?.email || restaurant.email || '');

  const effectiveGstApplicable =
    typeof gstApplicable === 'boolean'
      ? gstApplicable
      : Boolean(env.SUBSCRIPTION_GST_APPLICABLE && Number(env.SUBSCRIPTION_GST_RATE) > 0);
  const effectiveGstRate =
    gstRate !== null && gstRate !== undefined && gstRate !== ''
      ? Number(gstRate)
      : Number(env.SUBSCRIPTION_GST_RATE || 0);

  const pricing = calculateSubscriptionInvoiceTotals({
    basePrice: amount,
    discount,
    gstApplicable: effectiveGstApplicable,
    gstRate: effectiveGstRate,
    sellerState: seller.state,
    buyerState: billedTo.state,
    currency,
  });

  const now = invoiceDate ? new Date(invoiceDate) : new Date();
  const periodStart = billingPeriodStart ? new Date(billingPeriodStart) : now;
  const defaultDays = billingCycle === 'yearly' ? 365 : 30;
  const periodEnd = billingPeriodEnd
    ? new Date(billingPeriodEnd)
    : new Date(periodStart.getTime() + defaultDays * 24 * 60 * 60 * 1000);
  const resolvedPaidAt =
    status === INVOICE_STATUS.PAID ? (paidAt ? new Date(paidAt) : now) : paidAt ? new Date(paidAt) : null;
  const resolvedDueDate = dueDate ? new Date(dueDate) : periodStart;

  const resolvedSubscriptionId =
    subscriptionId ||
    restaurant.subscription?.razorpaySubscriptionId ||
    'CRAVITI-PRO-DIRECT';
  const resolvedEventLabel = EVENT_TYPE_DESCRIPTIONS[eventType] || 'Subscription Charge';
  const resolvedDescription =
    description || `${planName} (${billingCycle}) — ${resolvedEventLabel}`;

  const year = now.getFullYear();

  // Retry on extremely unlikely duplicate invoiceNumber collision (e.g. legacy seeded docs)
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const invoiceNumber = await getNextSubscriptionInvoiceNumber(year);
    try {
      const created = await PlatformInvoice.create({
        invoiceNumber,
        ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
        restaurantId: restId,
        subscriptionId: resolvedSubscriptionId,
        plan,
        planName,
        billingCycle,
        durationMonths: Math.max(1, parseInt(durationMonths, 10) || 1),
        paymentProvider: paymentProvider || 'manual',
        approvalStatus: approvalStatus || 'not_required',
        eventType,
        description: resolvedDescription,
        hsnSac: env.SUBSCRIPTION_HSN_SAC || '998314',
        amount: pricing.basePrice,
        discountAmount: pricing.discount,
        taxableAmount: pricing.taxableAmount,
        taxAmount: pricing.taxAmount,
        totalAmount: pricing.grandTotal,
        currency: pricing.currency,
        status: Object.values(INVOICE_STATUS).includes(status) ? status : INVOICE_STATUS.PAID,
        paymentMethod: paymentMethod || 'Online / UPI',
        transactionId: transactionId || razorpayPaymentId || '',
        referenceNumber: referenceNumber || razorpayOrderId || transactionId || '',
        razorpayOrderId: razorpayOrderId || '',
        razorpayPaymentId: razorpayPaymentId || '',
        razorpaySignature: razorpaySignature || '',
        billingPeriod: { start: periodStart, end: periodEnd },
        invoiceDate: now,
        dueDate: resolvedDueDate,
        paidAt: resolvedPaidAt,
        seller,
        billedTo,
        pricing,
        issuedBy: issuedBy || 'system',
        notes: notes || '',
      });

      return normalizeSubscriptionInvoice(created);
    } catch (err) {
      if (err?.code === 11000) {
        if (cleanIdempotencyKey && err.keyPattern?.idempotencyKey) {
          const existing = await PlatformInvoice.findOne({ idempotencyKey: cleanIdempotencyKey }).lean();
          if (existing) return normalizeSubscriptionInvoice(existing);
        }
        if (attempt < 2 && err.keyPattern?.invoiceNumber) {
          continue;
        }
      }
      throw err;
    }
  }

  throw new Error('Failed to allocate a unique subscription invoice number.');
};

const buildInvoiceFilterQuery = ({
  restaurantId = null,
  status = 'all',
  plan = 'all',
  eventType = 'all',
  search = '',
  from = null,
  to = null,
  startDate = null,
  endDate = null,
} = {}) => {
  const query = {};

  if (restaurantId && restaurantId !== 'all' && mongoose.Types.ObjectId.isValid(restaurantId)) {
    query.restaurantId = new mongoose.Types.ObjectId(restaurantId);
  }

  if (status && status !== 'all') {
    query.status = status;
  }

  if (plan && plan !== 'all') {
    query.$or = [
      { planName: { $regex: String(plan).trim(), $options: 'i' } },
      { plan: { $regex: String(plan).trim(), $options: 'i' } },
    ];
  }

  if (eventType && eventType !== 'all') {
    query.eventType = eventType;
  }

  const effectiveFrom = from || startDate;
  const effectiveTo = to || endDate;
  if (effectiveFrom || effectiveTo) {
    const dateRange = {};
    if (effectiveFrom) {
      const start = new Date(effectiveFrom);
      if (!Number.isNaN(start.getTime())) {
        start.setHours(0, 0, 0, 0);
        dateRange.$gte = start;
      }
    }
    if (effectiveTo) {
      const end = new Date(effectiveTo);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        dateRange.$lte = end;
      }
    }
    if (Object.keys(dateRange).length > 0) {
      query.createdAt = dateRange;
    }
  }

  if (search && String(search).trim()) {
    const s = String(search).trim();
    const rx = { $regex: s, $options: 'i' };
    const searchClauses = [
      { invoiceNumber: rx },
      { transactionId: rx },
      { referenceNumber: rx },
      { subscriptionId: rx },
      { 'billedTo.restaurantName': rx },
      { 'billedTo.ownerName': rx },
      { 'billedTo.email': rx },
      { planName: rx },
    ];
    if (query.$or) {
      query.$and = [{ $or: query.$or }, { $or: searchClauses }];
      delete query.$or;
    } else {
      query.$or = searchClauses;
    }
  }

  return query;
};

/**
 * Restaurant-scoped invoice list
 */
export const listRestaurantSubscriptionInvoicesService = async (restaurantId, params = {}) => {
  const restId = new mongoose.Types.ObjectId(restaurantId);
  const query = buildInvoiceFilterQuery({ ...params, restaurantId: restId });

  const pageNum = Math.max(1, Number(params.page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(params.limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [invoices, total, summaryAgg] = await Promise.all([
    PlatformInvoice.find(query)
      .sort({ invoiceDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    PlatformInvoice.countDocuments(query),
    PlatformInvoice.aggregate([
      { $match: { restaurantId: restId } },
      {
        $group: {
          _id: null,
          totalInvoices: { $sum: 1 },
          totalPaidAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$totalAmount', 0] },
          },
          totalTaxAmount: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$taxAmount', 0] },
          },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || {
    totalInvoices: 0,
    totalPaidAmount: 0,
    totalTaxAmount: 0,
  };

  return {
    invoices: invoices.map(normalizeSubscriptionInvoice),
    summary: {
      totalInvoices: summary.totalInvoices || 0,
      totalPaidAmount: round2(summary.totalPaidAmount || 0),
      totalTaxAmount: round2(summary.totalTaxAmount || 0),
    },
    pagination: {
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum) || 1,
      limit: limitNum,
    },
  };
};

export const getRestaurantSubscriptionInvoiceByIdService = async (restaurantId, invoiceId) => {
  if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
    const err = new Error('Invalid invoice ID');
    err.statusCode = 400;
    throw err;
  }

  const invoice = await PlatformInvoice.findOne({
    _id: new mongoose.Types.ObjectId(invoiceId),
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  }).lean();

  if (!invoice) {
    const err = new Error('Subscription invoice not found');
    err.statusCode = 404;
    throw err;
  }

  return normalizeSubscriptionInvoice(invoice);
};

/**
 * Admin platform-wide invoice list with search & filters
 */
export const listAdminSubscriptionInvoicesService = async (params = {}) => {
  const query = buildInvoiceFilterQuery(params);

  const pageNum = Math.max(1, Number(params.page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(params.limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [invoices, total, summaryAgg] = await Promise.all([
    PlatformInvoice.find(query)
      .populate('restaurantId', 'restaurantName slug ownerName ownerPhone address taxInfo subscription')
      .sort({ invoiceDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    PlatformInvoice.countDocuments(query),
    PlatformInvoice.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          totalInvoices: { $sum: 1 },
          totalRevenue: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$totalAmount', 0] },
          },
          totalTaxCollected: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$taxAmount', 0] },
          },
          paidCount: {
            $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] },
          },
          pendingCount: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || {
    totalInvoices: 0,
    totalRevenue: 0,
    totalTaxCollected: 0,
    paidCount: 0,
    pendingCount: 0,
  };

  return {
    invoices: invoices.map(normalizeSubscriptionInvoice),
    summary: {
      totalInvoices: summary.totalInvoices || 0,
      totalRevenue: round2(summary.totalRevenue || 0),
      totalTaxCollected: round2(summary.totalTaxCollected || 0),
      paidCount: summary.paidCount || 0,
      pendingCount: summary.pendingCount || 0,
    },
    pagination: {
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum) || 1,
      limit: limitNum,
    },
  };
};

export const getAdminSubscriptionInvoiceByIdService = async (invoiceId) => {
  if (!invoiceId || !mongoose.Types.ObjectId.isValid(invoiceId)) {
    const err = new Error('Invalid invoice ID');
    err.statusCode = 400;
    throw err;
  }

  const invoice = await PlatformInvoice.findById(invoiceId)
    .populate('restaurantId', 'restaurantName slug ownerName ownerPhone address taxInfo subscription')
    .lean();

  if (!invoice) {
    const err = new Error('Subscription invoice not found');
    err.statusCode = 404;
    throw err;
  }

  return normalizeSubscriptionInvoice(invoice);
};
