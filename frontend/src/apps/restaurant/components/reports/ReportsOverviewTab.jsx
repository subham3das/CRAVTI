import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FiDollarSign,
  FiShoppingBag,
  FiTrendingUp,
  FiRefreshCw,
  FiAward,
  FiPieChart,
  FiCreditCard,
  FiArrowRight,
  FiCalendar,
  FiActivity,
  FiAlertCircle,
} from 'react-icons/fi';
import { MdQrCode2, MdOutlinePointOfSale } from 'react-icons/md';
import toast from 'react-hot-toast';

import { Card } from '../Card';
import { Button } from '../Button';
import { Loader } from '../../../../shared/components/Loader';
import { formatCurrency } from '../../../../shared/utils/formatters';
import { useAuth } from '../../context/AuthContext';
import { fetchRestaurantAnalyticsApi } from '../../services/analyticsService';
import {
  fetchRestaurantPaymentsSummaryApi,
  fetchRestaurantPaymentMethodsApi,
  fetchRestaurantPaymentsApi,
} from '../../../../shared/services/paymentService';
import { isDesktopApp, networkMonitor, loadOfflineAnalytics } from '../../../../offline';

export const ReportsOverviewTab = ({ sharedCache, onSwitchTab }) => {
  const { restaurant } = useAuth();

  const [analytics, setAnalytics] = useState(() => sharedCache?.getAnalytics('this_month') || null);
  const [summary, setSummary] = useState(() => sharedCache?.get('paymentSummary') || null);
  const [methods, setMethods] = useState(() => sharedCache?.get('paymentMethods') || []);
  const [recentPayments, setRecentPayments] = useState(() => sharedCache?.get('paymentsSample') || []);
  const [loading, setLoading] = useState(() => !sharedCache?.getAnalytics('this_month'));
  const [refreshing, setRefreshing] = useState(false);
  const [hoveredPoint, setHoveredPoint] = useState(null);

  const loadOverview = useCallback(
    async (force = false) => {
      const desktop = isDesktopApp();
      try {
        if (!force && sharedCache?.getAnalytics('this_month') && sharedCache?.get('paymentSummary')) {
          setAnalytics(sharedCache.getAnalytics('this_month'));
          setSummary(sharedCache.get('paymentSummary'));
          setMethods(sharedCache.get('paymentMethods') || []);
          setRecentPayments(sharedCache.get('paymentsSample') || []);
          setLoading(false);
          return;
        }

        if (force) setRefreshing(true);
        else setLoading(true);

        if (desktop) {
          const offlineRes = await loadOfflineAnalytics({
            restaurantId: restaurant?._id,
            period: 'this_month',
          });
          if (offlineRes?.success && offlineRes?.data) {
            setAnalytics(offlineRes.data);
            sharedCache?.setAnalytics('this_month', offlineRes.data);
            setLoading(false);
          }

          const isOnline = await networkMonitor.verifyConnectivity();
          if (!isOnline) {
            return;
          }
        }

        const [analyticsRes, summaryRes, methodsRes, paymentsRes] = await Promise.all([
          !force && sharedCache?.getAnalytics('this_month')
            ? Promise.resolve({ success: true, data: sharedCache.getAnalytics('this_month') })
            : fetchRestaurantAnalyticsApi({ period: 'this_month' }).catch(() => null),
          !force && sharedCache?.get('paymentSummary')
            ? Promise.resolve({ success: true, data: sharedCache.get('paymentSummary') })
            : fetchRestaurantPaymentsSummaryApi().catch(() => null),
          !force && sharedCache?.get('paymentMethods')
            ? Promise.resolve({ success: true, data: { methods: sharedCache.get('paymentMethods') } })
            : fetchRestaurantPaymentMethodsApi().catch(() => null),
          !force && sharedCache?.get('paymentsSample')
            ? Promise.resolve({ success: true, data: { payments: sharedCache.get('paymentsSample') } })
            : fetchRestaurantPaymentsApi({ limit: 200, page: 1 }).catch(() => null),
        ]);

        if (analyticsRes?.success && analyticsRes?.data) {
          setAnalytics(analyticsRes.data);
          sharedCache?.setAnalytics('this_month', analyticsRes.data);
        }
        if (summaryRes?.success && summaryRes?.data) {
          setSummary(summaryRes.data);
          sharedCache?.set('paymentSummary', summaryRes.data);
        }
        if (methodsRes?.success && methodsRes?.data) {
          const list = methodsRes.data.methods || [];
          setMethods(list);
          sharedCache?.set('paymentMethods', list);
        }
        if (paymentsRes?.success && paymentsRes?.data) {
          const list = paymentsRes.data.payments || [];
          setRecentPayments(list);
          sharedCache?.set('paymentsSample', list);
        }
      } catch (err) {
        console.error('Failed to load reports overview:', err);
        toast.error('Failed to load reports overview.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [restaurant?._id, sharedCache]
  );

  useEffect(() => {
    loadOverview(false);
  }, [loadOverview]);

  // Derived metrics directly from existing API responses (zero duplicated backend calculations)
  const totalRevenue = summary?.totalRevenue ?? analytics?.totalRevenue ?? 0;
  const ordersToday = analytics?.todayOrders ?? analytics?.dailySummary?.orders ?? 0;
  const ordersThisWeek = analytics?.profitReports?.weekly?.orders ?? analytics?.weeklySummary?.orders ?? 0;
  const ordersThisMonth = analytics?.profitReports?.monthly?.orders ?? analytics?.totalOrders ?? 0;
  const averageOrderValue = analytics?.averageOrderValue ?? 0;
  const totalOrders = analytics?.totalOrders ?? 0;

  const topSellingItem = analytics?.topItems?.[0] || null;
  const topSellingCategory = analytics?.categoryPerformance?.[0] || null;
  const salesTrend = analytics?.salesTrend || [];

  // QR vs Manual breakdown from existing payment source field
  const sourceBreakdown = useMemo(() => {
    let qrCount = 0;
    let manualCount = 0;
    let qrRevenue = 0;
    let manualRevenue = 0;

    for (const p of recentPayments) {
      const amount = Number(p.amount) || 0;
      if (String(p.source || '').toUpperCase() === 'MANUAL') {
        manualCount += 1;
        manualRevenue += amount;
      } else {
        qrCount += 1;
        qrRevenue += amount;
      }
    }

    const total = qrCount + manualCount;
    return {
      qrCount,
      manualCount,
      qrRevenue,
      manualRevenue,
      total,
      qrPct: total > 0 ? Math.round((qrCount / total) * 100) : 0,
      manualPct: total > 0 ? Math.round((manualCount / total) * 100) : 0,
    };
  }, [recentPayments]);

  // Payment methods normalized (prefers /payment/methods, falls back to analytics.paymentBreakdown)
  const paymentMethodList = useMemo(() => {
    if (Array.isArray(methods) && methods.length > 0) {
      return methods;
    }
    const raw = analytics?.paymentBreakdown || [];
    const total = raw.reduce((acc, item) => acc + (Number(item.revenue) || 0), 0) || 1;
    return raw.map((item) => ({
      name: String(item.method || 'Cash').toUpperCase() === 'ONLINE' ? 'UPI / Card' : item.method || 'Cash',
      revenue: Number(item.revenue) || 0,
      count: Number(item.count) || 0,
      percentage: Math.round(((Number(item.revenue) || 0) / total) * 100),
    }));
  }, [methods, analytics?.paymentBreakdown]);

  // SVG Revenue Trend Curve (matches existing Payments / Analytics chart)
  const trendSvgPath = useMemo(() => {
    if (salesTrend.length < 2) return { path: '', area: '', points: [] };
    const maxVal = Math.max(...salesTrend.map((d) => d.revenue || 0), 100);
    const width = 800;
    const height = 220;
    const paddingX = 40;
    const paddingY = 30;

    const points = salesTrend.map((d, i) => {
      const x = paddingX + (i / (salesTrend.length - 1)) * (width - 2 * paddingX);
      const y = height - paddingY - ((d.revenue || 0) / maxVal) * (height - 2 * paddingY);
      return { x, y, ...d };
    });

    const pathD = points.reduce((acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`), '');
    const areaD = `${pathD} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`;

    return { path: pathD, area: areaD, points };
  }, [salesTrend]);

  if (loading) {
    return <Loader message="Loading reports overview..." />;
  }

  const isZeroData = totalRevenue === 0 && totalOrders === 0 && recentPayments.length === 0;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">Combined Performance Overview</h2>
          <p className="text-xs text-slate-500">
            Unified snapshot of revenue, orders, payment methods, and top performers.
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => loadOverview(true)}
          disabled={refreshing}
          leftIcon={FiRefreshCw}
          className={refreshing ? 'animate-spin' : ''}
        >
          {refreshing ? 'Syncing...' : 'Refresh'}
        </Button>
      </div>

      {/* Empty State */}
      {isZeroData && (
        <div className="bg-amber-50/80 border border-amber-200/80 rounded-2xl p-5 flex items-start gap-3.5">
          <FiAlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-900">No report data yet</h3>
            <p className="text-xs text-amber-700 mt-0.5">
              Completed QR orders and manual counter bills will populate revenue charts, order volumes, and top sellers here automatically.
            </p>
          </div>
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <Card padding="p-4" className="bg-white border border-slate-100 hover:border-slate-200 transition-all shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Revenue</span>
            <FiDollarSign className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {formatCurrency(totalRevenue)}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">Completed orders</span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 hover:border-slate-200 transition-all shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Orders Today</span>
            <FiActivity className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-lg sm:text-xl font-black text-[#16A34A] mt-1.5 font-display">
            {ordersToday}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">Placed today</span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 hover:border-slate-200 transition-all shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Orders This Week</span>
            <FiCalendar className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {ordersThisWeek}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">Completed this week</span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 hover:border-slate-200 transition-all shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Orders This Month</span>
            <FiCalendar className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {ordersThisMonth}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">Current month</span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 hover:border-slate-200 transition-all shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Avg Order Value</span>
            <FiTrendingUp className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {formatCurrency(averageOrderValue)}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">Average bill size</span>
        </Card>

        <Card padding="p-4" className="bg-white border border-slate-100 hover:border-slate-200 transition-all shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total Orders</span>
            <FiShoppingBag className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-lg sm:text-xl font-black text-slate-900 mt-1.5 font-display">
            {totalOrders}
          </p>
          <span className="text-[10px] text-slate-400 mt-1 block">This month period</span>
        </Card>
      </div>

      {/* Revenue Trend Chart + Top Performers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card padding="p-5 space-y-4" className="lg:col-span-2 bg-white border border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <FiTrendingUp className="w-4 h-4 text-[#16A34A]" />
                Revenue Trend (This Month)
              </h3>
              <p className="text-xs text-slate-400">Daily sales performance from completed orders</p>
            </div>
            {hoveredPoint && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                <span>{hoveredPoint.label}:</span>
                <span className="text-emerald-400">{formatCurrency(hoveredPoint.revenue)}</span>
                <span className="text-slate-400 font-normal">({hoveredPoint.orders} orders)</span>
              </div>
            )}
          </div>

          {salesTrend.length < 2 ? (
            <div className="h-56 flex flex-col items-center justify-center text-slate-400 text-xs">
              <FiTrendingUp className="w-8 h-8 mb-2 text-slate-300" />
              <span>Not enough daily data yet to draw a trend curve.</span>
            </div>
          ) : (
            <div className="relative w-full overflow-hidden">
              <svg viewBox="0 0 800 220" className="w-full h-56 overflow-visible">
                <defs>
                  <linearGradient id="overviewRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#16A34A" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#16A34A" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                <line x1="40" y1="30" x2="760" y2="30" stroke="#f1f5f9" strokeDasharray="4 4" />
                <line x1="40" y1="90" x2="760" y2="90" stroke="#f1f5f9" strokeDasharray="4 4" />
                <line x1="40" y1="150" x2="760" y2="150" stroke="#f1f5f9" strokeDasharray="4 4" />
                <line x1="40" y1="190" x2="760" y2="190" stroke="#e2e8f0" />

                {trendSvgPath.area && <path d={trendSvgPath.area} fill="url(#overviewRevGrad)" />}
                {trendSvgPath.path && (
                  <path
                    d={trendSvgPath.path}
                    fill="none"
                    stroke="#16A34A"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {trendSvgPath.points.map((pt, idx) => (
                  <g
                    key={idx}
                    className="cursor-pointer group"
                    onMouseEnter={() => setHoveredPoint(pt)}
                    onMouseLeave={() => setHoveredPoint(null)}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="4.5"
                      className="fill-white stroke-[#16A34A] stroke-2 transition-transform group-hover:scale-150"
                    />
                    <text
                      x={pt.x}
                      y="208"
                      textAnchor="middle"
                      className="text-[9px] font-bold fill-slate-400 select-none"
                    >
                      {pt.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}
        </Card>

        {/* Top Selling Item & Category */}
        <div className="space-y-4">
          <Card padding="p-5 space-y-3" className="bg-white border border-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <FiAward className="w-4 h-4 text-amber-500" />
                Top Selling Item
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/70">
                #1 Dish
              </span>
            </div>
            {topSellingItem ? (
              <div className="space-y-1">
                <p className="text-base font-black text-slate-900 truncate">{topSellingItem.name}</p>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{topSellingItem.orders} sold</span>
                  <span className="font-extrabold text-[#16A34A]">{formatCurrency(topSellingItem.revenue)}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No item sales recorded yet.</p>
            )}
          </Card>

          <Card padding="p-5 space-y-3" className="bg-white border border-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <FiPieChart className="w-4 h-4 text-purple-600" />
                Top Selling Category
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200/70">
                Leader
              </span>
            </div>
            {topSellingCategory ? (
              <div className="space-y-1">
                <p className="text-base font-black text-slate-900 truncate">{topSellingCategory.category}</p>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{topSellingCategory.orders} items</span>
                  <span className="font-extrabold text-[#16A34A]">{formatCurrency(topSellingCategory.revenue)}</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No category revenue recorded yet.</p>
            )}
          </Card>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSwitchTab?.('analytics')}
              className="p-3 rounded-xl bg-white hover:bg-emerald-50/60 border border-slate-200 hover:border-emerald-200 text-xs font-bold text-slate-700 hover:text-[#16A34A] flex items-center justify-between transition-all cursor-pointer"
            >
              <span>Full Analytics</span>
              <FiArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab?.('finance')}
              className="p-3 rounded-xl bg-white hover:bg-emerald-50/60 border border-slate-200 hover:border-emerald-200 text-xs font-bold text-slate-700 hover:text-[#16A34A] flex items-center justify-between transition-all cursor-pointer"
            >
              <span>Finance Details</span>
              <FiArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* QR Orders vs Manual Orders + Payment Method Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* QR vs Manual Orders */}
        <Card padding="p-5 space-y-4" className="bg-white border border-slate-100">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <MdQrCode2 className="w-4 h-4 text-[#16A34A]" />
              QR Orders vs Manual Orders
            </h3>
            <p className="text-xs text-slate-400">
              Channel split across recent recorded orders ({sourceBreakdown.total} transactions)
            </p>
          </div>

          {sourceBreakdown.total === 0 ? (
            <div className="h-36 flex flex-col items-center justify-center text-slate-400 text-xs">
              <MdOutlinePointOfSale className="w-8 h-8 mb-2 text-slate-300" />
              <span>No QR or Manual orders recorded yet.</span>
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" />
                    QR Orders
                  </span>
                  <span>
                    {sourceBreakdown.qrCount} orders · {formatCurrency(sourceBreakdown.qrRevenue)}{' '}
                    <span className="text-slate-400 font-normal">({sourceBreakdown.qrPct}%)</span>
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-[#16A34A]" style={{ width: `${sourceBreakdown.qrPct}%` }} />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    Manual POS Orders
                  </span>
                  <span>
                    {sourceBreakdown.manualCount} orders · {formatCurrency(sourceBreakdown.manualRevenue)}{' '}
                    <span className="text-slate-400 font-normal">({sourceBreakdown.manualPct}%)</span>
                  </span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${sourceBreakdown.manualPct}%` }} />
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* Payment Method Breakdown */}
        <Card padding="p-5 space-y-4" className="bg-white border border-slate-100">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <FiCreditCard className="w-4 h-4 text-purple-600" />
              Payment Method Breakdown
            </h3>
            <p className="text-xs text-slate-400">Cash, UPI, and Card totals recorded at counter</p>
          </div>

          {paymentMethodList.length === 0 ? (
            <div className="h-36 flex flex-col items-center justify-center text-slate-400 text-xs">
              <FiCreditCard className="w-8 h-8 mb-2 text-slate-300" />
              <span>No payment method records yet.</span>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {paymentMethodList.map((m, idx) => {
                const colors = ['bg-emerald-600', 'bg-indigo-600', 'bg-blue-500', 'bg-amber-500', 'bg-rose-500'];
                const color = colors[idx % colors.length];
                return (
                  <div key={m.name} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold text-slate-700">
                      <span>{m.name}</span>
                      <span className="flex items-center gap-1.5">
                        <span className="text-slate-900">{formatCurrency(m.revenue)}</span>
                        <span className="text-slate-400 font-normal">({m.percentage}%)</span>
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${color}`} style={{ width: `${m.percentage}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};

export default ReportsOverviewTab;
