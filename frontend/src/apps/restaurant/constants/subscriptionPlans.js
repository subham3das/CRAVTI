/**
 * Frontend mirror of Subscription Plans & Billing Cycles for instant live preview.
 * Authoritative totals, discounts, GST, and expiry dates are ALWAYS recalculated on the backend.
 */

export const SUBSCRIPTION_PLAN_CATALOG = {
  pro: {
    id: 'pro',
    name: 'Craviti Pro',
    tagline: 'Everything you need to run a modern, fast restaurant.',
    baseMonthlyPrice: 799,
    currency: 'INR',
    features: [
      'Unlimited Orders',
      'Unlimited QR Tables',
      'Digital Menu Management',
      'Manual POS Billing',
      'Kitchen Order Display',
      'Analytics & Reports',
      'Cloud Sync',
      'GST-Ready Billing & Invoices',
      'Priority Support',
    ],
  },
};

export const BILLING_CYCLES = [
  {
    key: 'monthly',
    label: 'Monthly',
    subtitle: 'Pay monthly',
    months: 1,
    basePrice: 799,
    discount: 0,
    payableAmount: 799,
    badge: null,
    highlight: null,
  },
  {
    key: 'quarterly',
    label: '3 Months',
    subtitle: 'No Discount',
    months: 3,
    basePrice: 2397,
    discount: 0,
    payableAmount: 2397,
    badge: null,
    highlight: null,
  },
  {
    key: 'half_yearly',
    label: '6 Months',
    subtitle: 'Save ₹300',
    months: 6,
    basePrice: 4794,
    discount: 300,
    payableAmount: 4494,
    badge: null,
    highlight: 'save',
  },
  {
    key: 'yearly',
    label: '12 Months',
    subtitle: 'Save ₹589',
    months: 12,
    basePrice: 9588,
    discount: 589,
    payableAmount: 8999,
    badge: 'MOST POPULAR',
    highlight: 'popular',
  },
  {
    key: 'triennial',
    label: '36 Months',
    subtitle: 'Save ₹4,765',
    months: 36,
    basePrice: 28764,
    discount: 4765,
    payableAmount: 23999,
    badge: 'BEST VALUE',
    highlight: 'best_value',
  },
];

export const PAYMENT_METHODS = [
  {
    id: 'razorpay_online',
    label: 'Online Payment (UPI, Card, Netbanking)',
    description: 'Pay securely online for instant subscription activation and invoice.',
    provider: 'razorpay',
    enabled: true,
  },
  {
    id: 'manual_upi',
    label: 'Manual Transfer (Admin Verification)',
    description: 'Submit a payment request and get activated after admin confirmation.',
    provider: 'manual',
    enabled: true,
  },
];

export const addCalendarMonths = (startDate, months = 1) => {
  const start = startDate instanceof Date ? new Date(startDate.getTime()) : new Date(startDate);
  const safeMonths = Math.max(1, parseInt(months, 10) || 1);
  const targetDay = start.getDate();
  const result = new Date(start.getTime());
  result.setDate(1);
  result.setMonth(result.getMonth() + safeMonths);
  const daysInTargetMonth = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(targetDay, daysInTargetMonth));
  return result;
};

export const calculateCheckoutPreview = ({
  cycleKey = 'yearly',
  gstApplicable = false,
  gstRate = 0,
  startDate = new Date(),
} = {}) => {
  const cycle = BILLING_CYCLES.find((c) => c.key === cycleKey) || BILLING_CYCLES[3];
  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

  const subtotal = round2(cycle.basePrice);
  const discount = round2(cycle.discount);
  const taxableAmount = round2(Math.max(0, subtotal - discount));
  const rate = gstApplicable && Number(gstRate) > 0 ? round2(gstRate) : 0;
  const gstAmount = rate > 0 ? round2((taxableAmount * rate) / 100) : 0;
  const grandTotal = round2(taxableAmount + gstAmount);
  const perMonthEffective = Math.round(taxableAmount / cycle.months);
  const periodStart = new Date(startDate);
  const periodEnd = addCalendarMonths(periodStart, cycle.months);

  return {
    cycle,
    subtotal,
    discount,
    taxableAmount,
    gstApplicable: rate > 0,
    gstRate: rate,
    gstAmount,
    grandTotal,
    perMonthEffective,
    periodStart,
    periodEnd,
  };
};
