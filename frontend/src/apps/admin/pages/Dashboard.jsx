import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FiBox,
  FiCheckCircle,
  FiClock,
  FiXCircle,
  FiUsers,
  FiCreditCard,
  FiDollarSign,
  FiAlertTriangle,
  FiCalendar,
  FiArrowRight,
  FiActivity,
  FiRefreshCw,
  FiShield,
  FiServer,
  FiDatabase,
  FiWifi,
  FiSend,
  FiPlus,
  FiSliders,
} from 'react-icons/fi';
import { MdQrCodeScanner } from 'react-icons/md';
import { fetchDashboardStatsApi } from '../services/adminService';
import { formatCurrency, formatDate, safeNumber } from '../utils/formatters';
import { Skeleton } from '../components/Skeleton';
import toast from 'react-hot-toast';

export const Dashboard = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = async (showToast = false) => {
    try {
      if (showToast) setRefreshing(true);
      else setLoading(true);

      const res = await fetchDashboardStatsApi();
      if (res?.success && res.data) {
        setData(res.data);
        if (showToast) toast.success('Dashboard metrics updated');
      }
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err);
      toast.error('Failed to load dashboard metrics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const m = data?.metrics || {};
  const sys = data?.systemStatus || {};
  const recentRestaurants = data?.recentRestaurants || [];
  const recentActivity = data?.recentActivity || [];

  // Exactly 10 Metrics Cards required by Craviti Admin V2 specifications
  const metricCards = [
    {
      id: 'total',
      label: 'Total Restaurants',
      value: safeNumber(m.totalRestaurants, 0),
      desc: 'All registered tenants',
      icon: FiBox,
      color: 'bg-blue-50 text-blue-700 border-blue-200',
      to: '/admin/restaurants',
    },
    {
      id: 'verified',
      label: 'Verified Restaurants',
      value: safeNumber(m.verifiedRestaurants, 0),
      desc: 'KYC & documents approved',
      icon: FiCheckCircle,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      to: '/admin/restaurants?status=active',
    },
    {
      id: 'pending',
      label: 'Pending Verification',
      value: safeNumber(m.pendingVerification, 0),
      desc: 'Awaiting admin review',
      icon: FiClock,
      color: 'bg-amber-50 text-amber-700 border-amber-200',
      to: '/admin/restaurants?status=pending',
    },
    {
      id: 'rejected',
      label: 'Rejected Restaurants',
      value: safeNumber(m.rejectedRestaurants, 0),
      desc: 'Application rejected',
      icon: FiXCircle,
      color: 'bg-rose-50 text-rose-700 border-rose-200',
      to: '/admin/restaurants?status=suspended',
    },
    {
      id: 'trials',
      label: 'Trial Users',
      value: safeNumber(m.trialUsers, 0),
      desc: '14-day free trial',
      icon: FiUsers,
      color: 'bg-cyan-50 text-cyan-700 border-cyan-200',
      to: '/admin/subscriptions?status=trial',
    },
    {
      id: 'active_subs',
      label: 'Active Subscribers',
      value: safeNumber(m.activeSubscribers, 0),
      desc: 'Paid ₹699/yr plan',
      icon: FiCreditCard,
      color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      to: '/admin/subscriptions?status=active',
    },
    {
      id: 'expired_subs',
      label: 'Expired Subscribers',
      value: safeNumber(m.expiredSubscribers, 0),
      desc: 'Requires renewal',
      icon: FiAlertTriangle,
      color: 'bg-orange-50 text-orange-700 border-orange-200',
      to: '/admin/subscriptions?status=expired',
    },
    {
      id: 'today_reg',
      label: "Today's Registrations",
      value: safeNumber(m.todayRegistrations, 0),
      desc: 'Joined in last 24 hrs',
      icon: MdQrCodeScanner,
      color: 'bg-teal-50 text-teal-700 border-teal-200',
      to: '/admin/restaurants',
    },
    {
      id: 'revenue',
      label: 'Platform Revenue',
      value: formatCurrency(safeNumber(m.subscriptionRevenue, safeNumber(m.activeSubscribers, 0) * 699)),
      desc: 'Subscriptions only (₹699 × Paid)',
      icon: FiDollarSign,
      color: 'bg-emerald-50 text-emerald-800 border-emerald-300 font-mono',
      to: '/admin/subscriptions',
      isRevenue: true,
    },
    {
      id: 'renewals_due',
      label: 'Renewals Due (7 Days)',
      value: safeNumber(m.renewalsDue, 0),
      desc: 'Expiring this week',
      icon: FiCalendar,
      color: 'bg-purple-50 text-purple-700 border-purple-200',
      to: '/admin/subscriptions',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
              Platform Dashboard
            </h1>
            <span className="px-2 py-0.5 text-[10px] font-extrabold uppercase bg-blue-100 text-blue-700 rounded-md">
              SaaS Admin V2
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time platform overview: subscriptions, restaurant onboarding, and infrastructure telemetry.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadStats(true)}
            disabled={refreshing || loading}
            className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5"
          >
            <FiRefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            Refresh
          </button>
          <Link
            to="/admin/announcements"
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-1.5"
          >
            <FiSend className="w-3.5 h-3.5" />
            Broadcast
          </Link>
        </div>
      </div>

      {/* 10 Metrics Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-32" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {metricCards.map((card) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.id}
                whileHover={{ y: -2 }}
                onClick={() => navigate(card.to)}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      {card.label}
                    </span>
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center border ${card.color}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
                    {card.value}
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 group-hover:text-blue-600 transition-colors">
                  <span className="truncate">{card.desc}</span>
                  <FiArrowRight className="w-3 h-3 shrink-0 ml-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* System Status Widget & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* System Status Widget */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
                <FiServer className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-[#0F172A]">Platform Infrastructure Telemetry</h2>
                <p className="text-[11px] text-slate-400">Core server, database connections, and Razorpay webhook</p>
              </div>
            </div>
            <Link
              to="/admin/health"
              className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
            >
              Diagnostics <FiArrowRight className="w-3 h-3" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {/* Backend API */}
            <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Backend API</span>
                <span className="text-xs font-black text-slate-800">Node Express</span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live
              </span>
            </div>

            {/* MongoDB */}
            <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">MongoDB</span>
                <span className="text-xs font-black text-slate-800">Atlas Cluster</span>
              </div>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                sys.database === 'disconnected' ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${sys.database === 'disconnected' ? 'bg-red-500' : 'bg-emerald-500'}`} />
                {sys.database === 'disconnected' ? 'Down' : 'Connected'}
              </span>
            </div>

            {/* Socket Server */}
            <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Socket Server</span>
                <span className="text-xs font-black text-slate-800">Socket.IO WS</span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Active
              </span>
            </div>

            {/* Razorpay Webhook */}
            <div className="bg-slate-50/80 p-3 rounded-xl border border-slate-100 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Razorpay Webhook</span>
                <span className="text-xs font-black text-slate-800">HMAC-SHA256</span>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Active
              </span>
            </div>
          </div>
        </div>

        {/* Quick Actions Panel */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3 flex flex-col justify-between">
          <div className="border-b border-slate-100 pb-2.5">
            <h2 className="text-sm font-black text-[#0F172A]">Platform Quick Actions</h2>
            <p className="text-[11px] text-slate-400">Immediate operations & shortcuts</p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <Link
              to="/admin/restaurants?status=pending"
              className="p-3 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 rounded-xl font-bold text-slate-700 flex flex-col items-center justify-center text-center gap-1.5 transition-colors"
            >
              <FiCheckCircle className="w-4 h-4 text-amber-500" />
              <span>Review KYC</span>
            </Link>

            <Link
              to="/admin/announcements"
              className="p-3 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 rounded-xl font-bold text-slate-700 flex flex-col items-center justify-center text-center gap-1.5 transition-colors"
            >
              <FiSend className="w-4 h-4 text-blue-600" />
              <span>Announce</span>
            </Link>

            <Link
              to="/admin/admins"
              className="p-3 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 rounded-xl font-bold text-slate-700 flex flex-col items-center justify-center text-center gap-1.5 transition-colors"
            >
              <FiUsers className="w-4 h-4 text-purple-600" />
              <span>Manage Team</span>
            </Link>

            <Link
              to="/admin/settings"
              className="p-3 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 rounded-xl font-bold text-slate-700 flex flex-col items-center justify-center text-center gap-1.5 transition-colors"
            >
              <FiSliders className="w-4 h-4 text-slate-600" />
              <span>Settings</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Two-Column Section: Latest Registered Restaurants & Recent Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Latest Registered Restaurants */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FiBox className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-black text-[#0F172A]">Latest Registered Restaurants</h2>
            </div>
            <Link to="/admin/restaurants" className="text-xs font-bold text-blue-600 hover:text-blue-700">
              View All
            </Link>
          </div>

          {recentRestaurants.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No recent restaurant registrations found.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentRestaurants.map((r) => {
                const isVerified = r.verificationStatus === 'verified';
                const isPending = ['pending', 'under_review', 'submitted'].includes(r.verificationStatus);
                return (
                  <div key={r._id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 font-bold flex items-center justify-center shrink-0">
                        {r.logo?.url ? (
                          <img src={r.logo.url} alt="" className="w-full h-full object-cover rounded-xl" />
                        ) : (
                          r.restaurantName?.charAt(0) || 'R'
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-[#0F172A] truncate">{r.restaurantName}</p>
                        <p className="text-[11px] text-slate-400 truncate">{r.ownerName} • {r.address?.city || 'India'}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${
                          isVerified
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isPending
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {r.verificationStatus || 'pending'}
                      </span>
                      <Link
                        to={`/admin/restaurants?restaurantId=${r._id}`}
                        className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 rounded-lg text-slate-700 font-bold text-[11px] border border-slate-200 transition-colors"
                      >
                        Inspect
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Audit Activities */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FiActivity className="w-4 h-4 text-purple-600" />
              <h2 className="text-sm font-black text-[#0F172A]">Recent Platform Activity Feed</h2>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">Live Audit Trail</span>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No platform activity logged yet.</p>
          ) : (
            <div className="space-y-3">
              {recentActivity.slice(0, 6).map((log, idx) => (
                <div key={log._id || idx} className="flex items-start gap-2.5 text-xs">
                  <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-slate-700 font-medium">
                      <span className="font-bold text-[#0F172A]">{log.adminEmail || 'Admin'}</span>
                      {' '}{log.action || 'performed system update'}
                      {log.targetType ? ` on ${log.targetType}` : ''}
                    </p>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {formatDate(log.createdAt || new Date())}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default Dashboard;
