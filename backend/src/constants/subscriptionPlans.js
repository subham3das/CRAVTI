/**
 * Centralized Subscription Plans & Billing Cycle Configuration.
 * Single source of truth for backend pricing, discounts, GST, and expiry calculation.
 * Future-ready for multiple plans, enterprise tiers, promo codes, and payment providers.
 */

export const SUBSCRIPTION_PLAN_CATALOG = Object.freeze({
  pro: Object.freeze({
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
  }),
});

export const BILLING_CYCLES = Object.freeze([
  Object.freeze({
    key: 'monthly',
    label: 'Monthly',
    subtitle: 'Pay monthly',
    months: 1,
    basePrice: 799,
    discount: 0,
    payableAmount: 799,
    badge: null,
    highlight: null,
  }),
  Object.freeze({
    key: 'quarterly',
    label: '3 Months',
    subtitle: 'No Discount',
    months: 3,
    basePrice: 2397,
    discount: 0,
    payableAmount: 2397,
    badge: null,
    highlight: null,
  }),
  Object.freeze({
    key: 'half_yearly',
    label: '6 Months',
    subtitle: 'Save ₹300',
    months: 6,
    basePrice: 4794,
    discount: 300,
    payableAmount: 4494,
    badge: null,
    highlight: 'save',
  }),
  Object.freeze({
    key: 'yearly',
    label: '12 Months',
    subtitle: 'Save ₹589',
    months: 12,
    basePrice: 9588,
    discount: 589,
    payableAmount: 8999,
    badge: 'MOST POPULAR',
    highlight: 'popular',
  }),
  Object.freeze({
    key: 'triennial',
    label: '36 Months',
    subtitle: 'Save ₹4,765',
    months: 36,
    basePrice: 28764,
    discount: 4765,
    payableAmount: 23999,
    badge: 'BEST VALUE',
    highlight: 'best_value',
  }),
]);

export const PAYMENT_PROVIDERS = Object.freeze({
  MANUAL: 'manual',
  // Future-ready slots (enable when configured):
  // GATEWAY: 'payment_gateway',
});

export const getPlanById = (planId = 'pro') => {
  const key = String(planId || 'pro').trim().toLowerCase();
  return SUBSCRIPTION_PLAN_CATALOG[key] || SUBSCRIPTION_PLAN_CATALOG.pro;
};

export const getBillingCycleByKey = (cycleKey = 'yearly') => {
  const key = String(cycleKey || 'yearly').trim().toLowerCase();
  return BILLING_CYCLES.find((c) => c.key === key) || BILLING_CYCLES.find((c) => c.key === 'monthly');
};

/**
 * Adds exact calendar months safely (handles month-end overflow, e.g. Jan 31 + 1 month -> Feb 28).
 */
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

/**
 * Resolves the start date for a renewal/purchase period:
 * If the restaurant currently has an active subscription ending in the future,
 * extend from that expiry date so zero paid days are lost. Otherwise start now.
 */
export const resolveSubscriptionPeriodDates = (restaurant, months = 1, now = new Date()) => {
  const currentSub = restaurant?.subscription || {};
  const existingEndRaw = currentSub.subscriptionEndDate || currentSub.subscriptionEnd || null;
  const existingEnd = existingEndRaw ? new Date(existingEndRaw) : null;
  const isCurrentlyActive =
    currentSub.status === 'active' &&
    existingEnd &&
    !Number.isNaN(existingEnd.getTime()) &&
    existingEnd > now;

  const periodStart = isCurrentlyActive ? existingEnd : new Date(now.getTime());
  const periodEnd = addCalendarMonths(periodStart, months);

  return {
    periodStart,
    periodEnd,
    isExtension: Boolean(isCurrentlyActive),
  };
};
