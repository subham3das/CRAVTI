import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiArrowRight,
  FiAward,
  FiCalendar,
  FiCheck,
  FiClock,
  FiDownload,
  FiEye,
  FiFileText,
  FiLock,
  FiPrinter,
  FiRefreshCw,
  FiShield,
  FiZap,
} from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { fetchSubscriptionStatusApi } from '../services/subscriptionService';
import { SUBSCRIPTION_PLAN_CATALOG, BILLING_CYCLES } from '../constants/subscriptionPlans';
import { SubscriptionInvoiceModal } from '../../../shared/components/SubscriptionInvoiceModal';
import {
  downloadSubscriptionInvoicePdf,
  printSubscriptionInvoicePdf,
} from '../../../shared/utils/subscriptionInvoicePdf';
import { restaurantPath } from '../../../shared/utils/appPaths';
import { formatCurrency } from '../../../shared/utils/formatters';
import toast from '../utils/toast';

const formatShortDate = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const STATUS_STYLES = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  refunded: 'bg-purple-50 text-purple-700 border-purple-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const Subscription = () => {
  const navigate = useNavigate();
  const { restaurant } = useAuth();
  const [subData, setSubData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const loadStatus = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchSubscriptionStatusApi();
      if (res?.success && res.data) {
        setSubData(res.data);
      }
    } catch (err) {
      console.error('Failed to load subscription status:', err);
      toast.error('Could not load subscription details');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const subState =
    subData?.subscriptionState ||
    subData?.subscription ||
    restaurant?.subscriptionState ||
    restaurant?.subscription ||
    {};

  const status = String(subState.status || 'trial').toLowerCase();
  const isActive = Boolean(subState.isSubscriptionActive || status === 'active');
  const isExpired = ['expired', 'cancelled', 'halted', 'suspended'].includes(status);
  const isTrial = Boolean(subState.isTrialActive || (status === 'trial' && !isExpired));

  const startDate = isActive
    ? subState.subscriptionStartDate || subState.subscriptionStart
    : subState.trialStartDate;
  const endDate = isActive
    ? subState.subscriptionEndDate || subState.subscriptionEnd
    : subState.trialEndDate;
  const nextRenewalDate = subState.nextBillingDate || endDate;
  const daysRemaining = Number(
    isTrial
      ? subState.trialDaysRemaining ?? subState.daysRemaining ?? 0
      : subState.daysRemaining ?? 0
  );

  const pendingRequest = subData?.pendingRequest || null;
  const planMeta = SUBSCRIPTION_PLAN_CATALOG.pro;
  const popularCycle = BILLING_CYCLES.find((c) => c.key === 'yearly');

  const goToCheckout = (mode = 'renew', cycle = '') => {
    const params = new URLSearchParams();
    params.set('mode', mode);
    if (cycle) params.set('cycle', cycle);
    navigate(`${restaurantPath('/subscription/checkout')}?${params.toString()}`);
  };

  return (
    <div className="w-full max-w-6xl mx-auto py-3 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold uppercase tracking-wider mb-2">
            <FiZap className="w-3 h-3" />
            Craviti Billing
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Subscription & Billing
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage your plan, choose flexible billing durations, and download official GST-ready invoices.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadStatus}
            disabled={loading}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => goToCheckout(isActive ? 'renew' : 'upgrade')}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <span>{isActive ? 'Renew Subscription' : 'Upgrade Plan'}</span>
            <FiArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Expired Lock Banner */}
      {isExpired && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-rose-50 border border-rose-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <FiLock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-rose-950">
                Your subscription has ended
              </h2>
              <p className="text-xs text-rose-800 mt-0.5">
                Renew your plan to restore full access to orders, billing, menus, and reports.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => goToCheckout('renew')}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <span>Renew Now</span>
            <FiArrowRight className="w-3.5 h-3.5" />
          </button>
        </motion.div>
      )}

      {/* Pending Payment Request Banner */}
      {pendingRequest && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <FiClock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black text-amber-950">
                  Payment Request Pending Approval
                </h3>
                <span className="font-mono text-[11px] font-bold text-amber-800 bg-white border border-amber-200 px-2 py-0.5 rounded-md">
                  {pendingRequest.invoiceNumber}
                </span>
              </div>
              <p className="text-xs text-amber-900/80 mt-0.5">
                {pendingRequest.planName} • {formatCurrency(pendingRequest.totalAmount)} • Validity:{' '}
                {formatShortDate(pendingRequest.billingPeriod?.start)} –{' '}
                {formatShortDate(pendingRequest.billingPeriod?.end)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`${restaurantPath('/subscription/checkout')}?invoiceId=${pendingRequest._id}`}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs"
            >
              <span>Pay Now</span>
              <FiArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setSelectedInvoice(pendingRequest)}
              className="px-3 py-2 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-900 font-bold text-xs cursor-pointer"
            >
              View Invoice
            </button>
            <button
              type="button"
              onClick={() => downloadSubscriptionInvoicePdf(pendingRequest)}
              className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FiDownload className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* Current Plan Hero Overview Card */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-slate-100">
          <div className="flex items-start gap-4">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 shadow-inner ${
                isActive
                  ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                  : isTrial
                  ? 'bg-amber-50 text-amber-600 border border-amber-200'
                  : 'bg-rose-50 text-rose-600 border border-rose-200'
              }`}
            >
              {isActive ? <FiAward className="w-7 h-7" /> : isTrial ? <FiClock className="w-7 h-7" /> : <FiLock className="w-7 h-7" />}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Current Plan
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isTrial
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-emerald-500' : isTrial ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                  />
                  {isActive ? 'Active' : isTrial ? 'Free Trial' : 'Expired'}
                </span>
              </div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                {subState.planName || planMeta.name}
              </h2>
              <p className="text-xs text-slate-500">
                Starting at <strong className="text-slate-800">{formatCurrency(799)} / month</strong> • Save up to{' '}
                <strong className="text-emerald-700">{formatCurrency(4765)}</strong> on 36-month plans
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => goToCheckout('upgrade', 'yearly')}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 transition cursor-pointer"
            >
              <FiZap className="w-3.5 h-3.5 text-amber-400" />
              <span>Upgrade Plan</span>
            </button>
            <button
              type="button"
              onClick={() => goToCheckout('renew')}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              <span>Renew Subscription</span>
              <FiArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Key Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-100 bg-slate-50/50">
          <div className="p-5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <FiCalendar className="w-3.5 h-3.5" />
              Validity
            </span>
            <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1.5">
              {startDate || endDate ? (
                <>
                  {formatShortDate(startDate)} – {formatShortDate(endDate)}
                </>
              ) : (
                '—'
              )}
            </p>
          </div>

          <div className="p-5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Next Renewal
            </span>
            <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1.5">
              {nextRenewalDate ? formatShortDate(nextRenewalDate) : '—'}
            </p>
          </div>

          <div className="p-5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Days Remaining
            </span>
            <p
              className={`text-lg font-black font-mono mt-1 ${
                daysRemaining > 7
                  ? 'text-emerald-700'
                  : daysRemaining > 0
                  ? 'text-amber-600'
                  : 'text-rose-600'
              }`}
            >
              {daysRemaining > 0 ? `${daysRemaining} days` : '0 days'}
            </p>
          </div>

          <div className="p-5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Recommended Saver
            </span>
            <button
              type="button"
              onClick={() => goToCheckout('renew', 'yearly')}
              className="mt-1 text-left group cursor-pointer"
            >
              <span className="text-xs sm:text-sm font-black text-indigo-700 group-hover:underline">
                12 Months — {formatCurrency(popularCycle?.payableAmount || 8999)}
              </span>
              <span className="block text-[10px] text-emerald-700 font-bold">
                Save {formatCurrency(popularCycle?.discount || 589)}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Included Features Grid */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-black text-slate-900">Everything Included in Craviti Pro</h3>
            <p className="text-xs text-slate-500">Full suite access with zero hidden commissions.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <FiShield className="w-3.5 h-3.5 text-emerald-600" />
            GST-ready subscription invoices
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-4">
          {planMeta.features.map((feature) => (
            <div key={feature} className="flex items-center gap-2.5 text-xs font-semibold text-slate-700">
              <span className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center shrink-0">
                <FiCheck className="w-3 h-3 stroke-[3]" />
              </span>
              <span>{feature}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Billing History */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 mb-4">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <FiFileText className="text-emerald-600" />
              <span>Billing History & Invoices</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Download or print any official subscription tax invoice.
            </p>
          </div>
          <Link
            to={restaurantPath('/subscription/invoices')}
            className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 rounded-xl border border-emerald-200 text-xs font-bold text-emerald-700 transition flex items-center gap-1.5"
          >
            <span>View All Invoices</span>
            <FiArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {subData?.billingHistory && subData.billingHistory.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold text-[10px] border-b border-slate-100">
                <tr>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Plan & Cycle</th>
                  <th className="py-3 px-4">Payment ID</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {subData.billingHistory.map((inv, i) => {
                  const statusKey = String(inv.status || 'paid').toLowerCase();
                  return (
                    <tr key={inv._id || i} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {formatShortDate(inv.date || inv.invoiceDate)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-slate-800 font-semibold block">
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
                        {formatCurrency(inv.totalAmount ?? inv.amount)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                            STATUS_STYLES[statusKey] || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {statusKey}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {statusKey === 'pending' && inv._id && (
                            <Link
                              to={`${restaurantPath('/subscription/checkout')}?invoiceId=${inv._id}`}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition"
                            >
                              Pay Now
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedInvoice(inv)}
                            title="View Invoice"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                          >
                            <FiEye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => printSubscriptionInvoicePdf(inv)}
                            title="Print Invoice"
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                          >
                            <FiPrinter className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadSubscriptionInvoicePdf(inv);
                              toast.success(`Downloaded ${inv.invoiceNumber}.pdf`);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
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
        ) : (
          <div className="text-center py-10 text-xs text-slate-400">
            No invoices yet. Renew or upgrade your plan to generate your first GST-ready invoice.
          </div>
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

export default Subscription;
