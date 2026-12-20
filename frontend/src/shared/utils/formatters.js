/**
 * Safe Number Formatter (Standard 3)
 * Guarantees NaN never reaches the UI.
 */
export const safeNumber = (val, fallback = 0) => {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
};

/**
 * Currency Formatter (INR)
 */
export const formatCurrency = (amount) => {
  const safeVal = safeNumber(amount, 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safeVal);
};

/**
 * Percentage Formatter
 */
export const formatPercentage = (val) => {
  const safeVal = safeNumber(val, 0);
  return `${safeVal.toFixed(safeVal % 1 === 0 ? 0 : 1)}%`;
};

/**
 * Safe Date Validator (Standard 4)
 * Returns valid Date object or null if invalid
 */
const getValidDate = (dateVal) => {
  if (!dateVal) return null;
  const date = new Date(dateVal);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Safe Date Formatter
 * Returns '--' when date is invalid or missing.
 * e.g. "01 Dec 2026"
 */
export const formatDate = (dateStr) => {
  const date = getValidDate(dateStr);
  if (!date) return '--';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Safe Time Formatter
 * Returns '--' when date is invalid or missing.
 */
export const formatTime = (dateStr) => {
  const date = getValidDate(dateStr);
  if (!date) return '--';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

/**
 * Safe Full DateTime Formatter (Canonical Subscription & System Date Standard)
 * Returns '--' when date is invalid or missing.
 * e.g. "01 Dec 2026, 10:30 AM"
 */
export const formatDateTime = (dateStr) => {
  const date = getValidDate(dateStr);
  if (!date) return '--';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export const formatSubscriptionDate = (dateStr) => {
  return formatDateTime(dateStr);
};
