import { useState, useEffect, useCallback } from 'react';
import {
  FiCreditCard,
  FiTrendingUp,
  FiAlertTriangle,
  FiSearch,
  FiFilter,
  FiRefreshCw,
  FiEye,
  FiDollarSign,
  FiCheckCircle,
  FiXCircle,
  FiClock,
  FiArrowRight,
  FiInfo,
} from 'react-icons/fi';
import { fetchAdminPaymentsApi } from '../services/adminService';
import { formatCurrency, formatDate, safeNumber } from '../utils/formatters';
import { TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import toast from 'react-hot-toast';

export const Payments = () => {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [selectedPayment, setSelectedPayment] = useState(null);

  const loadPayments = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchAdminPaymentsApi({
        search,
        status: statusFilter,
        page,
        limit: 15,
      });

      if (res?.success && res.data) {
        setPayments(res.data.payments || []);
        setMetrics(res.data.metrics || null);
        setTotalPages(res.data.pagination?.totalPages || res.data.pagination?.pages || 1);
        setTotalCount(res.data.pagination?.total || 0);
      }
    } catch (err) {
      console.error('Failed to load payments:', err);
      toast.error('Failed to load payment transactions');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, page]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const filterTabs = [
    { id: 'all', label: 'All Payments' },
    { id: 'successful', label: 'Successful' },
    { id: 'failed', label: 'Failed' },
    { id: 'refunded', label: 'Refunded' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
              Payments & Route Transfers
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-blue-100 text-blue-700 rounded-md">
              Monitoring Only
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor customer transactions routed via Razorpay Route directly to restaurant accounts. Craviti retains ₹0 commission.
          </p>
        </div>

        <button
          type="button"
          onClick={loadPayments}
          className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Info Callout Banner */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl flex items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <FiCreditCard className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-xs text-white">Direct Razorpay Route Transfer Architecture</h3>
            <p className="text-[11px] text-slate-300">
              Customer payments bypass Craviti balances and transfer automatically to each restaurant's linked account.
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-4 text-right">
          <div>
            <span className="text-[10px] uppercase text-slate-400 block font-bold">Processed Volume</span>
            <span className="text-sm font-black font-mono text-emerald-400">
              {formatCurrency(safeNumber(metrics?.totalRevenue, 0))}
            </span>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
        {/* Search */}
        <div className="relative">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search by Payment ID, Order ID, Restaurant Name, or Razorpay ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Production Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={8} cols={9} />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={FiCreditCard}
            title="No payment records found"
            description="No routed transactions match your query or filter criteria."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[10px] font-bold uppercase text-slate-500 tracking-wider">
                  <th className="py-3 px-3.5">Payment ID</th>
                  <th className="py-3 px-3.5">Razorpay Order / Pay ID</th>
                  <th className="py-3 px-3.5">Restaurant</th>
                  <th className="py-3 px-3.5">Route Linked Account</th>
                  <th className="py-3 px-3.5">Amount</th>
                  <th className="py-3 px-3.5">Method</th>
                  <th className="py-3 px-3.5">Payment Status</th>
                  <th className="py-3 px-3.5">Transfer Status</th>
                  <th className="py-3 px-3.5">Transfer ID & Date</th>
                  <th className="py-3 px-3.5">Failure Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => {
                  const rest = p.restaurantId || {};
                  const isCaptured = ['captured', 'success', 'SUCCESS', 'paid', 'PAID'].includes(p.status);
                  const isFailed = ['failed', 'FAILED'].includes(p.status);
                  const isRefunded = ['refunded', 'REFUNDED'].includes(p.status);

                  const transferStatus = p.transferStatus || (isCaptured ? 'transferred' : 'failed');
                  const linkedId = p.routeLinkedAccountId || rest.linkedAccountId || '';

                  return (
                    <tr
                      key={p._id}
                      onClick={() => setSelectedPayment(p)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer group"
                    >
                      {/* Payment ID */}
                      <td className="py-3 px-3.5 font-mono text-[11px] font-bold text-slate-800">
                        {p.paymentId || (p._id ? p._id.slice(-8) : 'N/A')}
                      </td>

                      {/* Razorpay IDs */}
                      <td className="py-3 px-3.5">
                        <div className="font-mono text-[11px]">
                          <p className="font-bold text-slate-800 truncate max-w-[120px]">
                            {p.razorpayPaymentId || 'N/A'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate max-w-[120px]">
                            {p.razorpayOrderId || 'Offline Order'}
                          </p>
                        </div>
                      </td>

                      {/* Restaurant */}
                      <td className="py-3 px-3.5">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F172A] truncate max-w-[130px]">
                            {rest.restaurantName || 'Restaurant'}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            Table {p.orderId?.tableNumber || p.tableNumber || '-'}
                          </p>
                        </div>
                      </td>

                      {/* Route Linked Account */}
                      <td className="py-3 px-3.5">
                        {linkedId ? (
                          <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                            {linkedId}
                          </span>
                        ) : (
                          <span className="font-bold text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            Not Linked
                          </span>
                        )}
                      </td>

                      {/* Amount */}
                      <td className="py-3 px-3.5 font-black text-slate-900 font-mono text-xs">
                        {formatCurrency(p.amount || 0)}
                      </td>

                      {/* Method */}
                      <td className="py-3 px-3.5 text-slate-600 uppercase font-semibold text-[10px]">
                        {p.method || 'Online'}
                      </td>

                      {/* Payment Status */}
                      <td className="py-3 px-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                            isCaptured
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isFailed
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isRefunded
                              ? 'bg-purple-50 text-purple-700 border-purple-200'
                              : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>

                      {/* Route Transfer Status */}
                      <td className="py-3 px-3.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                            transferStatus === 'transferred'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : transferStatus === 'pending'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {transferStatus}
                        </span>
                      </td>

                      {/* Transfer ID & Date */}
                      <td className="py-3 px-3.5 font-mono text-[10px] text-slate-500">
                        <div>
                          <span className="font-bold text-slate-700 block truncate max-w-[110px]">
                            {p.transferId || '-'}
                          </span>
                          <span>{p.transferDate ? formatDate(p.transferDate) : '-'}</span>
                        </div>
                      </td>

                      {/* Failure Reason */}
                      <td className="py-3 px-3.5 text-slate-500 text-[11px]">
                        {p.transferFailureReason || p.failureReason ? (
                          <span className="text-rose-600 font-medium truncate block max-w-[120px]" title={p.transferFailureReason || p.failureReason}>
                            {p.transferFailureReason || p.failureReason}
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Showing Page {page} of {totalPages} ({totalCount} total transactions)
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
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg font-bold"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Transaction Details Modal */}
      {selectedPayment && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-[#0F172A]">Payment & Route Transfer Inspection</h3>
                <span className="text-[11px] font-mono text-slate-400">ID: {selectedPayment._id}</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 text-[10px] block">Amount Paid</span>
                <span className="text-lg font-black text-slate-900 font-mono">
                  {formatCurrency(selectedPayment.amount || 0)}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 text-[10px] block">Craviti Commission</span>
                <span className="text-lg font-black text-emerald-600 font-mono">₹0.00 (0%)</span>
              </div>
              <div className="col-span-2 p-3 bg-slate-50 rounded-xl">
                <span className="text-slate-400 text-[10px] block">Restaurant Route Linked Account</span>
                <span className="font-mono font-bold text-slate-800">
                  {selectedPayment.routeLinkedAccountId || selectedPayment.restaurantId?.linkedAccountId || 'None'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Razorpay Payment ID</span>
                <span className="font-mono font-bold text-slate-800 truncate block">
                  {selectedPayment.razorpayPaymentId || 'N/A'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] block">Transfer ID</span>
                <span className="font-mono font-bold text-slate-800 truncate block">
                  {selectedPayment.transferId || 'N/A'}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default Payments;
