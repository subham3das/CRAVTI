/**
 * Single Source of Truth for ALL Craviti bill, discount, service charge, and GST calculations.
 *
 * Canonical Calculation Order:
 *   1. subtotal
 *   2. discount (item discounts + bill-level discount, capped at subtotal)
 *   3. service charge (percentage on post-discount amount, or fixed amount)
 *   4. GST (percentage on post-discount amount + service charge)
 *   5. grandTotal (+ packagingCharge if applicable)
 *
 * Frontends must NEVER perform tax/charge calculations — always use values returned by this module.
 */

export const round2 = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

/**
 * Validates tax and service charge settings input.
 * Throws an Error with statusCode = 400 when invalid.
 */
export const validateTaxSettings = (data = {}) => {
  const {
    gstPercentage,
    serviceChargeType,
    serviceChargeValue,
  } = data;

  if (gstPercentage !== undefined) {
    if (gstPercentage === '' || gstPercentage === null) {
      const err = new Error('GST percentage must be a number between 0 and 100');
      err.statusCode = 400;
      throw err;
    }
    const gstNum = Number(gstPercentage);
    if (!Number.isFinite(gstNum) || gstNum < 0 || gstNum > 100) {
      const err = new Error('GST percentage must be between 0 and 100');
      err.statusCode = 400;
      throw err;
    }
  }

  if (serviceChargeType !== undefined && !['percentage', 'flat'].includes(serviceChargeType)) {
    const err = new Error('Service charge type must be either percentage or flat');
    err.statusCode = 400;
    throw err;
  }

  if (serviceChargeValue !== undefined) {
    if (serviceChargeValue === '' || serviceChargeValue === null) {
      const err = new Error('Service charge value must be a valid number');
      err.statusCode = 400;
      throw err;
    }
    const scNum = Number(serviceChargeValue);
    if (!Number.isFinite(scNum) || scNum < 0) {
      const err = new Error('Service charge value cannot be negative');
      err.statusCode = 400;
      throw err;
    }
    const effectiveType = serviceChargeType === 'flat' ? 'flat' : 'percentage';
    if (effectiveType === 'percentage' && scNum > 100) {
      const err = new Error('Service charge percentage cannot exceed 100%');
      err.statusCode = 400;
      throw err;
    }
  }
};

/**
 * Normalizes GST and Service Charge configuration from RestaurantSettings.
 * Properly preserves 0 values (never falls back with `|| 5`).
 */
export const normalizeTaxConfig = (settings = {}) => {
  const gstEnabled = settings?.gstEnabled !== false;
  const rawGst = settings?.gstPercentage;
  const parsedGst =
    rawGst !== undefined && rawGst !== null && rawGst !== '' && Number.isFinite(Number(rawGst))
      ? Number(rawGst)
      : 5;
  const gstPercentage = gstEnabled ? Math.min(100, Math.max(0, round2(parsedGst))) : 0;

  const serviceChargeEnabled = Boolean(settings?.serviceChargeEnabled);
  const serviceChargeType = settings?.serviceChargeType === 'flat' ? 'flat' : 'percentage';
  const rawSc = settings?.serviceChargeValue;
  const parsedSc =
    rawSc !== undefined && rawSc !== null && rawSc !== '' && Number.isFinite(Number(rawSc))
      ? Number(rawSc)
      : 0;
  const serviceChargeValue = Math.max(
    0,
    serviceChargeType === 'percentage' ? Math.min(100, round2(parsedSc)) : round2(parsedSc)
  );

  return {
    gstEnabled,
    gstPercentage,
    serviceChargeEnabled,
    serviceChargeType,
    serviceChargeValue,
  };
};

/**
 * Canonical bill calculator shared by QR orders, manual billing, order edits,
 * discounts, payment prepay, and preview endpoints.
 */
export const calculateBillTotals = ({
  items = [],
  billDiscount = { type: 'none', value: 0 },
  settings = {},
  packagingCharge = 0,
} = {}) => {
  let subtotal = 0;
  let itemDiscounts = 0;

  for (const item of items || []) {
    const qty = Math.max(1, parseInt(item?.quantity, 10) || 1);
    const orig = Number(item?.originalPrice ?? item?.sellingPrice ?? item?.price ?? 0);
    const sell = Number(item?.sellingPrice ?? item?.price ?? orig);
    const safeOrig = Number.isFinite(orig) ? Math.max(0, orig) : 0;
    const safeSell = Number.isFinite(sell) ? Math.max(0, sell) : safeOrig;

    subtotal += safeOrig * qty;
    itemDiscounts += Math.max(0, (safeOrig - safeSell) * qty);
  }

  subtotal = round2(subtotal);
  itemDiscounts = round2(itemDiscounts);
  const afterItemSubtotal = Math.max(0, round2(subtotal - itemDiscounts));

  // Step 2: Bill-level discount
  const bDiscType = ['percentage', 'flat'].includes(billDiscount?.type)
    ? billDiscount.type
    : 'none';
  const rawDiscVal = Math.max(0, Number(billDiscount?.value) || 0);
  let billDiscountAmount = 0;

  if (bDiscType === 'percentage') {
    billDiscountAmount = round2(afterItemSubtotal * (Math.min(100, rawDiscVal) / 100));
  } else if (bDiscType === 'flat') {
    billDiscountAmount = Math.min(afterItemSubtotal, round2(rawDiscVal));
  }

  const totalDiscount = Math.min(subtotal, round2(itemDiscounts + billDiscountAmount));
  const afterDiscount = Math.max(0, round2(subtotal - totalDiscount));

  // Normalize settings
  const taxCfg = normalizeTaxConfig(settings);

  // Step 3: Service Charge (0 if disabled)
  let serviceChargeAmount = 0;
  if (taxCfg.serviceChargeEnabled) {
    if (taxCfg.serviceChargeType === 'percentage') {
      serviceChargeAmount = round2(afterDiscount * (taxCfg.serviceChargeValue / 100));
    } else {
      serviceChargeAmount = round2(taxCfg.serviceChargeValue);
    }
  }

  // Step 4: GST (calculated on post-discount subtotal + service charge; 0 if disabled)
  const taxableAmount = round2(afterDiscount + serviceChargeAmount);
  const gstAmount =
    taxCfg.gstEnabled && taxCfg.gstPercentage > 0
      ? round2(taxableAmount * (taxCfg.gstPercentage / 100))
      : 0;

  // Step 5: Grand Total
  const safePackaging = Math.max(0, round2(packagingCharge));
  const grandTotal = round2(afterDiscount + serviceChargeAmount + gstAmount + safePackaging);

  return {
    subtotal,
    itemDiscounts,
    billDiscount: {
      type: bDiscType,
      value: bDiscType === 'none' ? 0 : rawDiscVal,
      amount: billDiscountAmount,
    },
    billDiscountAmount,
    discount: totalDiscount,
    totalDiscount,
    afterDiscount,
    taxableAmount,
    gstEnabled: taxCfg.gstEnabled,
    gstPercentage: taxCfg.gstPercentage,
    gstAmount,
    tax: gstAmount,
    serviceChargeEnabled: taxCfg.serviceChargeEnabled,
    serviceChargeType: taxCfg.serviceChargeType,
    serviceChargeValue: taxCfg.serviceChargeValue,
    serviceChargeAmount,
    serviceCharge: serviceChargeAmount,
    packagingCharge: safePackaging,
    grandTotal,
  };
};

/**
 * Extracts immutable snapshot fields to persist inside Order documents so future
 * settings changes never retroactively alter historical orders.
 */
export const buildOrderTaxSnapshot = (totals) => ({
  subtotal: totals.subtotal,
  discount: totals.discount,
  tax: totals.gstAmount,
  gstEnabled: totals.gstEnabled,
  gstPercentage: totals.gstPercentage,
  gstAmount: totals.gstAmount,
  serviceCharge: totals.serviceChargeAmount,
  serviceChargeEnabled: totals.serviceChargeEnabled,
  serviceChargeType: totals.serviceChargeType,
  serviceChargeValue: totals.serviceChargeValue,
  serviceChargeAmount: totals.serviceChargeAmount,
  grandTotal: totals.grandTotal,
});
