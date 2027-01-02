import { PlatformInvoice } from '../models/PlatformInvoice.js';
import { Order } from '../models/Order.js';

const getDateRange = (timeframe = 'monthly', customStart = null, customEnd = null) => {
  if (customStart && customEnd) {
    return { start: new Date(customStart), end: new Date(customEnd) };
  }

  const now = new Date();
  const end = new Date(now);
  let start = new Date(now);

  switch (timeframe) {
    case 'daily':
      start.setHours(0, 0, 0, 0);
      break;
    case 'weekly':
      start.setDate(now.getDate() - 7);
      break;
    case 'yearly':
      start.setFullYear(now.getFullYear() - 1);
      break;
    case 'monthly':
    default:
      start.setMonth(now.getMonth() - 1);
      break;
  }

  return { start, end };
};

/**
 * Generate Subscription Report
 */
export const generateSubscriptionReport = async ({
  timeframe = 'monthly',
  startDate = null,
  endDate = null,
}) => {
  const { start, end } = getDateRange(timeframe, startDate, endDate);

  const invoices = await PlatformInvoice.find({
    createdAt: { $gte: start, $lte: end },
  })
    .populate('restaurantId', 'name restaurantName email')
    .sort({ createdAt: -1 })
    .lean();

  const totalRevenue = invoices.reduce((sum, inv) => sum + (inv.totalAmount || 0), 0);

  return {
    reportType: 'subscription',
    timeframe,
    startDate: start,
    endDate: end,
    totalRevenue,
    totalInvoices: invoices.length,
    records: invoices.map((inv) => ({
      invoiceNumber: inv.invoiceNumber,
      restaurant: inv.restaurantId?.restaurantName || inv.restaurantId?.name || 'Unknown',
      planName: inv.planName,
      amount: inv.totalAmount,
      status: inv.status,
      paymentMethod: inv.paymentMethod,
      transactionId: inv.transactionId || '--',
      date: inv.invoiceDate || inv.createdAt,
    })),
  };
};

/**
 * Generate GST & Order Taxes Report directly from Orders
 */
export const generateTaxAndFeesReport = async ({
  reportType = 'gst',
  timeframe = 'monthly',
  startDate = null,
  endDate = null,
}) => {
  const { start, end } = getDateRange(timeframe, startDate, endDate);

  const orders = await Order.find({
    isDeleted: { $ne: true },
    status: 'completed',
    createdAt: { $gte: start, $lte: end },
  })
    .populate('restaurantId', 'restaurantName')
    .sort({ createdAt: -1 })
    .lean();

  let totalTax = 0;
  let totalServiceCharge = 0;

  const records = orders.map((o) => {
    const gstAmount = Number(o.gstAmount ?? o.tax ?? 0);
    const serviceCharge = Number(o.serviceChargeAmount ?? o.serviceCharge ?? 0);
    totalTax += gstAmount;
    totalServiceCharge += serviceCharge;
    return {
      orderNumber: o.orderNumber,
      restaurant: o.restaurantId?.restaurantName || 'Unknown',
      subtotal: Number(o.subtotal || 0),
      discount: Number(o.discount || 0),
      serviceCharge,
      gst: gstAmount,
      grandTotal: Number(o.grandTotal || 0),
      paymentMethod: o.paymentMethod || 'cash',
      date: o.createdAt,
    };
  });

  return {
    reportType,
    timeframe,
    startDate: start,
    endDate: end,
    totalTax,
    totalServiceCharge,
    records,
  };
};

/**
 * Convert tabular records to CSV format
 */
export const convertReportToCSV = (records = [], fields = []) => {
  if (!records.length) return '';

  const headers = fields.length ? fields : Object.keys(records[0]);
  const rows = records.map((rec) => {
    return headers
      .map((h) => {
        let val = rec[h];
        if (val === undefined || val === null) val = '';
        if (val instanceof Date) val = val.toISOString().split('T')[0];
        const str = String(val).replace(/"/g, '""');
        return `"${str}"`;
      })
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};
