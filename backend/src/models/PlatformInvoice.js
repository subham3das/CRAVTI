import mongoose from 'mongoose';
import { INVOICE_STATUS } from '../constants/adminConstants.js';

const sellerSnapshotSchema = new mongoose.Schema(
  {
    legalName: { type: String, default: 'Craviti Technologies Private Limited' },
    brandName: { type: String, default: 'Craviti' },
    address: { type: String, default: '' },
    supportEmail: { type: String, default: 'support@craviti.com' },
    supportPhone: { type: String, default: '' },
    website: { type: String, default: 'https://craviti.com' },
    gstin: { type: String, default: '' },
    pan: { type: String, default: '' },
    state: { type: String, default: '' },
  },
  { _id: false }
);

const billedToSnapshotSchema = new mongoose.Schema(
  {
    restaurantName: { type: String, default: '' },
    ownerName: { type: String, default: '' },
    address: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    gstin: { type: String, default: '' },
    state: { type: String, default: '' },
  },
  { _id: false }
);

const pricingBreakdownSchema = new mongoose.Schema(
  {
    basePrice: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    taxableAmount: { type: Number, default: 0 },
    gstApplicable: { type: Boolean, default: false },
    gstRate: { type: Number, default: 0 },
    gstType: {
      type: String,
      enum: ['none', 'intra_state', 'inter_state'],
      default: 'none',
    },
    cgstRate: { type: Number, default: 0 },
    cgstAmount: { type: Number, default: 0 },
    sgstRate: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstRate: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' },
  },
  { _id: false }
);

const platformInvoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    subscriptionId: {
      type: String,
      default: '',
      index: true,
    },
    plan: {
      type: String,
      default: 'pro',
    },
    planName: {
      type: String,
      default: 'Craviti Pro',
      index: true,
    },
    billingCycle: {
      type: String,
      enum: ['monthly', 'quarterly', 'half_yearly', 'yearly', 'triennial', 'custom'],
      default: 'monthly',
    },
    durationMonths: {
      type: Number,
      default: 1,
      min: 1,
    },
    paymentProvider: {
      type: String,
      default: 'manual',
    },
    approvalStatus: {
      type: String,
      enum: ['not_required', 'pending_approval', 'approved', 'rejected'],
      default: 'not_required',
      index: true,
    },
    approvedBy: {
      type: String,
      default: '',
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    eventType: {
      type: String,
      enum: ['new_subscription', 'renewal', 'upgrade', 'downgrade', 'manual_payment'],
      default: 'new_subscription',
      index: true,
    },
    description: {
      type: String,
      default: '',
    },
    hsnSac: {
      type: String,
      default: '998314',
    },
    // Top-level monetary fields preserved for backward compatibility with existing reports/aggregations
    amount: {
      type: Number,
      required: true,
      default: 0,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    taxableAmount: {
      type: Number,
      default: 0,
    },
    taxAmount: {
      type: Number,
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: true,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    status: {
      type: String,
      enum: Object.values(INVOICE_STATUS),
      default: INVOICE_STATUS.PAID,
      index: true,
    },
    paymentMethod: {
      type: String,
      default: 'UPI / Online',
    },
    transactionId: {
      type: String,
      default: '',
    },
    referenceNumber: {
      type: String,
      default: '',
    },
    // Subscription-only payment gateway references (never used for customer orders)
    razorpayOrderId: {
      type: String,
      default: '',
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      default: '',
      index: true,
    },
    razorpaySignature: {
      type: String,
      default: '',
      select: false,
    },
    billingPeriod: {
      start: { type: Date, default: Date.now },
      end: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
    },
    invoiceDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    dueDate: {
      type: Date,
      default: Date.now,
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    // Immutable legal/tax snapshots captured at issue time
    seller: {
      type: sellerSnapshotSchema,
      default: () => ({}),
    },
    billedTo: {
      type: billedToSnapshotSchema,
      default: () => ({}),
    },
    pricing: {
      type: pricingBreakdownSchema,
      default: () => ({}),
    },
    issuedBy: {
      type: String,
      default: 'system',
    },
    invoicePdfUrl: {
      type: String,
      default: '',
    },
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

platformInvoiceSchema.index({ restaurantId: 1, invoiceDate: -1 });
platformInvoiceSchema.index({ status: 1, invoiceDate: -1 });

// Protect issued historical subscription invoices from silent mutation of financial snapshots
const IMMUTABLE_FIELDS = [
  'invoiceNumber',
  'restaurantId',
  'amount',
  'discountAmount',
  'taxableAmount',
  'taxAmount',
  'totalAmount',
  'currency',
  'seller',
  'billedTo',
  'pricing',
  'billingPeriod',
  'invoiceDate',
  'planName',
  'billingCycle',
  'hsnSac',
];

platformInvoiceSchema.pre('save', function protectSnapshot(next) {
  if (!this.isNew) {
    for (const field of IMMUTABLE_FIELDS) {
      if (this.isModified(field)) {
        const err = new Error(`Historical subscription invoice field "${field}" is immutable.`);
        err.statusCode = 409;
        return next(err);
      }
    }
  }
  return next();
});

export const PlatformInvoice = mongoose.model('PlatformInvoice', platformInvoiceSchema);

