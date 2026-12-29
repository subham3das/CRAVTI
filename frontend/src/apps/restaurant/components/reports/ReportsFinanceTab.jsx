import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiDollarSign,
  FiCreditCard,
  FiClock,
  FiCheckCircle,
  FiDownload,
  FiRefreshCw,
  FiFileText,
  FiZap,
  FiSearch,
  FiPercent,
  FiTrendingUp,
  FiLayers,
} from 'react-icons/fi';
import toast from 'react-hot-toast';

import { Card } from '../Card';
import { Button } from '../Button';
import { Pagination } from '../Pagination';
import { Loader } from '../../../../shared/components/Loader';
import { formatCurrency, formatDate } from '../../../../shared/utils/formatters';
import { restaurantPath } from '../../../../shared/utils/appPaths';
import { useSettings } from '../../context/SettingsContext';
import {
  fetchRestaurantFinanceOverviewApi,
  fetchRestaurantSettlementsApi,
  fetchRestaurantInvoicesApi,
  exportRestaurantSettlementReportApi,
} from '../../services/financeService';
import {
  fetchRestaurantPaymentsApi,
  fetchRestaurantPaymentMethodsApi,
  exportRestaurantPaymentsCsvApi,
} from '../../../../shared/services/paymentService';
import { fetchRestaurantAnalyticsApi } from '../../services/analyticsService';

export const ReportsFinanceTab = ({ sharedCache }) => {
  const navigate = useNavigate();
  const { settings } = useSettings();

  const [subTab, setSubTab] = useState('records'); // 'records' | 'settlements' | 'invoices'
  const [loading, setLoading] = useState(() => !sharedCache?.get('financeOverview'));
  const [refreshing, setRefreshing] = useState(false);

  // Finance state (from existing Finance.jsx APIs)
  const [overview, setOverview] = useState(() => sharedCache?.get('financeOverview') || { wallet: {}, subscription: {} });
  const [settlements, setSettlements] = useState(() => sharedCache?.get('financeSettlements') || []);
  const [invoices, setInvoices] = useState(() => sharedCache?.get('financeInvoices') || []);

  // Financial summaries reused from existing Analytics API (shared cache avoids duplicate calls)
  const [analytics, setAnalytics] = useState(() => sharedCache?.getAnalytics('this_month') || null);
  const [methods, setMethods] = useState(() => sharedCache?.get('paymentMethods') || []);

  // Payment records table state (from existing Payments.jsx APIs)
  const [dateFilter, setDateFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [paymentsData, setPaymentsData] = useState({ payments: [], pagination: { total: 0, totalPages: 1 } });
  const [paymentsLoading, setPaymentsLoading] = useState(false);

  const [exportingSettlements, setExportingSettlements] = useState(false);
  const [exportingPayments, setExportingPayments] = useState(false);

  const loadFinanceSummary = useCallback(
    async (force = false) => {
      try {
        if (force) setRefreshing(true);
        else if (!sharedCache?.get('financeOverview')) setLoading(true);

        const [overviewRes, settlementsRes, invoicesRes, analyticsRes, methodsRes] = await Promise.all([
          !force && sharedCache?.get('financeOverview')
            ? Promise.resolve({ success: true, ...sharedCache.get('financeOverview') })
            : fetchRestaurantFinanceOverviewApi().catch(() => null),
          !force && sharedCache?.get('financeSettlements')
            ? Promise.resolve({ success: true, settlements: sharedCache.get('financeSettlements') })
            : fetchRestaurantSettlementsApi({ limit: 50 }).catch(() => null),
          !force && sharedCache?.get('financeInvoices')
            ? Promise.resolve({ success: true, invoices: sharedCache.get('financeInvoices') })
            : fetchRestaurantInvoicesApi().catch(() => null),
          !force && sharedCache?.getAnalytics('this_month')
            ? Promise.resolve({ success: true, data: sharedCache.getAnalytics('this_month') })
            : fetchRestaurantAnalyticsApi({ period: 'this_month' }).catch(() => null),
          !force && sharedCache?.get('paymentMethods')
            ? Promise.resolve({ success: true, data: { methods: sharedCache.get('paymentMethods') } })
            : fetchRestaurantPaymentMethodsApi().catch(() => null),
        ]);

        if (overviewRes?.success) {
          setOverview(overviewRes);
          sharedCache?.set('financeOverview', overviewRes);
        }
        if (settlementsRes?.success) {
          const list = settlementsRes.settlements || [];
          setSettlements(list);
          sharedCache?.set('financeSettlements', list);
        }
        if (invoicesRes?.success) {
          const list = invoicesRes.invoices || [];
          setInvoices(list);
          sharedCache?.set('financeInvoices', list);
        }
        if (analyticsRes?.success && analyticsRes?.data) {
          setAnalytics(analyticsRes.data);
          sharedCache?.setAnalytics('this_month', analyticsRes.data);
        }
        if (methodsRes?.success && methodsRes?.data) {
          const list = methodsRes.data.methods || [];
          setMethods(list);
          sharedCache?.set('paymentMethods', list);
        }
      } catch (err) {
        console.error('Failed to load finance data:', err);
        toast.error('Failed to load finance data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [sharedCache]
  );

  const loadPayments = useCallback(async () => {
    try {
      setPaymentsLoading(true);
      const res = await fetchRestaurantPaymentsApi({
        filter: dateFilter,
        status: statusFilter,
        source: sourceFilter === 'all' ? undefined : sourceFilter,
        search: searchQuery,
        page: currentPage,
        limit: 15,
      });
      if (res?.success && res?.data) {
        setPaymentsData(res.data);
      }
    } catch (err) {
      console.error('Failed to load payment records:', err);
    } finally {
      setPaymentsLoading(false);
    }
  }, [dateFilter, statusFilter, sourceFilter, searchQuery, currentPage]);

  useEffect(() => {
    loadFinanceSummary(false);
  }, [loadFinanceSummary]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleExportSettlementsCSV = async () => {
    try {
      setExportingSettlements(true);
      const blob = await exportRestaurantSettlementReportApi();
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `settlements_report_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Settlement report downloaded.');
    } catch (err) {
      toast.error('Export failed: ' + err.message);
    } finally {
      setExportingSettlements(false);
    }
  };

  const handleExportPaymentsCSV = async () => {
    try {
      setExportingPayments(true);
      const blob = await exportRestaurantPaymentsCsvApi({
        filter: dateFilter,
        status: statusFilter,
        search: searchQuery,
      });
      const url = window.URL.createObjectURL(new Blob([blob], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Craviti_Payments_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('Payments CSV statement downloaded.');
    } catch (err) {
      toast.error('Failed to export payments CSV.');
    } finally {
      setExportingPayments(false);
    }
  };

  if (loading) {
    return <Loader message="Loading financial summary & payment records..." />;
  }

  const wallet = overview.wallet || {};
  const subscription = overview.subscription || {};

  const profitSummary = analytics?.profitSummary || {
    totalRevenue: 0,
    totalCost: 0,
    totalProfit: 0,
    profitMargin: 0,
  };
  const profitReports = analytics?.profitReports || {};
  const dailyReport = profitReports.daily || { revenue: 0, cost: 0, profit: 0, margin: 0, orders: 0 };
  const weeklyReport = profitReports.weekly || { revenue: 0, cost: 0, profit: 0, margin: 0, orders: 0 };
  const monthlyReport = profitReports.monthly || { revenue: 0, cost: 0, profit: 0, margin: 0, orders: 0 };
  const discountAnalysis = analytics?.discountAnalysis || { totalDiscounts: 0, discountedOrders: 0, avgDiscount: 0 };
  const monthlySummary = analytics?.monthlySummary || { revenue: 0, orders: 0, netEarnings: 0, taxes: 0 };

  const revenueVal = analytics?.totalRevenue ?? 0;
  const gstVal = monthlySummary.taxes ?? 0;
  const discountsVal = discountAnalysis.totalDiscounts ?? 0;
  const costBarMax = Math.max(profitSummary.totalRevenue || 0, profitSummary.totalCost || 0, 1);

  const serviceChargeLabel = settings?.serviceChargeEnabled
    ? settings.serviceChargeType === 'percentage'
      ? `${settings.serviceChargeValue || 0}%`
      : formatCurrency(settings.serviceChargeValue || 0)
    : 'Disabled';

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Finance, Taxes &amp; Counter Payments</h2>
          <p className="text-xs text-slate-500">
            Revenue, GST, service charges, discounts, profit, payment method totals, and billing records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              loadFinanceSummary(true);
              loadPayments();
            }}
            disabled={refreshing}
            leftIcon={FiRefreshCw}
            className={refreshing ? 'animate-spin' : ''}
          >
            {refreshing ? 'Syncing...' : 'Refresh'}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={handleExportSettlementsCSV}
            disabled={exportingSettlements}
            leftIcon={FiDownload}
          >
            {exportingSettlements ? 'Exporting...' : 'Export Finance CSV'}
          </Button>
        </div>
      </div>

      {/* Financial Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <Card padding="p-4" className="bg-white border border-slate-100 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Revenue</span>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {formatCurrency(revenueVal)}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">This month completed</span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">GST / Taxes</span>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {formatCurrency(gstVal)}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">
            {settings?.gstEnabled === false ? 'GST Disabled' : `Configured: ${settings?.gstPercentage ?? 5}%`}
          </span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Service Charge</span>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {serviceChargeLabel}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">
            {settings?.serviceChargeEnabled ? 'Active on new bills' : 'Currently OFF'}
          </span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Discounts</span>
          <p className="text-lg sm:text-xl font-black text-rose-600 mt-1.5 font-display">
            {formatCurrency(discountsVal)}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">
            {discountAnalysis.discountedOrders || 0} discounted orders
          </span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Profit</span>
          <p
            className={`text-lg sm:text-xl font-black mt-1.5 font-display ${
              profitSummary.totalProfit >= 0 ? 'text-[#16A34A]' : 'text-rose-600'
            }`}
          >
            {formatCurrency(profitSummary.totalProfit)}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">Selling − Cost</span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Profit Margin</span>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {profitSummary.profitMargin || 0}%
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">Net margin rate</span>
        </Card>
      </div>

      {/* Cost vs Selling Price + Payment Method Totals + Subscription */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cost vs Selling Price */}
        <Card padding="p-5 h-full flex flex-col gap-4" className="bg-white border border-slate-100">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <FiTrendingUp className="w-4 h-4 text-[#16A34A]" />
              Cost vs Selling Price
            </h3>
            <p className="text-xs text-slate-400">Completed orders comparison (this month)</p>
          </div>

          <div className="space-y-3 text-xs flex-1 flex flex-col justify-center">
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-slate-700">
                <span>Selling Price Revenue</span>
                <span className="text-[#16A34A]">{formatCurrency(profitSummary.totalRevenue)}</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#16A34A]"
                  style={{ width: `${Math.round(((profitSummary.totalRevenue || 0) / costBarMax) * 100)}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between font-bold text-slate-700">
                <span>Total Item Cost</span>
                <span className="text-rose-600">{formatCurrency(profitSummary.totalCost)}</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-rose-500"
                  style={{ width: `${Math.round(((profitSummary.totalCost || 0) / costBarMax) * 100)}%` }}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-between items-center font-bold">
              <span className="text-slate-600">Net Profit</span>
              <span className={profitSummary.totalProfit >= 0 ? 'text-[#16A34A]' : 'text-rose-600'}>
                {formatCurrency(profitSummary.totalProfit)} ({profitSummary.profitMargin || 0}%)
              </span>
            </div>
          </div>
        </Card>

        {/* Payment Method Totals */}
        <Card padding="p-5 h-full flex flex-col gap-4" className="bg-white border border-slate-100">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <FiCreditCard className="w-4 h-4 text-purple-600" />
              Payment Method Totals
            </h3>
            <p className="text-xs text-slate-400">Cash, UPI, and Card collected at counter</p>
          </div>

          {methods.length === 0 ? (
            <div className="py-8 text-center text-slate-400 text-xs flex-1 flex items-center justify-center">
              No payment method totals recorded yet.
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {methods.map((m, idx) => {
                const colors = ['bg-emerald-600', 'bg-indigo-600', 'bg-blue-500', 'bg-amber-500'];
                return (
                  <div key={m.name} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold text-slate-700">
                      <span>{m.name}</span>
                      <span>
                        {formatCurrency(m.revenue)}{' '}
                        <span className="text-slate-400 font-normal">({m.percentage}%)</span>
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${colors[idx % colors.length]}`} style={{ width: `${m.percentage}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Active Plan Card (Plan, Days Left, Renew) */}
        <Card padding="p-5 h-full flex flex-col justify-between gap-5" className="bg-white border border-slate-100">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <FiZap className="w-4 h-4 text-indigo-600 shrink-0" />
                Active Plan
              </h3>
              <span
                className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md shrink-0 ${
                  subscription.status === 'active'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                    : 'bg-blue-50 text-blue-700 border border-blue-100'
                }`}
              >
                {subscription.status || 'trial'}
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-xl font-black text-slate-900 font-display">
                {subscription.planName || 'Free Trial'}
              </p>
              {(() => {
                const rawDays =
                  subscription.daysRemaining ??
                  subscription.trialDaysRemaining ??
                  null;
                const daysLeft =
                  typeof rawDays === 'number' && Number.isFinite(rawDays)
                    ? Math.max(0, Math.floor(rawDays))
                    : null;

                if (daysLeft === null) {
                  return <p className="text-xs font-semibold text-slate-400">Active subscription</p>;
                }
                if (daysLeft === 0) {
                  return <p className="text-xs font-bold text-rose-600">Expired</p>;
                }
                return (
                  <p className={`text-xs font-bold ${daysLeft <= 7 ? 'text-amber-600' : 'text-[#16A34A]'}`}>
                    {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left
                  </p>
                );
              })()}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate(restaurantPath('/subscription'))}
            className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Renew
          </button>
        </Card>
      </div>

      {/* Daily / Weekly / Monthly Reports */}
      <div className="space-y-3">
        <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
          <FiLayers className="w-4 h-4 text-indigo-600" />
          Daily / Weekly / Monthly Reports
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: 'Daily Report', data: dailyReport, extra: `${dailyReport.orders || 0} orders` },
            { label: 'Weekly Report', data: weeklyReport, extra: `${weeklyReport.orders || 0} orders` },
            { label: 'Monthly Report', data: monthlyReport, extra: `GST: ${formatCurrency(monthlySummary.taxes || 0)}` },
          ].map((row) => (
            <Card key={row.label} padding="p-4 space-y-2" className="bg-white border border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">{row.label}</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#16A34A]">
                  {row.data.margin || 0}% margin
                </span>
              </div>
              <p className="text-lg font-black text-[#16A34A]">{formatCurrency(row.data.profit || 0)}</p>
              <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                <span>Rev: {formatCurrency(row.data.revenue || 0)}</span>
                <span>Cost: {formatCurrency(row.data.cost || 0)}</span>
                <span>{row.extra}</span>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* Sub-tabs: Payment Records | Settlement Ledger | Platform Invoices */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto scrollbar-none">
          {[
            { id: 'records', label: 'Payment Records', icon: FiDollarSign },
            { id: 'settlements', label: 'Settlement Ledger', icon: FiCreditCard },
            { id: 'invoices', label: 'Platform Invoices', icon: FiFileText },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`flex items-center gap-2 py-3 px-4 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition cursor-pointer ${
                  subTab === t.id
                    ? 'border-[#16A34A] text-[#16A34A]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Sub-tab 1: Counter Payment Records */}
        {subTab === 'records' && (
          <Card padding="p-5 space-y-4" className="bg-white border border-slate-100">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900">Recent Payment Transactions</h3>
                <p className="text-xs text-slate-400">Cash, UPI, and Card payment logs across QR and Manual bills</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <FiSearch className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 w-3.5 h-3.5" />
                  <input
                    type="text"
                    placeholder="Search Payment, Order, Guest..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="text-xs pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#16A34A] w-48"
                  />
                </div>

                <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-bold">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: 'Week' },
                    { id: 'month', label: 'Month' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setDateFilter(f.id);
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                        dateFilter === f.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <select
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="text-xs py-1.5 px-2.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-700"
                >
                  <option value="all">All Sources</option>
                  <option value="QR">QR Orders</option>
                  <option value="MANUAL">Manual Bills</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="text-xs py-1.5 px-2.5 rounded-xl border border-slate-200 bg-white font-bold text-slate-700"
                >
                  <option value="all">All Statuses</option>
                  <option value="success">Success</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                </select>

                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleExportPaymentsCSV}
                  disabled={exportingPayments}
                  leftIcon={FiDownload}
                >
                  {exportingPayments ? 'Exporting...' : 'CSV'}
                </Button>
              </div>
            </div>

            {paymentsLoading ? (
              <div className="py-10 text-center text-slate-400 text-xs">Loading transactions...</div>
            ) : (paymentsData.payments || []).length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                <FiCreditCard className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                No payment transactions found matching the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-400 uppercase text-[10px] tracking-wider">
                      <th className="pb-2.5 font-bold">Source</th>
                      <th className="pb-2.5 font-bold">Payment ID</th>
                      <th className="pb-2.5 font-bold">Order ID</th>
                      <th className="pb-2.5 font-bold">Customer</th>
                      <th className="pb-2.5 font-bold">Table</th>
                      <th className="pb-2.5 font-bold">Mode</th>
                      <th className="pb-2.5 font-bold">Status</th>
                      <th className="pb-2.5 font-bold text-right">Amount</th>
                      <th className="pb-2.5 font-bold text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {paymentsData.payments.map((p) => (
                      <tr key={p.paymentId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5">
                          <span
                            className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-md ${
                              p.source === 'MANUAL'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                            }`}
                          >
                            {p.source === 'MANUAL' ? 'Manual POS' : 'QR Order'}
                          </span>
                        </td>
                        <td className="py-2.5 font-bold text-slate-900 font-mono text-[11px]">{p.paymentId}</td>
                        <td className="py-2.5 font-extrabold text-slate-800">{p.orderId}</td>
                        <td className="py-2.5 font-medium text-slate-600">{p.customer}</td>
                        <td className="py-2.5 font-bold text-slate-700">{p.table}</td>
                        <td className="py-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[10px]">
                            {p.paymentMode}
                          </span>
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              p.status === 'Success'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : p.status === 'Refunded'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {p.status === 'Success' && <FiCheckCircle className="w-2.5 h-2.5" />}
                            {p.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-black text-slate-900">
                          {formatCurrency(p.amount)}
                        </td>
                        <td className="py-2.5 text-right text-slate-400 font-medium">
                          {formatDate(p.time)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {paymentsData.pagination?.totalPages > 1 && (
              <div className="pt-2 border-t border-slate-100 flex justify-end">
                <Pagination
                  currentPage={currentPage}
                  totalPages={paymentsData.pagination.totalPages}
                  onPageChange={(page) => setCurrentPage(page)}
                />
              </div>
            )}
          </Card>
        )}

        {/* Sub-tab 2: Settlement Ledger (preserved from Finance.jsx) */}
        {subTab === 'settlements' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Order Settlements</h3>
              <p className="text-xs text-slate-400">
                Ledger of recorded orders, fees, and net amounts.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                    <th className="py-3 px-4">Settlement ID</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Gross Sales</th>
                    <th className="py-3 px-4">Platform Fee</th>
                    <th className="py-3 px-4">Net Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {settlements.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="py-8 text-center text-slate-400">No settlement history found yet.</td>
                    </tr>
                  ) : (
                    settlements.map((s) => (
                      <tr key={s._id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4 font-mono font-medium text-slate-900">{s.settlementId}</td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDate(s.createdAt)}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{formatCurrency(s.grossAmount)}</td>
                        <td className="py-3.5 px-4 text-blue-600">
                          -{formatCurrency(s.platformCommission || s.commissionAmount)}
                          <span className="text-[10px] text-slate-400 ml-1">({s.commissionRate}%)</span>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[#16A34A]">
                          {formatCurrency(s.netAmount || s.amount)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 text-[10px] font-semibold uppercase rounded-md ${
                              s.status === 'completed' || s.status === 'paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                : s.status === 'approved' || s.status === 'processing'
                                ? 'bg-blue-50 text-blue-700 border border-blue-100'
                                : 'bg-amber-50 text-amber-700 border border-amber-100'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-500">{s.utr || '--'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Sub-tab 3: Platform Invoices (preserved from Finance.jsx) */}
        {subTab === 'invoices' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900">Subscription &amp; Platform Invoices</h3>
              <p className="text-xs text-slate-400">
                Tax invoices for Craviti SaaS subscription and software license fees.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Plan</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Payment Method</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="py-8 text-center text-slate-400">No invoices issued yet.</td>
                    </tr>
                  ) : (
                    invoices.map((inv) => (
                      <tr key={inv._id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4 font-mono font-medium text-slate-900">{inv.invoiceNumber}</td>
                        <td className="py-3.5 px-4 font-medium text-slate-800">{inv.planName}</td>
                        <td className="py-3.5 px-4 text-slate-500">{formatDate(inv.invoiceDate || inv.createdAt)}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{formatCurrency(inv.totalAmount)}</td>
                        <td className="py-3.5 px-4 capitalize text-slate-600">{inv.paymentMethod}</td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex px-2 py-0.5 text-[10px] font-semibold uppercase rounded-md bg-emerald-50 text-emerald-700">
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReportsFinanceTab;
