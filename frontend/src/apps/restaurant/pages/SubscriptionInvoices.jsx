import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FiArrowLeft,
  FiDownload,
  FiEye,
  FiFileText,
  FiPrinter,
  FiRefreshCw,
  FiSearch,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
} from 'react-icons/fi';
import {
  fetchSubscriptionInvoicesApi,
  fetchSubscriptionInvoiceByIdApi,
} from '../services/subscriptionService';
import { SubscriptionInvoiceModal } from '../../../shared/components/SubscriptionInvoiceModal';
import {
  downloadSubscriptionInvoicePdf,
  printSubscriptionInvoicePdf,
} from '../../../shared/utils/subscriptionInvoicePdf';
import { restaurantPath } from '../../../shared/utils/appPaths';
import { formatCurrency } from '../../../shared/utils/formatters';
import toast from '../utils/toast';

const formatInvoiceDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const STATUS_BADGE = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  refunded: 'bg-purple-50 text-purple-700 border-purple-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const SubscriptionInvoices = () => {
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState({
    totalInvoices: 0,
    totalPaidAmount: 0,
    totalTaxAmount: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const loadInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchSubscriptionInvoicesApi({
        search: search.trim() || undefined,
        status: statusFilter,
        page,
        limit: 15,
      });
      if (res?.success && res.data) {
        setInvoices(res.data.invoices || []);
        if (res.data.summary) setSummary(res.data.summary);
        if (res.data.pagination) setPagination(res.data.pagination);
      }
    } catch (err) {
      console.error('Failed to load subscription invoices:', err);
      toast.error('Could not load subscription invoices');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const handleOpenPreview = async (inv) => {
    if (inv?.seller && inv?.pricing) {
      setSelectedInvoice(inv);
      return;
    }
    try {
      const res = await fetchSubscriptionInvoiceByIdApi(inv._id);
      if (res?.success && res.data?.invoice) {
        setSelectedInvoice(res.data.invoice);
      }
    } catch {
      toast.error('Unable to open invoice details');
    }
  };

  const handleDownload = (inv) => {
    try {
      downloadSubscriptionInvoicePdf(inv);
      toast.success(`Downloaded ${inv.invoiceNumber}.pdf`);
    } catch {
      toast.error('Failed to generate invoice PDF');
    }
  };

  const handlePrint = (inv) => {
    try {
      printSubscriptionInvoicePdf(inv);
    } catch {
      toast.error('Failed to print invoice');
    }
  };

  return (
    <div className="w-full py-2 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to={restaurantPath('/subscription')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-700 mb-1.5"
          >
            <FiArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Subscription</span>
          </Link>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <FiFileText className="text-emerald-600" />
            <span>Subscription Invoices</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Official GST-ready tax invoices issued by Craviti for your subscription payments.
          </p>
        </div>

        <button
          type="button"
          onClick={loadInvoices}
          disabled={loading}
          className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-1.5 self-start sm:self-auto shadow-2xs cursor-pointer"
        >
          <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total Invoices
          </span>
          <span className="text-xl font-black text-slate-900 mt-1 block font-mono">
            {summary.totalInvoices}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total Paid
          </span>
          <span className="text-xl font-black text-emerald-700 mt-1 block font-mono">
            {formatCurrency(summary.totalPaidAmount)}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total GST Paid
          </span>
          <span className="text-xl font-black text-slate-800 mt-1 block font-mono">
            {formatCurrency(summary.totalTaxAmount)}
          </span>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search by invoice number, plan, or transaction ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-emerald-600 transition"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:bg-white focus:outline-none focus:border-emerald-600"
        >
          <option value="all">All Statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="refunded">Refunded</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {/* Invoices List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <FiRefreshCw className="w-5 h-5 animate-spin text-emerald-600" />
            <span>Loading subscription invoices...</span>
          </div>
        ) : invoices.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FiFileText className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">No subscription invoices yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Whenever you purchase, upgrade, or renew a Craviti subscription, your downloadable GST-ready invoice will appear here.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold text-[10px] border-b border-slate-200/80">
                  <tr>
                    <th className="py-3 px-4">Invoice Number</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Plan</th>
                    <th className="py-3 px-4">Payment ID</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => {
                    const statusKey = String(inv.status || 'paid').toLowerCase();
                    return (
                      <tr key={inv._id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {formatInvoiceDate(inv.invoiceDate || inv.createdAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-bold text-slate-900 block">
                            {inv.planName || 'Craviti Pro'}
                          </span>
                          <span className="text-[10px] text-slate-400 capitalize">
                            {inv.billingCycle || 'monthly'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-500">
                          {inv.razorpayPaymentId || inv.transactionId || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-black text-slate-900 font-mono">
                          {formatCurrency(inv.totalAmount)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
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
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {statusKey === 'pending' && (
                              <Link
                                to={`${restaurantPath('/subscription/checkout')}?invoiceId=${inv._id}`}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition"
                              >
                                Pay Now
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenPreview(inv)}
                              title="View Invoice"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                            >
                              <FiEye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrint(inv)}
                              title="Print Invoice"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                            >
                              <FiPrinter className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(inv)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                            >
                              <FiDownload className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {invoices.map((inv) => {
                const statusKey = String(inv.status || 'paid').toLowerCase();
                return (
                  <div key={inv._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-bold text-sm text-slate-900">{inv.invoiceNumber}</p>
                        <p className="text-[11px] text-slate-500">
                          {formatInvoiceDate(inv.invoiceDate || inv.createdAt)} • {inv.planName || 'Craviti Pro'}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border shrink-0 ${
                          STATUS_BADGE[statusKey] || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {statusKey}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Amount</span>
                      <span className="font-black font-mono text-slate-900 text-sm">
                        {formatCurrency(inv.totalAmount)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(inv)}
                        className="py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <FiEye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrint(inv)}
                        className="py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <FiPrinter className="w-3.5 h-3.5" />
                        <span>Print</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(inv)}
                        className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <FiDownload className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {pagination.pages > 1 && (
              <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Page {pagination.page} of {pagination.pages} ({pagination.total} invoices)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-bold"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-bold"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <SubscriptionInvoiceModal
        invoice={selectedInvoice}
        isOpen={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
      />
    </div>
  );
};

export default SubscriptionInvoices;
