import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiSearch,
  FiFilter,
  FiCheckCircle,
  FiSlash,
  FiExternalLink,
  FiMoreVertical,
  FiPhone,
  FiMail,
  FiMapPin,
  FiClock,
  FiX,
  FiShield,
  FiCreditCard,
  FiAlertTriangle,
  FiBox,
  FiFileText,
  FiActivity,
  FiRefreshCw,
  FiCheck,
  FiXCircle,
} from 'react-icons/fi';
import { MdQrCodeScanner } from 'react-icons/md';
import {
  fetchRestaurantsApi,
  fetchRestaurantDetailsFullApi,
  verifyRestaurantApi,
  toggleRestaurantStatusApi,
} from '../services/adminService';
import { formatDate, safeString, formatCurrency } from '../utils/formatters';
import { TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import toast from 'react-hot-toast';

export const Restaurants = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [restaurants, setRestaurants] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [activeFilterTab, setActiveFilterTab] = useState(searchParams.get('status') || 'all');
  const [page, setPage] = useState(1);

  // Detail Drawer State
  const [selectedRestaurantId, setSelectedRestaurantId] = useState(searchParams.get('restaurantId') || null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState('profile');

  // Action Modals State
  const [actionModal, setActionModal] = useState({
    open: false,
    action: '', // 'verify' | 'reject' | 'suspend' | 'activate'
    reason: '',
    submitting: false,
  });

  const loadRestaurants = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchRestaurantsApi({
        search,
        status: activeFilterTab,
        page,
        limit: 12,
      });
      if (res?.success && res.data) {
        setRestaurants(res.data.restaurants || []);
        setPagination(res.data.pagination || { page: 1, pages: 1, total: 0 });
      }
    } catch (err) {
      console.error('Failed to load restaurants:', err);
      toast.error('Failed to load restaurants');
    } finally {
      setLoading(false);
    }
  }, [search, activeFilterTab, page]);

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  // Open Drawer if restaurantId is in URL
  useEffect(() => {
    const urlRestId = searchParams.get('restaurantId');
    if (urlRestId) {
      handleOpenDetails(urlRestId);
    }
  }, [searchParams]);

  const handleOpenDetails = async (id) => {
    setSelectedRestaurantId(id);
    setDrawerOpen(true);
    setActiveDrawerTab('profile');
    try {
      setDetailLoading(true);
      const res = await fetchRestaurantDetailsFullApi(id);
      if (res?.success && res.data) {
        setDetailData(res.data);
      }
    } catch (err) {
      toast.error('Failed to load restaurant details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCloseDrawer = () => {
    setDrawerOpen(false);
    setSelectedRestaurantId(null);
    setDetailData(null);
    // Remove query param if present
    if (searchParams.get('restaurantId')) {
      searchParams.delete('restaurantId');
      setSearchParams(searchParams);
    }
  };

  const handleExecuteAction = async () => {
    if (!selectedRestaurantId || !actionModal.action) return;

    try {
      setActionModal((prev) => ({ ...prev, submitting: true }));

      if (actionModal.action === 'verify') {
        const res = await verifyRestaurantApi(selectedRestaurantId, 'verified', actionModal.reason || 'Approved by platform administrator');
        if (res?.success) toast.success('Restaurant verified & approved successfully');
      } else if (actionModal.action === 'reject') {
        const res = await verifyRestaurantApi(selectedRestaurantId, 'rejected', actionModal.reason || 'Documents could not be verified');
        if (res?.success) toast.success('Restaurant application marked as rejected');
      } else if (actionModal.action === 'suspend') {
        const res = await toggleRestaurantStatusApi(selectedRestaurantId, true, actionModal.reason || 'Suspended by admin');
        if (res?.success) toast.success('Restaurant suspended');
      } else if (actionModal.action === 'activate') {
        const res = await toggleRestaurantStatusApi(selectedRestaurantId, false, actionModal.reason || 'Reactivated by admin');
        if (res?.success) toast.success('Restaurant reactivated');
      }

      setActionModal({ open: false, action: '', reason: '', submitting: false });
      // Reload both list and drawer
      loadRestaurants();
      if (selectedRestaurantId) {
        handleOpenDetails(selectedRestaurantId);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Operation failed');
      setActionModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const filterTabs = [
    { id: 'all', label: 'All Restaurants' },
    { id: 'active', label: 'Active' },
    { id: 'suspended', label: 'Suspended' },
    { id: 'pending', label: 'Pending Verification' },
    { id: 'trial', label: 'Trial' },
    { id: 'subscribed', label: 'Subscribed (₹699/yr)' },
    { id: 'expired', label: 'Expired' },
  ];

  const r = detailData?.restaurant || {};
  const stats = detailData?.stats || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-[#0F172A] tracking-tight">
            Restaurants & Merchant Accounts
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Total {pagination.total} registered restaurants on Craviti. Manage KYC approvals, Route accounts, and subscriptions.
          </p>
        </div>

        <button
          type="button"
          onClick={loadRestaurants}
          className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <FiRefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
        {/* Search */}
        <div className="relative">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search by restaurant name, owner email, city, or phone..."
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
          {filterTabs.map((tab) => {
            const isActive = activeFilterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveFilterTab(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Production Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {loading ? (
          <TableSkeleton rows={8} cols={7} />
        ) : restaurants.length === 0 ? (
          <EmptyState
            icon={FiBox}
            title="No restaurants found"
            description="No restaurant matches your active search query or filter selection."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                  <th className="py-3 px-4">Restaurant</th>
                  <th className="py-3 px-4">Owner & Contact</th>
                  <th className="py-3 px-4">City</th>
                  <th className="py-3 px-4">Joined Date</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4">Subscription</th>
                  <th className="py-3 px-4">Linked Route Account</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {restaurants.map((item) => {
                  const isVerified = item.verificationStatus === 'verified';
                  const isPending = ['pending', 'under_review', 'submitted'].includes(item.verificationStatus);
                  const isSuspended = item.isDeleted;
                  const subStatus = item.subscription?.status || 'trial';
                  const hasRouteLinked = Boolean(item.linkedAccountId && item.linkedAccountId.trim());

                  return (
                    <tr
                      key={item._id}
                      onClick={() => handleOpenDetails(item._id)}
                      className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                    >
                      {/* Restaurant */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 font-black flex items-center justify-center shrink-0 border border-slate-200/80 overflow-hidden">
                            {item.logo?.url ? (
                              <img src={item.logo.url} alt="" className="w-full h-full object-cover" />
                            ) : (
                              item.restaurantName?.charAt(0) || 'R'
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-[#0F172A] truncate group-hover:text-blue-600 transition-colors">
                              {item.restaurantName}
                            </p>
                            <span className="text-[10px] text-slate-400 font-mono block truncate">
                              /{item.slug || 'menu'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Owner */}
                      <td className="py-3.5 px-4">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{item.ownerName}</p>
                          <p className="text-[11px] text-slate-400 truncate">{item.email}</p>
                        </div>
                      </td>

                      {/* City */}
                      <td className="py-3.5 px-4 font-medium text-slate-600">
                        {item.address?.city || 'India'}
                      </td>

                      {/* Joined Date */}
                      <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                        {formatDate(item.createdAt)}
                      </td>

                      {/* Verification Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${
                            isVerified
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : isPending
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {isVerified && <FiCheck className="w-3 h-3" />}
                          {isPending && <FiClock className="w-3 h-3" />}
                          {item.verificationStatus || 'pending'}
                        </span>
                      </td>

                      {/* Subscription Status */}
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${
                            subStatus === 'active'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : subStatus === 'trial'
                              ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {subStatus === 'active' ? 'Active (₹699/yr)' : subStatus}
                        </span>
                      </td>

                      {/* Linked Route Account */}
                      <td className="py-3.5 px-4">
                        {hasRouteLinked ? (
                          <div className="flex items-center gap-1.5 text-emerald-700">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span className="font-mono text-[11px] font-bold truncate max-w-[120px]" title={item.linkedAccountId}>
                              {item.linkedAccountId}
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Missing
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDetails(item._id);
                          }}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-blue-600 hover:text-white rounded-xl text-slate-700 font-bold text-[11px] transition-all shadow-2xs"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {pagination.pages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Showing Page {pagination.page} of {pagination.pages} ({pagination.total} total)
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
      </div>

      {/* Slide-over Restaurant Details Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseDrawer}
              className="fixed inset-0 bg-slate-900/50 z-50 backdrop-blur-2xs"
            />

            {/* Drawer Body */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 bottom-0 right-0 w-full max-w-xl bg-white shadow-2xl z-50 flex flex-col border-l border-slate-200"
            >
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-sm shrink-0 shadow-xs">
                    {r.logo?.url ? (
                      <img src={r.logo.url} alt="" className="w-full h-full object-cover rounded-xl" />
                    ) : (
                      r.restaurantName?.charAt(0) || 'R'
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-black text-[#0F172A] truncate">
                      {r.restaurantName || 'Restaurant Details'}
                    </h2>
                    <p className="text-[11px] text-slate-400 truncate">
                      ID: <span className="font-mono">{r._id}</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-all"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Tabs */}
              <div className="flex border-b border-slate-200 bg-white px-5 gap-4 text-xs font-bold">
                {[
                  { id: 'profile', label: 'Profile & Owner' },
                  { id: 'bank', label: 'Route & Bank' },
                  { id: 'subscription', label: 'Subscription' },
                  { id: 'activity', label: 'Activity & Orders' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveDrawerTab(t.id)}
                    className={`py-3 border-b-2 transition-all ${
                      activeDrawerTab === t.id
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Drawer Content */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
                {detailLoading ? (
                  <div className="space-y-4">
                    <TableSkeleton rows={4} cols={1} />
                  </div>
                ) : (
                  <>
                    {/* Tab: Profile & Owner */}
                    {activeDrawerTab === 'profile' && (
                      <div className="space-y-5">
                        {/* Status Strip */}
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                              Verification Status
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-black uppercase border ${
                                r.verificationStatus === 'verified'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {r.verificationStatus || 'pending'}
                            </span>
                          </div>

                          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                              Operating Status
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-black uppercase border ${
                                !r.isDeleted
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {!r.isDeleted ? 'Active' : 'Suspended'}
                            </span>
                          </div>
                        </div>

                        {/* Owner Details */}
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2.5">
                          <h3 className="font-black text-slate-800 text-[11px] uppercase tracking-wider">
                            Owner Information
                          </h3>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Owner Name</span>
                              <span className="font-bold text-slate-800">{r.ownerName || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Owner Phone</span>
                              <span className="font-bold text-slate-800">{r.ownerPhone || 'N/A'}</span>
                            </div>
                            <div className="col-span-2">
                              <span className="text-slate-400 block text-[10px]">Registered Email</span>
                              <span className="font-bold text-slate-800">{r.email || 'N/A'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Address & Timings */}
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2.5">
                          <h3 className="font-black text-slate-800 text-[11px] uppercase tracking-wider">
                            Location & Operating Timings
                          </h3>
                          <p className="text-slate-700 font-medium">
                            {r.address?.street ? `${r.address.street}, ` : ''}
                            {r.address?.city || 'City'}, {r.address?.state || 'State'} - {r.address?.pincode || ''}
                          </p>
                          <p className="text-slate-500 text-[11px]">
                            Operating Hours: {r.timing?.openingTime || '10:00 AM'} to {r.timing?.closingTime || '11:00 PM'}
                          </p>
                        </div>

                        {/* Tax & Business Documents */}
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-2.5">
                          <h3 className="font-black text-slate-800 text-[11px] uppercase tracking-wider">
                            Business Documents & Compliance
                          </h3>
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="text-slate-400 block text-[10px]">GST Number</span>
                              <span className="font-mono font-bold text-slate-800">
                                {r.taxInfo?.gstNumber || 'Not Provided'}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">FSSAI License</span>
                              <span className="font-mono font-bold text-slate-800">
                                {r.taxInfo?.fssaiNumber || 'Not Provided'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tab: Route & Bank */}
                    {activeDrawerTab === 'bank' && (
                      <div className="space-y-5">
                        {/* Razorpay Route Linked Account */}
                        <div className="bg-gradient-to-br from-indigo-50 to-blue-50 p-4 rounded-xl border border-indigo-100 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-indigo-900 tracking-wider">
                              Razorpay Route Linked Account
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                              r.linkedAccountId ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {r.linkedAccountId ? 'Connected' : 'Missing'}
                            </span>
                          </div>
                          <p className="text-base font-black font-mono text-indigo-950">
                            {r.linkedAccountId || 'No Linked Account Configured'}
                          </p>
                          <p className="text-[11px] text-indigo-700/80">
                            Customer payments are routed directly to this Linked Account. Craviti charges ₹0 transaction commission.
                          </p>
                        </div>

                        {/* Settlement Bank Details */}
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-3">
                          <h3 className="font-black text-slate-800 text-[11px] uppercase tracking-wider">
                            Bank Account Information
                          </h3>
                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <span className="text-slate-400 block text-[10px]">Account Holder Name</span>
                              <span className="font-bold text-slate-800">{r.bankDetails?.holderName || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Bank Name</span>
                              <span className="font-bold text-slate-800">{r.bankDetails?.bankName || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">Account Number</span>
                              <span className="font-mono font-bold text-slate-800">{r.bankDetails?.accountNumber || 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[10px]">IFSC Code</span>
                              <span className="font-mono font-bold text-slate-800">{r.bankDetails?.ifscCode || 'N/A'}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tab: Subscription */}
                    {activeDrawerTab === 'subscription' && (
                      <div className="space-y-4">
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-slate-400">Platform Plan</span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                              {r.subscription?.status || 'trial'}
                            </span>
                          </div>
                          <p className="text-base font-black text-[#0F172A]">
                            CRAVITI PRO (₹699 / Year)
                          </p>
                          <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200">
                            <div>
                              <span className="text-slate-400 text-[10px] block">Trial Start</span>
                              <span className="font-mono font-bold">{formatDateTime(r.subscriptionState?.trialStartDate || r.subscription?.trialStartDate || r.createdAt)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] block">Trial End</span>
                              <span className="font-mono font-bold">{formatDateTime(r.subscriptionState?.trialEndDate || r.subscription?.trialEndDate)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] block">Subscription Start</span>
                              <span className="font-mono font-bold">{(r.subscriptionState?.subscriptionStartDate || r.subscription?.subscriptionStartDate || r.subscription?.subscriptionStart) ? formatDateTime(r.subscriptionState?.subscriptionStartDate || r.subscription?.subscriptionStartDate || r.subscription?.subscriptionStart) : 'N/A'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400 text-[10px] block">Subscription End</span>
                              <span className="font-mono font-bold">{(r.subscriptionState?.subscriptionEndDate || r.subscription?.subscriptionEndDate || r.subscription?.subscriptionEnd) ? formatDateTime(r.subscriptionState?.subscriptionEndDate || r.subscription?.subscriptionEndDate || r.subscription?.subscriptionEnd) : 'N/A'}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tab: Activity & Orders */}
                    {activeDrawerTab === 'activity' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total QR Orders</span>
                            <span className="text-xl font-black text-slate-900">{stats.totalOrdersCount || 0}</span>
                          </div>
                          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-center">
                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Active Tables</span>
                            <span className="text-xl font-black text-slate-900">{stats.tableCount || 0}</span>
                          </div>
                        </div>

                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                            Registered Since
                          </span>
                          <span className="font-mono font-bold text-slate-800">
                            {formatDate(r.createdAt)}
                          </span>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* Drawer Footer Actions Toolbar */}
              <div className="p-5 border-t border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {/* Verify Action */}
                  <button
                    type="button"
                    onClick={() => setActionModal({ open: true, action: 'verify', reason: '', submitting: false })}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-xs transition-colors"
                  >
                    Verify Restaurant
                  </button>

                  {/* Reject Action */}
                  <button
                    type="button"
                    onClick={() => setActionModal({ open: true, action: 'reject', reason: '', submitting: false })}
                    className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs transition-colors"
                  >
                    Reject
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {/* Suspend or Activate Action */}
                  {!r.isDeleted ? (
                    <button
                      type="button"
                      onClick={() => setActionModal({ open: true, action: 'suspend', reason: '', submitting: false })}
                      className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl font-bold text-xs transition-colors"
                    >
                      Suspend
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActionModal({ open: true, action: 'activate', reason: '', submitting: false })}
                      className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs transition-colors"
                    >
                      Activate
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Confirmation Modal for Admin Actions */}
      {actionModal.open && (
        <div className="fixed inset-0 bg-slate-900/60 z-60 flex items-center justify-center p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-black text-[#0F172A] uppercase tracking-tight">
              Confirm Action: {actionModal.action.toUpperCase()}
            </h3>
            <p className="text-xs text-slate-500">
              Please enter an optional reason or review note for this restaurant operation.
            </p>

            <textarea
              rows={3}
              placeholder="Enter reason or review notes..."
              value={actionModal.reason}
              onChange={(e) => setActionModal((prev) => ({ ...prev, reason: e.target.value }))}
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:outline-none focus:border-blue-600"
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal({ open: false, action: '', reason: '', submitting: false })}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionModal.submitting}
                onClick={handleExecuteAction}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs"
              >
                {actionModal.submitting ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default Restaurants;
