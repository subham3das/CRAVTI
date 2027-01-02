import { useState, useEffect, useCallback } from 'react';
import {
  FiDownload,
  FiEye,
  FiFileText,
  FiPlus,
  FiPrinter,
  FiRefreshCw,
  FiSearch,
  FiX,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
} from 'react-icons/fi';
import {
  fetchPlatformInvoicesApi,
  fetchPlatformInvoiceByIdApi,
  generatePlatformInvoiceApi,
  approvePlatformInvoiceApi,
  rejectPlatformInvoiceApi,
  fetchRestaurantsApi,
} from '../services/adminService';
import { SubscriptionInvoiceModal } from '../../../shared/components/SubscriptionInvoiceModal';
import {
  downloadSubscriptionInvoicePdf,
  printSubscriptionInvoicePdf,
} from '../../../shared/utils/subscriptionInvoicePdf';
import { formatCurrency } from '../utils/formatters';
import { TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import toast from 'react-hot-toast';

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

const INITIAL_MANUAL_FORM = {
  restaurantId: '',
  planName: 'Craviti Pro',
  billingCycle: 'monthly',
  eventType: 'manual_payment',
  amount: '699',
  discount: '0',
  gstApplicable: false,
  gstRate: '18',
  paymentMethod: 'UPI / Bank Transfer',
  transactionId: '',
  referenceNumber: '',
  status: 'paid',
  notes: '',
};

export const SubscriptionInvoices = () => {
  const [invoices, setInvoices] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [summary, setSummary] = useState({
    totalInvoices: 0,
    totalRevenue: 0,
    totalTaxCollected: 0,
    paidCount: 0,
    pendingCount: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [restaurantFilter, setRestaurantFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  // Modals
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState(INITIAL_MANUAL_FORM);
  const [creating, setCreating] = useState(false);
  const [processingId, setProcessingId] = useState(null);

  const handleApproveInvoice = async (inv) => {
    if (!window.confirm(`Approve payment and activate ${inv.planName || 'Craviti Pro'} for ${inv.billedTo?.restaurantName || 'this restaurant'} (${inv.invoiceNumber})?`)) {
      return;
    }
    try {
      setProcessingId(inv._id);
      const res = await approvePlatformInvoiceApi(inv._id, {
        transactionId: inv.referenceNumber || inv.transactionId || '',
      });
      if (res?.success) {
        toast.success(`Approved ${inv.invoiceNumber} — subscription activated!`);
        loadInvoices();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to approve payment request');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectInvoice = async (inv) => {
    const reason = window.prompt(`Reason for rejecting ${inv.invoiceNumber}:`, 'Payment not received');
    if (reason === null) return;
    try {
      setProcessingId(inv._id);
      const res = await rejectPlatformInvoiceApi(inv._id, { reason });
      if (res?.success) {
        toast.success(`Rejected ${inv.invoiceNumber}`);
        loadInvoices();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reject payment request');
    } finally {
      setProcessingId(null);
    }
  };

  // Load restaurant options for filter + manual invoice creation
  useEffect(() => {
    let active = true;
    fetchRestaurantsApi({ limit: 200 })
      .then((res) => {
        if (!active) return;
        const list = res?.data?.restaurants || res?.restaurants || [];
        setRestaurants(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        /* ignore dropdown preload failure */
      });
    return () => {
      active = false;
    };
  }, []);

  const loadInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchPlatformInvoicesApi({
        search: search.trim() || undefined,
        restaurantId: restaurantFilter !== 'all' ? restaurantFilter : undefined,
        plan: planFilter !== 'all' ? planFilter : undefined,
        status: statusFilter,
        from: fromDate || undefined,
        to: toDate || undefined,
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
  }, [search, restaurantFilter, planFilter, statusFilter, fromDate, toDate, page]);

  useEffect(() => {
    loadInvoices();
  }, [loadInvoices]);

  const handleResetFilters = () => {
    setSearch('');
    setRestaurantFilter('all');
    setPlanFilter('all');
    setStatusFilter('all');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleOpenPreview = async (inv) => {
    if (inv?.seller && inv?.pricing) {
      setSelectedInvoice(inv);
      return;
    }
    try {
      const res = await fetchPlatformInvoiceByIdApi(inv._id);
      if (res?.success && res.data?.invoice) {
        setSelectedInvoice(res.data.invoice);
      }
    } catch {
      toast.error('Failed to load invoice');
    }
  };

  const handleCreateManualInvoice = async (e) => {
    e.preventDefault();
    if (!manualForm.restaurantId) {
      toast.error('Please select a restaurant');
      return;
    }
    const amt = Number(manualForm.amount);
    if (!Number.isFinite(amt) || amt < 0) {
      toast.error('Enter a valid amount');
      return;
    }

    try {
      setCreating(true);
      const res = await generatePlatformInvoiceApi(manualForm.restaurantId, {
        plan: manualForm.planName.toLowerCase().includes('pro') ? 'pro' : manualForm.planName.toLowerCase(),
        planName: manualForm.planName,
        billingCycle: manualForm.billingCycle,
        eventType: manualForm.eventType,
        amount: amt,
        discount: Number(manualForm.discount) || 0,
        gstApplicable: manualForm.gstApplicable,
        gstRate: manualForm.gstApplicable ? Number(manualForm.gstRate) || 0 : 0,
        paymentMethod: manualForm.paymentMethod,
        transactionId: manualForm.transactionId.trim() || undefined,
        referenceNumber: manualForm.referenceNumber.trim() || undefined,
        status: manualForm.status,
        notes: manualForm.notes.trim(),
      });

      if (res?.success) {
        toast.success(`Invoice ${res.data?.invoice?.invoiceNumber || ''} generated!`);
        setIsManualModalOpen(false);
        setManualForm(INITIAL_MANUAL_FORM);
        if (res.data?.invoice) {
          setSelectedInvoice(res.data.invoice);
        }
        loadInvoices();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate invoice');
    } finally {
      setCreating(false);
    }
  };

  const hasFilters =
    Boolean(search) ||
    restaurantFilter !== 'all' ||
    planFilter !== 'all' ||
    statusFilter !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight flex items-center gap-2">
            <FiFileText className="text-blue-600" />
            <span>Subscription Invoices</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            GST-ready invoices issued by Craviti Technologies Private Limited to restaurants for subscription payments.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadInvoices}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FiPlus className="w-3.5 h-3.5" />
            <span>Record Manual Invoice</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Total Invoices
          </span>
          <span className="text-xl font-black font-mono text-[#0F172A] mt-1 block">
            {summary.totalInvoices}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Paid Revenue
          </span>
          <span className="text-xl font-black font-mono text-emerald-700 mt-1 block">
            {formatCurrency(summary.totalRevenue)}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            GST Collected
          </span>
          <span className="text-xl font-black font-mono text-slate-800 mt-1 block">
            {formatCurrency(summary.totalTaxCollected)}
          </span>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
            Paid / Pending
          </span>
          <span className="text-xl font-black font-mono text-slate-800 mt-1 block">
            {summary.paidCount} <span className="text-sm text-amber-600 font-bold">/ {summary.pendingCount}</span>
          </span>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search invoice #, restaurant, owner, email, or txn ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              value={restaurantFilter}
              onChange={(e) => {
                setRestaurantFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="all">All Restaurants</option>
              {restaurants.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.restaurantName || r.name}
                </option>
              ))}
            </select>

            <select
              value={planFilter}
              onChange={(e) => {
                setPlanFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="all">All Plans</option>
              <option value="Craviti Pro">Craviti Pro</option>
              <option value="starter">Starter (Legacy)</option>
              <option value="enterprise">Enterprise (Legacy)</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
            >
              <option value="all">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="refunded">Refunded</option>
              <option value="failed">Failed</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Date Range:</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
          />
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={7} />
        ) : invoices.length === 0 ? (
          <EmptyState
            icon={FiFileText}
            title="No subscription invoices found"
            description="No platform subscription invoices match your selected search or filters."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Restaurant</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Plan & Cycle</th>
                    <th className="py-3 px-4">Tax</th>
                    <th className="py-3 px-4">Grand Total</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => {
                    const statusKey = String(inv.status || 'paid').toLowerCase();
                    return (
                      <tr key={inv._id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-[#0F172A]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-[#0F172A]">
                            {inv.billedTo?.restaurantName || 'Restaurant'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {inv.billedTo?.email || inv.billedTo?.ownerName || '—'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {formatInvoiceDate(inv.invoiceDate || inv.createdAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-800">{inv.planName || 'Craviti Pro'}</p>
                          <p className="text-[10px] text-slate-400 capitalize">
                            {inv.billingCycle || 'monthly'} • {(inv.eventType || '').replace('_', ' ')}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600">
                          {formatCurrency(inv.taxAmount || 0)}
                        </td>
                        <td className="py-3.5 px-4 font-black font-mono text-[#0F172A]">
                          {formatCurrency(inv.totalAmount || 0)}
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
                              <>
                                <button
                                  type="button"
                                  disabled={processingId === inv._id}
                                  onClick={() => handleApproveInvoice(inv)}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer"
                                >
                                  {processingId === inv._id ? '...' : 'Approve'}
                                </button>
                                <button
                                  type="button"
                                  disabled={processingId === inv._id}
                                  onClick={() => handleRejectInvoice(inv)}
                                  className="px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 font-bold text-[11px] cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenPreview(inv)}
                              title="View Invoice"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <FiEye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => printSubscriptionInvoicePdf(inv)}
                              title="Print Invoice"
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <FiPrinter className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                downloadSubscriptionInvoicePdf(inv);
                                toast.success(`Downloaded ${inv.invoiceNumber}.pdf`);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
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

            {pagination.pages > 1 && (
              <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Page {pagination.page} of {pagination.pages} ({pagination.total} invoices)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg font-bold"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg font-bold"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Manual Invoice Modal */}
      {isManualModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-[70] flex items-center justify-center p-4 backdrop-blur-2xs overflow-y-auto"
          onClick={() => setIsManualModalOpen(false)}
        >
          <form
            onSubmit={handleCreateManualInvoice}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-[#0F172A]">Record Manual Subscription Invoice</h3>
                <p className="text-[11px] text-slate-500">Issues a unique, immutable CRV-YYYY-XXXXXX tax invoice.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Restaurant *</label>
                <select
                  required
                  value={manualForm.restaurantId}
                  onChange={(e) => setManualForm((p) => ({ ...p, restaurantId: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                >
                  <option value="">Select restaurant...</option>
                  {restaurants.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.restaurantName || r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plan Name</label>
                  <input
                    type="text"
                    value={manualForm.planName}
                    onChange={(e) => setManualForm((p) => ({ ...p, planName: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Billing Cycle</label>
                  <select
                    value={manualForm.billingCycle}
                    onChange={(e) => setManualForm((p) => ({ ...p, billingCycle: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Invoice Type</label>
                  <select
                    value={manualForm.eventType}
                    onChange={(e) => setManualForm((p) => ({ ...p, eventType: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="manual_payment">Manual Payment</option>
                    <option value="new_subscription">New Subscription</option>
                    <option value="renewal">Renewal</option>
                    <option value="upgrade">Upgrade</option>
                    <option value="downgrade">Downgrade</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Status</label>
                  <select
                    value={manualForm.status}
                    onChange={(e) => setManualForm((p) => ({ ...p, status: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Subscription Price (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={manualForm.amount}
                    onChange={(e) => setManualForm((p) => ({ ...p, amount: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Discount (INR)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={manualForm.discount}
                    onChange={(e) => setManualForm((p) => ({ ...p, discount: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={manualForm.gstApplicable}
                    onChange={(e) => setManualForm((p) => ({ ...p, gstApplicable: e.target.checked }))}
                  />
                  <span>Apply GST</span>
                </label>
                {manualForm.gstApplicable && (
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Rate %</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={manualForm.gstRate}
                      onChange={(e) => setManualForm((p) => ({ ...p, gstRate: e.target.value }))}
                      className="w-20 px-2 py-1 bg-white border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Method</label>
                  <input
                    type="text"
                    value={manualForm.paymentMethod}
                    onChange={(e) => setManualForm((p) => ({ ...p, paymentMethod: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Transaction / Ref ID</label>
                  <input
                    type="text"
                    placeholder="Auto-generated if blank"
                    value={manualForm.transactionId}
                    onChange={(e) => setManualForm((p) => ({ ...p, transactionId: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={manualForm.notes}
                  onChange={(e) => setManualForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Optional invoice note..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
              >
                {creating ? 'Generating...' : 'Generate Invoice'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* A4 Invoice Preview Modal */}
      <SubscriptionInvoiceModal
        invoice={selectedInvoice}
        isOpen={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoice(null)}
      />
    </div>
  );
};

export default SubscriptionInvoices;
