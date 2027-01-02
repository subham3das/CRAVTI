import { useState, useEffect } from 'react';
import { FiX, FiFileText, FiPrinter } from 'react-icons/fi';
import { api } from '../../../../shared/services/api';
import { formatCurrency } from '../../../../shared/utils/formatters';

/**
 * Read-only Invoice / Order Snapshot Preview Modal for GST Reports.
 * Opens directly inside GST Reports when an Invoice Number is clicked — zero navigation away.
 */
export const GstInvoicePreviewModal = ({ row, restaurantName, restaurantGstin, onClose }) => {
  const [orderItems, setOrderItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  useEffect(() => {
    if (!row) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [row, onClose]);

  useEffect(() => {
    if (!row?.orderObjectId) {
      setOrderItems([]);
      return undefined;
    }

    let cancelled = false;
    setLoadingItems(true);
    api
      .get(`/orders/${row.orderObjectId}`)
      .then((res) => {
        if (cancelled) return;
        const order = res?.data?.order || res?.data?.data || res?.data;
        if (Array.isArray(order?.items)) {
          setOrderItems(order.items);
        } else {
          setOrderItems([]);
        }
      })
      .catch(() => {
        // Gracefully stay on snapshot data if order lookup fails or offline
        if (!cancelled) setOrderItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingItems(false);
      });

    return () => {
      cancelled = true;
    };
  }, [row?.orderObjectId]);

  if (!row) return null;

  const taxable = Number(row.taxableAmount ?? row.taxableValue ?? 0);
  const cgst = Number(row.cgst ?? 0);
  const sgst = Number(row.sgst ?? 0);
  const igst = Number(row.igst ?? 0);
  const discount = Number(row.discount ?? 0);
  const serviceCharge = Number(row.serviceCharge ?? 0);
  const grandTotal = Number(row.grandTotal ?? 0);
  const customer = row.customerName || row.customer || 'Guest';
  const invoiceDate = row.invoiceDateFormatted || row.dateFormatted || '—';
  const status = row.invoiceStatus || 'Paid';

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto print:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice Snapshot ${row.invoiceNumber}`}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FiFileText className="w-4 h-4 text-emerald-400 shrink-0" />
              <h3 className="text-sm font-black font-mono truncate">{row.invoiceNumber}</h3>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {restaurantName || 'Restaurant'}
              {restaurantGstin ? ` • GSTIN: ${restaurantGstin}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              title="Print View"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <FiPrinter className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <FiX className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-100 rounded-xl p-3.5">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Invoice Date</span>
              <span className="font-bold text-slate-900">{invoiceDate}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Order ID</span>
              <span className="font-mono font-bold text-slate-900">{row.orderId || '—'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Status</span>
              <span
                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase mt-0.5 ${
                  status === 'Refunded'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {status}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer</span>
              <span className="font-semibold text-slate-800">{customer}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Table / Type</span>
              <span className="font-semibold text-slate-800">{row.table || row.orderType || '—'}</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Payment</span>
              <span className="font-semibold text-slate-800">{row.paymentMethod || '—'}</span>
            </div>
            {row.gstin && row.gstin !== '—' && (
              <div className="col-span-2 sm:col-span-3">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer GSTIN</span>
                <span className="font-mono font-bold text-slate-800">{row.gstin}</span>
              </div>
            )}
          </div>

          {/* Read-only Order Items */}
          <div className="space-y-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
              Saved Order Items
            </span>
            {loadingItems ? (
              <p className="text-slate-400 py-2">Loading line items...</p>
            ) : orderItems.length > 0 ? (
              <div className="border border-slate-100 rounded-xl divide-y divide-slate-100 max-h-40 overflow-y-auto">
                {orderItems.map((it, idx) => {
                  const qty = Number(it.quantity || 1);
                  const unit = Number(it.sellingPrice ?? it.price ?? it.originalPrice ?? 0);
                  return (
                    <div key={idx} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 truncate">
                        {it.itemName || it.name} <span className="text-slate-400">× {qty}</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900 shrink-0">
                        {formatCurrency(unit * qty)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                Immutable tax snapshot shown below.
              </p>
            )}
          </div>

          {/* Tax Breakdown */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <div className="flex justify-between text-slate-600">
              <span>Taxable Value</span>
              <span className="font-mono font-semibold">{formatCurrency(taxable)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono font-semibold">- {formatCurrency(discount)}</span>
              </div>
            )}
            {serviceCharge > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Service Charge</span>
                <span className="font-mono font-semibold">{formatCurrency(serviceCharge)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>CGST</span>
              <span className="font-mono">{formatCurrency(cgst)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>SGST</span>
              <span className="font-mono">{formatCurrency(sgst)}</span>
            </div>
            {igst > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>IGST</span>
                <span className="font-mono">{formatCurrency(igst)}</span>
              </div>
            )}
            <div className="flex justify-between items-center pt-2.5 mt-1 border-t border-slate-200 text-sm font-black text-slate-900">
              <span>Grand Total</span>
              <span className="font-mono text-[#16A34A]">{formatCurrency(grandTotal)}</span>
            </div>
          </div>

          <p className="text-[10px] text-slate-400 pt-1">
            Displayed from immutable saved order snapshot values. Changes to current tax settings never affect historical bills.
          </p>
        </div>
      </div>
    </div>
  );
};

export default GstInvoicePreviewModal;
