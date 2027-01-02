import { useEffect } from 'react';
import { FiDownload, FiPrinter, FiX, FiCheckCircle, FiClock, FiAlertCircle } from 'react-icons/fi';
import {
  downloadSubscriptionInvoicePdf,
  printSubscriptionInvoicePdf,
} from '../utils/subscriptionInvoicePdf';

const formatMoney = (value, currency = 'INR') => {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: String(currency || 'INR').toUpperCase(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
};

const formatDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const EVENT_LABELS = {
  new_subscription: 'New Subscription',
  renewal: 'Subscription Renewal',
  upgrade: 'Plan Upgrade',
  downgrade: 'Plan Downgrade',
  manual_payment: 'Manual Payment',
};

const STATUS_BADGE = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  refunded: 'bg-purple-50 text-purple-700 border-purple-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
};

/**
 * Shared A4 Subscription Tax Invoice preview modal for both Restaurant Panel and Admin Panel.
 * Uses the exact same invoice snapshot that powers downloadable/printable PDFs.
 */
export const SubscriptionInvoiceModal = ({ invoice, isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !invoice) return null;

  const seller = invoice.seller || {};
  const billedTo = invoice.billedTo || {};
  const pricing = invoice.pricing || {};
  const currency = invoice.currency || pricing.currency || 'INR';
  const basePrice = pricing.basePrice ?? invoice.amount ?? 0;
  const discount = pricing.discount ?? invoice.discountAmount ?? 0;
  const taxableAmount = pricing.taxableAmount ?? invoice.taxableAmount ?? Math.max(0, basePrice - discount);
  const gstApplicable = Boolean(pricing.gstApplicable && pricing.gstRate > 0);
  const gstType = pricing.gstType || 'none';
  const grandTotal = pricing.grandTotal ?? invoice.totalAmount ?? taxableAmount;
  const statusKey = String(invoice.status || 'paid').toLowerCase();

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Subscription Invoice ${invoice.invoiceNumber}`}
    >
      <div
        className="w-full max-w-[820px] max-h-[94vh] flex flex-col bg-slate-100 rounded-2xl shadow-2xl overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-black text-slate-900 truncate">
              Invoice {invoice.invoiceNumber}
            </h2>
            <p className="text-[11px] text-slate-500">A4 Subscription Tax Invoice</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => printSubscriptionInvoicePdf(invoice)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <FiPrinter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print Invoice</span>
            </button>
            <button
              type="button"
              onClick={() => downloadSubscriptionInvoicePdf(invoice)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition shadow-xs cursor-pointer"
            >
              <FiDownload className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Paper Container */}
        <div className="overflow-y-auto flex-1 p-3 sm:p-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Brand Top Strip */}
            <div className="h-1.5 bg-emerald-600 w-full" />

            <div className="p-5 sm:p-8 space-y-6 text-slate-800">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0 shadow-xs">
                    <svg viewBox="0 0 24 24" className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth="2.1">
                      <rect x="4" y="4" width="6" height="6" rx="1" />
                      <rect x="14" y="4" width="6" height="6" rx="1" />
                      <rect x="4" y="14" width="6" height="6" rx="1" />
                      <rect x="14" y="14" width="3.2" height="3.2" fill="currentColor" stroke="none" />
                      <rect x="18" y="18" width="2.2" height="2.2" fill="currentColor" stroke="none" />
                    </svg>
                  </div>
                  <div className="space-y-0.5 text-xs">
                    <h3 className="text-sm sm:text-base font-black text-slate-900">
                      {seller.legalName || 'Craviti Technologies Private Limited'}
                    </h3>
                    {seller.address && <p className="text-slate-500">{seller.address}</p>}
                    <p className="text-slate-500">
                      {[seller.supportEmail, seller.supportPhone].filter(Boolean).join('  •  ')}
                    </p>
                    {seller.gstin && (
                      <p className="font-bold text-slate-800 font-mono">GSTIN: {seller.gstin}</p>
                    )}
                  </div>
                </div>

                <div className="sm:text-right space-y-1 shrink-0">
                  <p className="text-base sm:text-lg font-black tracking-tight text-slate-900 leading-tight">
                    SUBSCRIPTION TAX INVOICE
                  </p>
                  <p className="text-sm font-mono font-bold text-emerald-700">
                    {invoice.invoiceNumber}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                      STATUS_BADGE[statusKey] || 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    {statusKey === 'paid' ? (
                      <FiCheckCircle className="w-3 h-3" />
                    ) : statusKey === 'pending' ? (
                      <FiClock className="w-3 h-3" />
                    ) : (
                      <FiAlertCircle className="w-3 h-3" />
                    )}
                    {statusKey}
                  </span>
                </div>
              </div>

              {/* Metadata Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 text-xs">
                <div>
                  <span className="block text-[10px] font-bold uppercase text-slate-400">Invoice Date</span>
                  <span className="font-bold text-slate-900">{formatDate(invoice.invoiceDate || invoice.createdAt)}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-slate-400">Payment Date</span>
                  <span className="font-bold text-slate-900">{formatDate(invoice.paidAt)}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold uppercase text-slate-400">Due Date</span>
                  <span className="font-bold text-slate-900">{formatDate(invoice.dueDate)}</span>
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">Subscription ID</span>
                  <span className="font-mono font-bold text-slate-900 truncate block" title={invoice.subscriptionId}>
                    {invoice.subscriptionId || 'CRAVITI-PRO-DIRECT'}
                  </span>
                </div>
                <div className="min-w-0 col-span-2 sm:col-span-1">
                  <span className="block text-[10px] font-bold uppercase text-slate-400">Txn Reference</span>
                  <span className="font-mono font-bold text-slate-900 truncate block" title={invoice.referenceNumber || invoice.transactionId}>
                    {invoice.referenceNumber || invoice.transactionId || '—'}
                  </span>
                </div>
              </div>

              {/* Billed To & Plan Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                    Billed To
                  </span>
                  <p className="text-sm font-black text-slate-900">
                    {billedTo.restaurantName || 'Restaurant'}
                  </p>
                  {billedTo.ownerName && <p className="text-slate-600">Owner: {billedTo.ownerName}</p>}
                  {billedTo.address && <p className="text-slate-600">{billedTo.address}</p>}
                  {billedTo.phone && <p className="text-slate-600">Phone: {billedTo.phone}</p>}
                  {billedTo.email && <p className="text-slate-600">Email: {billedTo.email}</p>}
                  {billedTo.gstin && (
                    <p className="font-mono font-bold text-slate-800 pt-0.5">GSTIN: {billedTo.gstin}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                    Plan Details
                  </span>
                  <p className="text-sm font-black text-slate-900">{invoice.planName || 'Craviti Pro'}</p>
                  <p className="text-slate-600 capitalize">
                    Billing Cycle: <strong className="text-slate-800">{invoice.billingCycle || 'monthly'}</strong>
                    {'  •  '}
                    {EVENT_LABELS[invoice.eventType] || 'Subscription'}
                  </p>
                  <p className="text-slate-600">
                    Period: {formatDate(invoice.billingPeriod?.start)} to {formatDate(invoice.billingPeriod?.end)}
                  </p>
                  {invoice.hsnSac && (
                    <p className="text-slate-600 font-mono">HSN / SAC: {invoice.hsnSac}</p>
                  )}
                  {invoice.description && <p className="text-slate-500 pt-0.5">{invoice.description}</p>}
                </div>
              </div>

              {/* Line Items Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-4">Description</th>
                      <th className="py-2.5 px-3">HSN/SAC</th>
                      <th className="py-2.5 px-3">Cycle</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900">
                          {invoice.description || `${invoice.planName || 'Craviti Pro'} Subscription`}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {formatDate(invoice.billingPeriod?.start)} – {formatDate(invoice.billingPeriod?.end)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-slate-600">{invoice.hsnSac || '998314'}</td>
                      <td className="py-3.5 px-3 capitalize text-slate-600">{invoice.billingCycle || 'monthly'}</td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-900 font-mono">
                        {formatMoney(basePrice, currency)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Amount Breakdown */}
              <div className="flex justify-end">
                <div className="w-full sm:w-80 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subscription Price</span>
                    <span className="font-mono font-semibold">{formatMoney(basePrice, currency)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span className="font-mono font-semibold">- {formatMoney(discount, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-900 pt-1 border-t border-slate-100">
                    <span>Taxable Amount</span>
                    <span className="font-mono font-semibold">{formatMoney(taxableAmount, currency)}</span>
                  </div>

                  {gstApplicable && gstType === 'inter_state' ? (
                    <div className="flex justify-between text-slate-600">
                      <span>IGST ({pricing.igstRate || pricing.gstRate}%)</span>
                      <span className="font-mono font-semibold">
                        {formatMoney(pricing.igstAmount || pricing.taxAmount || 0, currency)}
                      </span>
                    </div>
                  ) : gstApplicable ? (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>CGST ({pricing.cgstRate}%)</span>
                        <span className="font-mono font-semibold">
                          {formatMoney(pricing.cgstAmount || 0, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>SGST ({pricing.sgstRate}%)</span>
                        <span className="font-mono font-semibold">
                          {formatMoney(pricing.sgstAmount || 0, currency)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-slate-400">
                      <span>GST (Not Applicable)</span>
                      <span className="font-mono">{formatMoney(0, currency)}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-center bg-slate-900 text-white px-3.5 py-2.5 rounded-xl font-black text-sm mt-2">
                    <span>Grand Total ({currency})</span>
                    <span className="font-mono">{formatMoney(grandTotal, currency)}</span>
                  </div>
                </div>
              </div>

              {/* Payment Details */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-2.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                  Payment Details
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="block text-[10px] uppercase text-slate-400">Payment Method</span>
                    <span className="font-bold text-slate-900">{invoice.paymentMethod || 'Online / UPI'}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[10px] uppercase text-slate-400">Transaction ID</span>
                    <span className="font-mono font-bold text-slate-900 truncate block" title={invoice.transactionId}>
                      {invoice.transactionId || '—'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="block text-[10px] uppercase text-slate-400">Reference Number</span>
                    <span className="font-mono font-bold text-slate-900 truncate block" title={invoice.referenceNumber}>
                      {invoice.referenceNumber || invoice.transactionId || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-slate-400">Payment Status</span>
                    <span className="font-bold uppercase text-slate-900">{statusKey}</span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase text-slate-400">Paid On</span>
                    <span className="font-bold text-slate-900">{formatDate(invoice.paidAt)}</span>
                  </div>
                </div>
              </div>

              {invoice.notes && (
                <div className="text-xs text-slate-600">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1">
                    Notes
                  </span>
                  <p>{invoice.notes}</p>
                </div>
              )}

              {/* Footer */}
              <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-[11px] text-slate-500">
                <div>
                  <p className="font-bold text-slate-800">Thank you for choosing Craviti.</p>
                  <p>This is a computer-generated invoice and does not require a physical signature.</p>
                </div>
                <div className="sm:text-right">
                  <p>{[seller.supportEmail, seller.supportPhone].filter(Boolean).join(' • ')}</p>
                  {seller.website && <p className="font-semibold text-slate-700">{seller.website}</p>}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionInvoiceModal;
