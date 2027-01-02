import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FiCheck,
  FiCreditCard,
  FiBox,
  FiFilter,
  FiSearch,
  FiRefreshCw,
  FiAlertCircle,
  FiShield,
  FiCalendar,
  FiClock,
  FiXCircle,
  FiPlay,
  FiSlash,
  FiFileText,
} from 'react-icons/fi';
import { fetchSubscriptionsApi, updateRestaurantSubscriptionApi } from '../services/adminService';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';
import { TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import toast from 'react-hot-toast';

export const Subscriptions = () => {
  const [subscriptions, setSubscriptions] = useState([]);
  const [metrics, setMetrics] = useState({
    monthlyRevenue: 0,
    mrr: 0,
    arr: 0,
    totalActive: 0,
    totalExpired: 0,
    totalPending: 0,
    totalTrials: 0,
    renewalsToday: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Action Modal State
  const [actionModal, setActionModal] = useState({
    open: false,
    subscription: null,
    action: '', // 'extend_trial' | 'activate' | 'cancel' | 'expire'
    days: 14,
    reason: '',
    submitting: false,
  });

  const loadSubscriptions = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchSubscriptionsApi({
        search,
        status: statusFilter,
      });
      if (res?.success && res.data) {
        setSubscriptions(res.data.subscriptions || []);
        if (res.data.metrics) {
          setMetrics(res.data.metrics);
        }
      }
    } catch (err) {
      console.error('Failed to load subscriptions:', err);
      toast.error('Could not load subscriptions');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadSubscriptions();
  }, [loadSubscriptions]);

  const handleExecuteSubscriptionAction = async () => {
    if (!actionModal.subscription || !actionModal.action) return;
    const restId = actionModal.subscription.restaurantId?._id || actionModal.subscription.restaurantId;

    try {
      setActionModal((prev) => ({ ...prev, submitting: true }));
      const res = await updateRestaurantSubscriptionApi(restId, {
        plan: 'pro',
        action: actionModal.action,
        days: Number(actionModal.days) || 14,
        reason: actionModal.reason || `Admin executed ${actionModal.action}`,
      });

      if (res?.success) {
        toast.success(`Subscription action "${actionModal.action}" applied successfully`);
        setActionModal({ open: false, subscription: null, action: '', days: 14, reason: '', submitting: false });
        loadSubscriptions();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update subscription');
      setActionModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  // Calculate days remaining until end date or trial end
  const getDaysRemaining = (endDate) => {
    if (!endDate) return 0;
    const end = new Date(endDate);
    const now = new Date();
    const diff = Math.ceil((end - now) / (1000 * 60 * 60 * 24));
    return diff;
  };

  const filterTabs = [
    { id: 'all', label: 'All Subscriptions' },
    { id: 'active', label: 'Active (₹699/yr)' },
    { id: 'trial', label: 'Free Trial' },
    { id: 'expired', label: 'Expired' },
    { id: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
              Subscription Management
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-800 rounded-md">
              ₹699 / Year
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage restaurant platform subscriptions, trials, and renewals. Craviti takes zero commissions on customer orders.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Link
            to="/admin/invoices"
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5"
          >
            <FiFileText className="w-3.5 h-3.5 text-blue-600" />
            Invoices
          </Link>
          <button
            type="button"
            onClick={loadSubscriptions}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Plan Banner Card */}
      <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-slate-900 rounded-2xl p-5 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-blue-200 block mb-1">
            Standard Platform Model
          </span>
          <h2 className="text-lg font-black tracking-tight">CRAVITI PRO — ₹699 / Year per Restaurant</h2>
          <p className="text-xs text-blue-100/90 mt-1 max-w-xl">
            Restaurants collect customer payments directly at the counter (Cash, UPI, Card). Craviti earns exclusively through software subscriptions.
          </p>
        </div>

        <div className="flex items-center gap-4 bg-white/10 px-4 py-3 rounded-xl backdrop-blur-xs border border-white/10 shrink-0">
          <div>
            <span className="text-[10px] font-bold text-blue-200 uppercase block">Active Subscribers</span>
            <span className="text-lg font-black font-mono">{metrics.totalActive || 0}</span>
          </div>
          <div className="h-8 w-px bg-white/20" />
          <div>
            <span className="text-[10px] font-bold text-blue-200 uppercase block">Annual Run Rate</span>
            <span className="text-lg font-black font-mono">{formatCurrency((metrics.totalActive || 0) * 699)}</span>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
        <div className="relative">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search by restaurant name or owner email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-600 transition-all"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {filterTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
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

      {/* Subscriptions Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={6} cols={8} />
        ) : subscriptions.length === 0 ? (
          <EmptyState
            icon={FiCreditCard}
            title="No subscriptions found"
            description="No restaurant subscription matches your selected filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  <th className="py-3 px-4">Restaurant</th>
                  <th className="py-3 px-4">Plan Name</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Start Date</th>
                  <th className="py-3 px-4">End Date</th>
                  <th className="py-3 px-4">Days Remaining</th>
                  <th className="py-3 px-4">Auto Renewal</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subscriptions.map((sub) => {
                  const rest = sub.restaurantId || {};
                  const subState = sub.subscriptionState || rest.subscriptionState || rest.subscription || {};
                  const isSubActive = subState.isSubscriptionActive || sub.status === 'active';
                  const status = (subState.status || sub.status || rest.subscription?.status || 'trial').toLowerCase();
                  const startDate = isSubActive
                    ? (subState.subscriptionStartDate || subState.subscriptionStart || sub.currentPeriodStart)
                    : (subState.trialStartDate || rest.createdAt);
                  const endDate = isSubActive
                    ? (subState.subscriptionEndDate || subState.subscriptionEnd || sub.currentPeriodEnd)
                    : (subState.trialEndDate || rest.subscription?.trialEndDate);
                  const daysRemaining = subState.daysRemaining !== undefined
                    ? subState.daysRemaining
                    : (subState.trialDaysRemaining ?? getDaysRemaining(endDate));

                  return (
                    <tr key={sub._id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Restaurant */}
                      <td className="py-3.5 px-4">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F172A] truncate">
                            {rest.restaurantName || 'Restaurant'}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">{rest.email || 'No email'}</p>
                        </div>
                      </td>

                      {/* Plan Name */}
                      <td className="py-3.5 px-4 font-black text-slate-800">
                        ₹699 / Year
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase border ${
                            status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : status === 'trial'
                              ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
                              : status === 'cancelled'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {status}
                        </span>
                      </td>

                      {/* Start Date */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                        {startDate ? formatDateTime(startDate) : '--'}
                      </td>

                      {/* End Date */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                        {endDate ? formatDateTime(endDate) : 'N/A'}
                      </td>

                      {/* Days Remaining */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`font-mono font-bold text-xs ${
                            daysRemaining > 7
                              ? 'text-emerald-700'
                              : daysRemaining > 0
                              ? 'text-amber-600'
                              : 'text-rose-600'
                          }`}
                        >
                          {daysRemaining > 0 ? `${daysRemaining} days` : 'Expired'}
                        </span>
                      </td>

                      {/* Auto Renewal */}
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700">
                          <span className={`w-2 h-2 rounded-full ${status === 'active' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                          {status === 'active' ? 'Enabled' : 'Off'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Extend Trial */}
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({
                                open: true,
                                subscription: sub,
                                action: 'extend_trial',
                                days: 14,
                                reason: '',
                                submitting: false,
                              })
                            }
                            title="Extend Trial"
                            className="px-2.5 py-1 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 rounded-lg font-bold text-[11px] transition-colors"
                          >
                            Extend
                          </button>

                          {/* Activate */}
                          {status !== 'active' && (
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  open: true,
                                  subscription: sub,
                                  action: 'activate',
                                  days: 365,
                                  reason: '',
                                  submitting: false,
                                })
                              }
                              title="Activate ₹699/year subscription"
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] transition-colors"
                            >
                              Activate
                            </button>
                          )}

                          {/* Cancel */}
                          {status === 'active' && (
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  open: true,
                                  subscription: sub,
                                  action: 'cancel',
                                  days: 0,
                                  reason: '',
                                  submitting: false,
                                })
                              }
                              title="Cancel subscription"
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg font-bold text-[11px] transition-colors"
                            >
                              Cancel
                            </button>
                          )}

                          {/* Expire */}
                          {status !== 'expired' && status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  open: true,
                                  subscription: sub,
                                  action: 'expire',
                                  days: 0,
                                  reason: '',
                                  submitting: false,
                                })
                              }
                              title="Mark as Expired"
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold text-[11px] transition-colors"
                            >
                              Expire
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Subscription Action Modal */}
      {actionModal.open && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-black text-[#0F172A] uppercase tracking-tight">
              Subscription Action: {actionModal.action.replace('_', ' ').toUpperCase()}
            </h3>
            <p className="text-xs text-slate-500">
              Restaurant: <span className="font-bold text-slate-800">{actionModal.subscription?.restaurantId?.restaurantName || 'Selected Restaurant'}</span>
            </p>

            {actionModal.action === 'extend_trial' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1.5">
                  Extension Duration
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[7, 14, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setActionModal((prev) => ({ ...prev, days: d }))}
                      className={`py-2 rounded-xl text-xs font-black border transition-all ${
                        actionModal.days === d
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      +{d} Days
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1.5">
                Admin Note / Audit Reason
              </label>
              <textarea
                rows={2}
                placeholder="Enter audit note..."
                value={actionModal.reason}
                onChange={(e) => setActionModal((prev) => ({ ...prev, reason: e.target.value }))}
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  setActionModal({ open: false, subscription: null, action: '', days: 14, reason: '', submitting: false })
                }
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionModal.submitting}
                onClick={handleExecuteSubscriptionAction}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                {actionModal.submitting ? 'Applying...' : 'Apply Action'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default Subscriptions;
