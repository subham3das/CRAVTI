import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { getSharedSocket, joinRestaurantRoom } from '../../../shared/services/socketClient.js';
import { AnimatePresence } from 'framer-motion';
import { PageHeader } from '../components/PageHeader';
import { SearchBar } from '../components/SearchBar';
import { Table } from '../components/Table';
import { StatusBadge } from '../components/StatusBadge';
import { Pagination } from '../components/Pagination';
import { Button } from '../components/Button';
import { Loader } from '../../../shared/components/Loader';
import { LiveOrderCard } from '../components/orders/LiveOrderCard';
import { OrderDetailsModal } from '../components/orders/OrderDetailsModal';
import { LiveOrderTimer } from '../components/orders/LiveOrderTimer';
import { ThermalReceiptModal } from '../components/orders/ThermalReceiptModal';
import {
  fetchLiveOrdersApi,
  fetchHistoricalOrdersApi,
  updateOrderStatusApi,
  updateOrderPaymentStatusApi,
  handleServiceRequestApi,
  fetchManualOrdersApi,
  markManualOrderPaidApi,
  cancelManualOrderApi,
  printManualOrderReceiptApi,
  generateKitchenSlipApi,
} from '../../../shared/services/orderService';
import { generateKitchenSlipPdf } from '../../../shared/utils/receiptGenerator';
import {
  isDesktopApp,
  networkMonitor,
  cacheManualBillingSnapshot,
  cacheOfflineServerOrders,
  loadOfflineLiveOrders,
  loadOfflineHistoricalOrders,
  updateOfflineOrderStatus,
  completeOfflineOrderPayment,
  generateOfflineKitchenSlip,
  isOfflineOrderId,
} from '../../../offline';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { playNewOrderSound, playOrderChime } from '../utils/soundNotification';
import { formatCurrency, formatTime, formatDateTime } from '../../../shared/utils/formatters';
import { safeString, safeTrim, safeLower } from '../../../shared/utils/string';
import { restaurantPath } from '../../../shared/utils/appPaths';
import env from '../../../config/env.js';
import {
  FiGrid,
  FiList,
  FiVolume2,
  FiVolumeX,
  FiFilter,
  FiClock,
  FiRefreshCw,
  FiDollarSign,
  FiCheckCircle,
  FiXCircle,
  FiActivity,
  FiFileText,
  FiPlus,
  FiPrinter,
  FiEdit,
  FiTrash2,
  FiCheck,
  FiShoppingBag,
} from 'react-icons/fi';
import { MdOutlineTableRestaurant, MdDirectionsWalk } from 'react-icons/md';
import toast from 'react-hot-toast';

const MAIN_TABS = [
  { key: 'active', label: 'Active Orders', isLive: true, icon: FiActivity },
  { key: 'manual', label: 'Manual Bills', isLive: false, icon: FiFileText },
  { key: 'completed', label: 'Completed Orders', isLive: false, icon: FiCheckCircle },
  { key: 'cancelled', label: 'Cancelled Orders', isLive: false, icon: FiXCircle },
];

const ACTIVE_SUB_STATUSES = [
  { key: 'all', label: 'All Active' },
  { key: 'placed', label: 'Placed' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'served', label: 'Served' },
];

const MANUAL_TIMEFRAMES = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'all', label: 'All Time' },
];

const MANUAL_STATUS_FILTERS = [
  { key: 'all', label: 'All Bills' },
  { key: 'draft', label: 'Drafts' },
  { key: 'generated', label: 'Generated (Unpaid)' },
  { key: 'completed', label: 'Paid' },
  { key: 'cancelled', label: 'Cancelled' },
];

export const Orders = () => {
  const { restaurant, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');

  // State
  const [liveOrders, setLiveOrders] = useState([]);
  const [historicalOrders, setHistoricalOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeMainTab, setActiveMainTab] = useState(
    MAIN_TABS.some((t) => t.key === initialTab) ? initialTab : 'active'
  );
  const [activeSubStatus, setActiveSubStatus] = useState(
    searchParams.get('filter') === 'exit_alert' ? 'exit_alert' : 'all'
  );
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest'
  const { settings, updateSettings } = useSettings();
  const soundEnabled = settings?.notificationSound !== false;
  const [newOrderIds, setNewOrderIds] = useState(new Set());

  // Modal State for QR Orders
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Pagination for historical orders
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);

  // ==========================================
  // Manual Billing POS State
  // ==========================================
  const [manualOrders, setManualOrders] = useState([]);
  const [manualKpis, setManualKpis] = useState({
    totalRevenue: 0,
    totalBills: 0,
    draftCount: 0,
    generatedCount: 0,
    paidCount: 0,
  });
  const [manualTimeframe, setManualTimeframe] = useState('today');
  const [manualStatusFilter, setManualStatusFilter] = useState('all');
  const [manualPaymentFilter, setManualPaymentFilter] = useState('all');
  const [manualPage, setManualPage] = useState(1);
  const [manualTotal, setManualTotal] = useState(0);

  // Thermal Receipt Modal
  const [isThermalReceiptOpen, setIsThermalReceiptOpen] = useState(false);
  const [receiptData, setReceiptData] = useState(null);

  // Highlight newly created Manual Order when redirected from /billing/manual
  useEffect(() => {
    const highlightId = location.state?.highlightOrderId;
    if (!highlightId) return;
    setActiveMainTab('active');
    setNewOrderIds((prev) => new Set([...prev, highlightId]));
    const timer = setTimeout(() => {
      setNewOrderIds((prev) => {
        const next = new Set(prev);
        next.delete(highlightId);
        return next;
      });
    }, 8000);
    return () => clearTimeout(timer);
  }, [location.state?.highlightOrderId]);

  // 1. Fetch Live Orders (Backend API online, SQLite offline)
  const loadLiveOrders = useCallback(async () => {
    try {
      if (isDesktopApp()) {
        const isOnline = await networkMonitor.verifyConnectivity();
        if (!isOnline) {
          const offlineOrders = await loadOfflineLiveOrders(restaurant?._id);
          setLiveOrders(Array.isArray(offlineOrders) ? offlineOrders : []);
          return;
        }
      } else if (networkMonitor.isOffline()) {
        const offlineOrders = await loadOfflineLiveOrders(restaurant?._id);
        setLiveOrders(Array.isArray(offlineOrders) ? offlineOrders : []);
        return;
      }
      const res = await fetchLiveOrdersApi();
      if (res.success && Array.isArray(res.orders)) {
        setLiveOrders(res.orders);
        if (isDesktopApp()) {
          cacheOfflineServerOrders(restaurant?._id, res.orders).catch(() => {});
        }
        if (restaurant) {
          cacheManualBillingSnapshot({ restaurantProfile: restaurant }).catch(() => {});
        }
      }
    } catch (err) {
      if (isDesktopApp() && !err?.response) {
        const offlineOrders = await loadOfflineLiveOrders(restaurant?._id).catch(() => []);
        setLiveOrders(Array.isArray(offlineOrders) ? offlineOrders : []);
        return;
      }
      console.error('Failed to load live orders:', err);
    }
  }, [restaurant?._id]);

  // 2. Fetch Historical Orders (completed / cancelled)
  const loadHistoricalOrders = useCallback(async () => {
    try {
      setLoading(true);
      if (isDesktopApp()) {
        const isOnline = await networkMonitor.verifyConnectivity();
        if (!isOnline) {
          const offlineHist = await loadOfflineHistoricalOrders(restaurant?._id, activeMainTab);
          setHistoricalOrders(Array.isArray(offlineHist) ? offlineHist : []);
          setHistoryTotal(Array.isArray(offlineHist) ? offlineHist.length : 0);
          return;
        }
      } else if (networkMonitor.isOffline()) {
        const offlineHist = await loadOfflineHistoricalOrders(restaurant?._id, activeMainTab);
        setHistoricalOrders(Array.isArray(offlineHist) ? offlineHist : []);
        setHistoryTotal(Array.isArray(offlineHist) ? offlineHist.length : 0);
        return;
      }
      const res = await fetchHistoricalOrdersApi({
        status: activeMainTab,
        paymentStatus: paymentFilter === 'all' ? undefined : paymentFilter,
        search: searchQuery,
        sort: sortBy,
        page: historyPage,
        limit: 20,
      });
      if (res.success && res.data) {
        setHistoricalOrders(res.data.orders);
        setHistoryTotal(res.data.pagination?.total || 0);
        if (isDesktopApp() && Array.isArray(res.data.orders)) {
          cacheOfflineServerOrders(restaurant?._id, res.data.orders).catch(() => {});
        }
      }
    } catch (err) {
      if (isDesktopApp() && !err?.response) {
        const offlineHist = await loadOfflineHistoricalOrders(restaurant?._id, activeMainTab).catch(() => []);
        setHistoricalOrders(Array.isArray(offlineHist) ? offlineHist : []);
        setHistoryTotal(Array.isArray(offlineHist) ? offlineHist.length : 0);
        return;
      }
      console.error('Failed to load historical orders:', err);
    } finally {
      setLoading(false);
    }
  }, [activeMainTab, paymentFilter, searchQuery, sortBy, historyPage, restaurant?._id]);

  // 3. Fetch Manual POS Bills
  const loadManualOrders = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchManualOrdersApi({
        timeframe: manualTimeframe,
        status: manualStatusFilter,
        paymentMethod: manualPaymentFilter === 'all' ? undefined : manualPaymentFilter,
        search: searchQuery,
        page: manualPage,
        limit: 20,
      });
      if (res.success && res.data) {
        setManualOrders(res.data.orders || []);
        setManualKpis(
          res.data.kpis || {
            totalRevenue: 0,
            totalBills: 0,
            draftCount: 0,
            generatedCount: 0,
            paidCount: 0,
          }
        );
        setManualTotal(res.data.pagination?.total || 0);
      }
    } catch (err) {
      console.error('Failed to load manual orders:', err);
    } finally {
      setLoading(false);
    }
  }, [manualTimeframe, manualStatusFilter, manualPaymentFilter, searchQuery, manualPage]);

  // Initial & Tab Switch Load
  useEffect(() => {
    if (activeMainTab === 'active') {
      setLoading(true);
      loadLiveOrders().finally(() => setLoading(false));
    } else if (activeMainTab === 'manual') {
      loadManualOrders();
    } else {
      loadHistoricalOrders();
    }
  }, [activeMainTab, loadLiveOrders, loadHistoricalOrders, loadManualOrders]);

  // Reload active Live Orders automatically on network state change or completed background sync
  useEffect(() => {
    const refreshView = () => {
      if (activeMainTab === 'active') {
        loadLiveOrders();
      } else if (activeMainTab === 'completed' || activeMainTab === 'cancelled') {
        loadHistoricalOrders();
      }
    };
    const unsubscribe = networkMonitor.subscribe(refreshView);
    window.addEventListener('craviti:offline-sync-complete', refreshView);
    return () => {
      unsubscribe();
      window.removeEventListener('craviti:offline-sync-complete', refreshView);
    };
  }, [activeMainTab, loadLiveOrders, loadHistoricalOrders]);

  // Sync URL filter/orderId params (from Dashboard Smart Exit widget or Alert Modal)
  useEffect(() => {
    const filterParam = searchParams.get('filter');
    if (filterParam === 'exit_alert') {
      setActiveMainTab('active');
      setActiveSubStatus('exit_alert');
    }
    const orderIdParam = searchParams.get('orderId');
    if (orderIdParam && liveOrders.length > 0) {
      const target = liveOrders.find((o) => String(o._id) === String(orderIdParam));
      if (target) {
        setSelectedOrder(target);
      }
    }
  }, [searchParams, liveOrders]);

  // Keep latest tab & loaders in refs so the Socket.IO subscription never tears down on tab/search switches
  const activeMainTabRef = useRef(activeMainTab);
  const loadManualOrdersRef = useRef(loadManualOrders);
  const loadHistoricalOrdersRef = useRef(loadHistoricalOrders);
  useEffect(() => {
    activeMainTabRef.current = activeMainTab;
  }, [activeMainTab]);
  useEffect(() => {
    loadManualOrdersRef.current = loadManualOrders;
  }, [loadManualOrders]);
  useEffect(() => {
    loadHistoricalOrdersRef.current = loadHistoricalOrders;
  }, [loadHistoricalOrders]);

  // Real-time Socket.IO Subscriptions (Zero polling, single shared socket)
  useEffect(() => {
    if (!restaurant?._id) return undefined;

    const socket = getSharedSocket();
    const leaveRoom = joinRestaurantRoom(restaurant._id);

    const normalizeOrder = (payload) => {
      if (!payload) return null;
      const ord = payload.order || (payload.data && typeof payload.data === 'object' ? payload.data : payload);
      if (!ord || typeof ord !== 'object') return null;
      const id = String(ord._id || ord.orderId || ord.id || '');
      if (!id) return null;
      return { ...ord, _id: ord._id || id };
    };

    // New Incoming Order handler
    const handleNewOrder = (payload) => {
      const order = normalizeOrder(payload);
      if (!order) return;

      // Highlight new card for 8 seconds
      setNewOrderIds((prev) => new Set([...prev, order._id]));
      setTimeout(() => {
        setNewOrderIds((prev) => {
          const next = new Set(prev);
          next.delete(order._id);
          return next;
        });
      }, 8000);

      // Add to live orders list in memory
      setLiveOrders((prev) => {
        const exists = prev.some((o) => String(o._id) === String(order._id));
        if (exists) {
          return prev.map((o) => (String(o._id) === String(order._id) ? { ...o, ...order } : o));
        }
        return [order, ...prev];
      });
    };

    const handleCustomEvent = (e) => {
      if (e?.detail) {
        handleNewOrder(e.detail);
      }
    };
    window.addEventListener('craviti:new-order-received', handleCustomEvent);

    socket.on('new-order', handleNewOrder);
    socket.on('new_order', handleNewOrder);
    socket.on('order.created', handleNewOrder);

    // Order Updated
    const handleOrderUpdate = (payload) => {
      const updatedOrder = normalizeOrder(payload);
      if (!updatedOrder) return;

      const isDone = ['completed', 'cancelled'].includes(updatedOrder.status);
      setLiveOrders((prev) => {
        // If completed or cancelled, remove from live active list
        if (isDone || updatedOrder.isDeleted) {
          return prev.filter((o) => String(o._id) !== String(updatedOrder._id));
        }
        const index = prev.findIndex((o) => String(o._id) === String(updatedOrder._id));
        if (index > -1) {
          const next = [...prev];
          next[index] = { ...next[index], ...updatedOrder };
          return next;
        }
        return [updatedOrder, ...prev];
      });

      setSelectedOrder((prev) =>
        prev && String(prev._id) === String(updatedOrder._id) ? { ...prev, ...updatedOrder } : prev
      );

      if (
        isDone &&
        (activeMainTabRef.current === 'completed' || activeMainTabRef.current === 'cancelled')
      ) {
        loadHistoricalOrdersRef.current?.();
      }
    };

    // Smart Exit Alert direct handler (keeps badges & distances live instantly)
    const handleExitAlert = (alert) => {
      if (!alert?.orderId) return;
      const targetId = String(alert.orderId);
      setLiveOrders((prev) =>
        prev.map((o) =>
          String(o._id) === targetId
            ? {
                ...o,
                exitAlertActive: true,
                exitAlertTriggered: true,
                exitStatus: 'outside',
                lastDistance: typeof alert.distance === 'number' ? alert.distance : o.lastDistance,
                lastSeenAt: alert.lastSeenAt || o.lastSeenAt,
                exitAlertTime: alert.alertTime || o.exitAlertTime,
                lastKnownLatitude:
                  typeof alert.latitude === 'number' ? alert.latitude : o.lastKnownLatitude,
                lastKnownLongitude:
                  typeof alert.longitude === 'number' ? alert.longitude : o.lastKnownLongitude,
              }
            : o
        )
      );
      setSelectedOrder((prev) =>
        prev && String(prev._id) === targetId
          ? {
              ...prev,
              exitAlertActive: true,
              exitAlertTriggered: true,
              exitStatus: 'outside',
              lastDistance: typeof alert.distance === 'number' ? alert.distance : prev.lastDistance,
              lastSeenAt: alert.lastSeenAt || prev.lastSeenAt,
              exitAlertTime: alert.alertTime || prev.exitAlertTime,
            }
          : prev
      );
    };

    socket.on('order-updated', handleOrderUpdate);
    socket.on('order.updated', handleOrderUpdate);
    socket.on('status-updated', handleOrderUpdate);
    socket.on('payment-updated', handleOrderUpdate);
    socket.on('customer_exit_alert', handleExitAlert);

    // Table Service Requests (Waiter Call / Water Request)
    const handleServiceUpdate = (payload) => {
      if (!payload) return;
      if (payload.order) {
        handleOrderUpdate(payload.order);
      } else if (payload.orderId && payload.serviceRequests) {
        const targetId = String(payload.orderId);
        setLiveOrders((prev) =>
          prev.map((o) =>
            String(o._id) === targetId
              ? { ...o, serviceRequests: payload.serviceRequests }
              : o
          )
        );
        setSelectedOrder((prev) =>
          prev && String(prev._id) === targetId
            ? { ...prev, serviceRequests: payload.serviceRequests }
            : prev
        );
      }
    };

    const handleServiceCustomEvent = (e) => {
      if (e?.detail) {
        handleServiceUpdate(e.detail);
      }
    };

    window.addEventListener('craviti:service-requested', handleServiceCustomEvent);
    socket.on('waiter.requested', handleServiceUpdate);
    socket.on('water.requested', handleServiceUpdate);
    socket.on('waiter.handled', handleServiceUpdate);
    socket.on('water.served', handleServiceUpdate);

    // Manual Order real-time events
    const handleManualOrderUpdate = () => {
      if (activeMainTabRef.current === 'manual') {
        loadManualOrdersRef.current?.();
      }
    };
    socket.on('manual-order-created', handleManualOrderUpdate);
    socket.on('manual-order-updated', handleManualOrderUpdate);

    return () => {
      window.removeEventListener('craviti:new-order-received', handleCustomEvent);
      window.removeEventListener('craviti:service-requested', handleServiceCustomEvent);
      socket.off('new-order', handleNewOrder);
      socket.off('new_order', handleNewOrder);
      socket.off('order.created', handleNewOrder);
      socket.off('order-updated', handleOrderUpdate);
      socket.off('order.updated', handleOrderUpdate);
      socket.off('status-updated', handleOrderUpdate);
      socket.off('payment-updated', handleOrderUpdate);
      socket.off('customer_exit_alert', handleExitAlert);
      socket.off('waiter.requested', handleServiceUpdate);
      socket.off('water.requested', handleServiceUpdate);
      socket.off('waiter.handled', handleServiceUpdate);
      socket.off('water.served', handleServiceUpdate);
      socket.off('manual-order-created', handleManualOrderUpdate);
      socket.off('manual-order-updated', handleManualOrderUpdate);
      leaveRoom();
    };
  }, [restaurant?._id]);

  // Order Action: Change Status (SQLite when offline or offline-created manual order)
  const handleStatusChange = async (orderId, newStatus, note = '') => {
    try {
      const res =
        networkMonitor.isOffline() || isOfflineOrderId(orderId)
          ? await updateOfflineOrderStatus({ orderId, status: newStatus, note })
          : await updateOrderStatusApi(orderId, newStatus, note);
      if (res.order?.status === 'completed') {
        toast.success('Order Completed & Table Released!');
      } else {
        toast.success(`Order marked as ${newStatus}`);
      }
      if (res.order) {
        setLiveOrders((prev) => {
          if (['completed', 'cancelled'].includes(res.order.status)) {
            return prev.filter((o) => o._id !== orderId);
          }
          return prev.map((o) => (o._id === orderId ? { ...o, ...res.order } : o));
        });
        setSelectedOrder((prev) =>
          prev && prev._id === orderId ? { ...prev, ...res.order } : prev
        );
      }
    } catch {
      toast.error('Failed to update status');
    }
  };

  // Order Action: Change Payment (completes offline manual order, records local payment/bill & frees table in SQLite)
  const handlePaymentChange = async (orderId, paymentStatus, paymentMethod = 'cash') => {
    try {
      const isOfflineFlow = networkMonitor.isOffline() || isOfflineOrderId(orderId);
      const res = isOfflineFlow
        ? await completeOfflineOrderPayment({
            orderId,
            paymentStatus,
            paymentMethod,
            restaurantProfile: restaurant,
            staffUser: user,
          })
        : await updateOrderPaymentStatusApi(orderId, paymentStatus, paymentMethod);
      if (res.order?.status === 'completed') {
        toast.success('Payment Collected & Order Automatically Completed!');
      } else {
        toast.success(`Payment updated: ${paymentStatus}`);
      }
      if (res.order) {
        setLiveOrders((prev) => {
          if (['completed', 'cancelled'].includes(res.order.status)) {
            return prev.filter((o) => o._id !== orderId);
          }
          return prev.map((o) => (o._id === orderId ? { ...o, ...res.order } : o));
        });
        setSelectedOrder((prev) =>
          prev && prev._id === orderId ? { ...prev, ...res.order } : prev
        );
      }
      if (isOfflineFlow && res.receipt) {
        setReceiptData(res.receipt);
        setIsThermalReceiptOpen(true);
      }
    } catch {
      toast.error('Failed to update payment');
    }
  };

  // Order updated via Discount or Ongoing Edit inside modal
  const handleOrderUpdated = useCallback((updatedOrder) => {
    if (!updatedOrder) return;
    setLiveOrders((prev) =>
      prev.map((o) => (o._id === updatedOrder._id ? { ...o, ...updatedOrder } : o))
    );
    setSelectedOrder((prev) =>
      prev && prev._id === updatedOrder._id ? { ...prev, ...updatedOrder } : prev
    );
  }, []);

  const handleGenerateKitchenSlip = useCallback(
    async (order) => {
      if (!order?._id) return;
      try {
        const res =
          networkMonitor.isOffline() || isOfflineOrderId(order._id)
            ? await generateOfflineKitchenSlip({ orderId: order._id })
            : await generateKitchenSlipApi(order._id);
        const updatedOrder = res?.order || res?.data?.order;
        const slip = res?.slip || res?.data?.slip || updatedOrder || order;
        const isReprint = Boolean(res?.isReprint ?? res?.data?.isReprint);
        if (updatedOrder) {
          handleOrderUpdated(updatedOrder);
        }
        generateKitchenSlipPdf(slip, { isReprint });
        toast.success(isReprint ? 'Kitchen slip reprinted' : 'Kitchen slip generated');
      } catch (err) {
        toast.error(err.response?.data?.message || err.message || 'Failed to generate kitchen slip');
      }
    },
    [handleOrderUpdated]
  );

  // QR Order Action: Handle Table Service (Waiter Called / Water Requested)
  const handleServiceAction = async (orderId, requestId, action) => {
    try {
      const res = await handleServiceRequestApi(orderId, requestId, action);
      if (res.success && res.order) {
        setLiveOrders((prev) =>
          prev.map((o) => (o._id === orderId ? { ...o, ...res.order } : o))
        );
        setSelectedOrder((prev) =>
          prev && prev._id === orderId ? { ...prev, ...res.order } : prev
        );
        toast.success(res.message || 'Service request processed');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to update service request');
    }
  };

  // Manual Order Actions (Navigate to full-page POS)
  const handleOpenNewBill = () => {
    navigate(restaurantPath('/billing/manual'));
  };

  const handleEditManualBill = (order) => {
    navigate(restaurantPath(`/billing/manual/${order._id}`), { state: { existingOrder: order } });
  };

  const handleMarkManualPaidDirect = async (order, mode = 'cash') => {
    try {
      const res = await markManualOrderPaidApi(order._id, {
        paymentMethod: mode,
      });
      if (res.success) {
        toast.success(`Bill #${order.orderNumber} marked as PAID (${mode.toUpperCase()})`);
        loadManualOrders();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to settle bill');
    }
  };

  const handleCancelManualBill = async (order) => {
    if (!window.confirm(`Are you sure you want to cancel bill #${order.orderNumber}?`)) {
      return;
    }
    try {
      const res = await cancelManualOrderApi(order._id, 'Cancelled by staff');
      if (res.success) {
        toast.success(`Bill #${order.orderNumber} has been cancelled`);
        loadManualOrders();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel bill');
    }
  };

  const handlePrintManualReceipt = async (orderId) => {
    try {
      const res = await printManualOrderReceiptApi(orderId);
      const receipt = res.receipt || res.data?.receipt;
      if (res.success && receipt) {
        setReceiptData(receipt);
        setIsThermalReceiptOpen(true);
      } else {
        toast.error(res.message || 'Receipt not ready');
      }
    } catch (err) {
      toast.error('Failed to load receipt');
    }
  };

  // Filter & Sort Live Orders
  const isLiveTab = activeMainTab === 'active';
  const isManualTab = activeMainTab === 'manual';

  const displayOrders = useMemo(() => {
    if (isManualTab) {
      return manualOrders;
    }
    if (!isLiveTab) {
      return historicalOrders;
    }

    let list = [...liveOrders];

    // Sub Status filter
    if (activeSubStatus === 'exit_alert') {
      list = list.filter(
        (o) =>
          o.exitAlertActive &&
          !['paid', 'paid_online', 'paid_cash'].includes(o.paymentStatus) &&
          !['completed', 'cancelled'].includes(o.status)
      );
    } else if (activeSubStatus !== 'all') {
      list = list.filter((o) => o.status === activeSubStatus);
    }

    // Payment Filter
    if (paymentFilter !== 'all') {
      list = list.filter((o) => o.paymentStatus === paymentFilter);
    }

    // Search Query (Order Number, Table Number, Customer Name, or Phone)
    const trimmedQuery = safeLower(searchQuery);
    if (trimmedQuery) {
      list = list.filter((o) => {
        const orderNum = safeLower(o?.orderNumber);
        const tblNum = safeLower(o?.tableNumber);
        const custName = safeLower(o?.customerName);
        const custPhone = safeLower(o?.customerPhone);
        return (
          orderNum.includes(trimmedQuery) ||
          tblNum.includes(trimmedQuery) ||
          custName.includes(trimmedQuery) ||
          custPhone.includes(trimmedQuery)
        );
      });
    }

    // Sort
    if (sortBy === 'oldest') {
      list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    } else {
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    return list;
  }, [
    isLiveTab,
    isManualTab,
    manualOrders,
    historicalOrders,
    liveOrders,
    activeSubStatus,
    paymentFilter,
    searchQuery,
    sortBy,
  ]);

  // QR Orders Table Columns
  const tableColumns = [
    {
      header: 'Order #',
      cell: (row) => {
        const flagged =
          row?.exitAlertActive &&
          !['paid', 'paid_online', 'paid_cash'].includes(row?.paymentStatus) &&
          !['completed', 'cancelled'].includes(row?.status);
        return (
          <div className="flex flex-col gap-1">
            <span className="font-mono font-bold text-xs text-slate-900">
              {safeString(row?.orderNumber)}
            </span>
            {flagged && (
              <span className="inline-flex w-fit items-center px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">
                ⚠ Left Premises
              </span>
            )}
          </div>
        );
      },
    },
    {
      header: 'Table',
      cell: (row) => (
        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-50 text-[#16A34A] font-extrabold text-xs border border-emerald-200">
          T{safeString(row?.tableNumber)}
        </span>
      ),
    },
    {
      header: 'Customer',
      cell: (row) => (
        <div>
          <p className="text-xs font-semibold text-slate-800">{safeString(row?.customerName) || 'Guest'}</p>
          {row?.customerPhone && <p className="text-[10px] text-slate-400">{safeString(row.customerPhone)}</p>}
        </div>
      ),
    },
    {
      header: 'Dishes',
      cell: (row) => (
        <div className="max-w-[220px]">
          <p className="text-xs text-slate-700 truncate font-medium">
            {row.items?.map((i) => `${i.quantity}x ${i.itemName || i.name}`).join(', ')}
          </p>
        </div>
      ),
    },
    {
      header: 'Total',
      cell: (row) => (
        <span className="font-extrabold text-xs text-slate-900">
          {formatCurrency(row.grandTotal)}
        </span>
      ),
    },
    {
      header: 'Elapsed',
      cell: (row) => (
        <LiveOrderTimer
          createdAt={row.createdAt}
          estimatedPrepTime={row.estimatedPrepTime || 15}
          isFinished={['completed', 'cancelled'].includes(row.status)}
        />
      ),
    },
    {
      header: 'Status',
      cell: (row) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      header: 'Payment',
      cell: (row) => (
        <span
          className={`text-xs font-bold ${
            row.paymentStatus === 'paid_cash' || row.paymentStatus === 'paid_online'
              ? 'text-emerald-600'
              : 'text-amber-600'
          }`}
        >
          {row.paymentStatus === 'paid_cash'
            ? 'Paid Cash'
            : row.paymentStatus === 'paid_online'
            ? 'Paid Online'
            : 'Pending Cash'}
        </span>
      ),
    },
    {
      header: 'Action',
      cell: (row) => {
        if (row.status === 'placed') {
          return (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleStatusChange(row._id, 'accepted');
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-bold text-white bg-[#16A34A] hover:bg-[#15803d]"
            >
              Accept
            </button>
          );
        }
        if (row.status === 'accepted') {
          return (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleStatusChange(row._id, 'served');
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700"
            >
              Serve
            </button>
          );
        }
        if (
          row.status === 'served' &&
          (row.paymentStatus === 'pending' ||
            (row.paymentMethod === 'cash' && row.paymentStatus !== 'paid_cash'))
        ) {
          return (
            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={() => handlePaymentChange(row._id, 'paid_cash', 'cash')}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700"
              >
                Cash
              </button>
              <button
                onClick={() => handlePaymentChange(row._id, 'paid_online', 'upi')}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700"
              >
                UPI
              </button>
              <button
                onClick={() => handlePaymentChange(row._id, 'paid_online', 'card')}
                className="px-2 py-1 rounded-lg text-[11px] font-bold text-white bg-slate-800 hover:bg-slate-900"
              >
                Card
              </button>
            </div>
          );
        }
        return (
          <button
            onClick={() => setSelectedOrder(row)}
            className="text-xs text-slate-500 hover:text-slate-700 font-semibold underline"
          >
            Details
          </button>
        );
      },
    },
  ];

  // Manual Bills Table Columns
  const manualTableColumns = [
    {
      header: 'Bill #',
      cell: (row) => (
        <div>
          <span className="font-mono font-bold text-xs text-slate-900 block">
            #{safeString(row?.orderNumber)}
          </span>
          <span className="text-[10px] text-slate-400 font-medium">
            {formatDateTime(row?.createdAt)}
          </span>
        </div>
      ),
    },
    {
      header: 'Type / Table',
      cell: (row) => {
        const isTable = Boolean(row?.tableId || row?.tableNumber);
        const tblNum = safeString(row?.tableNumber || (typeof row?.tableId === 'object' ? row?.tableId?.tableNumber : ''));
        return (
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-xs ${
              isTable
                ? 'bg-emerald-50 text-[#16A34A] border border-emerald-200'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {isTable ? (
              <>
                <MdOutlineTableRestaurant className="w-3.5 h-3.5" />
                <span>Table {tblNum || '-'}</span>
              </>
            ) : (
              <>
                <MdDirectionsWalk className="w-3.5 h-3.5" />
                <span>Walk-In</span>
              </>
            )}
          </span>
        );
      },
    },
    {
      header: 'Customer',
      cell: (row) => (
        <div>
          <p className="text-xs font-bold text-slate-800">
            {safeString(row?.customerName) || (row?.tableNumber ? 'Table Guest' : 'Walk-in Guest')}
          </p>
          {row?.customerPhone && (
            <p className="text-[10px] text-slate-400 font-mono">{safeString(row?.customerPhone)}</p>
          )}
        </div>
      ),
    },
    {
      header: 'Dishes',
      cell: (row) => (
        <div className="max-w-[200px]">
          <p className="text-xs text-slate-700 truncate font-medium">
            {row?.items?.map((i) => `${safeString(i?.quantity || 1)}x ${safeString(i?.itemName || i?.name || 'Dish')}`).join(', ')}
          </p>
          <span className="text-[10px] text-slate-400">
            {row?.items?.reduce((acc, c) => acc + (c?.quantity || 1), 0)} items
          </span>
        </div>
      ),
    },
    {
      header: 'Amount',
      cell: (row) => (
        <div>
          <span className="font-black text-xs text-slate-900 block">
            {formatCurrency(row?.grandTotal)}
          </span>
          {row?.discount > 0 && (
            <span className="text-[10px] text-emerald-600 font-semibold block">
              -{formatCurrency(row?.discount)} off
            </span>
          )}
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (row) => {
        const st = safeLower(row?.status);
        let badgeColor = 'bg-slate-100 text-slate-700';
        let label = 'DRAFT';

        if (st === 'draft') {
          badgeColor = 'bg-amber-50 text-amber-700 border border-amber-200';
          label = 'Draft';
        } else if (st === 'generated') {
          badgeColor = 'bg-blue-50 text-blue-700 border border-blue-200';
          label = 'Unpaid Bill';
        } else if (st === 'completed') {
          badgeColor = 'bg-emerald-50 text-[#16A34A] border border-emerald-200';
          label = 'Paid';
        } else if (st === 'cancelled') {
          badgeColor = 'bg-rose-50 text-rose-700 border border-rose-200';
          label = 'Cancelled';
        }

        return (
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${badgeColor}`}>
            {label}
          </span>
        );
      },
    },
    {
      header: 'Payment Mode',
      cell: (row) => (
        <span className="text-xs font-bold text-slate-700 uppercase bg-slate-100 px-2 py-0.5 rounded">
          {safeString(row?.paymentMethod) || 'none'}
        </span>
      ),
    },
    {
      header: 'Actions',
      cell: (row) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {/* Edit / View in POS Modal */}
          <button
            type="button"
            onClick={() => handleEditManualBill(row)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title="Edit / View Bill"
          >
            <FiEdit className="w-3.5 h-3.5" />
          </button>

          {/* Quick Mark Paid if Unpaid */}
          {row.status !== 'completed' && row.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => handleMarkManualPaidDirect(row, 'cash')}
              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 transition-colors"
              title="Mark Paid (Cash)"
            >
              <FiCheck className="w-3 h-3" /> Paid
            </button>
          )}

          {/* Print Receipt */}
          <button
            type="button"
            onClick={() => handlePrintManualReceipt(row._id)}
            className="p-1.5 rounded-lg text-slate-600 hover:text-[#16A34A] hover:bg-emerald-50 transition-colors"
            title="Print Receipt"
          >
            <FiPrinter className="w-3.5 h-3.5" />
          </button>

          {/* Cancel */}
          {row.status !== 'completed' && row.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => handleCancelManualBill(row)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
              title="Cancel Bill"
            >
              <FiTrash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title={isManualTab ? 'Manual Billing & POS Bills' : 'Live Order Management'}
        description={
          isManualTab
            ? 'Create POS bills for walk-in customers or dining tables, apply discounts, and settle payments.'
            : 'Streamlined real-time order workflow: Placed → Accepted → Served → Auto-Completed.'
        }
        actions={
          <div className="flex items-center gap-2">
            {/* New Manual Bill CTA */}
            {isManualTab && (
              <button
                type="button"
                onClick={handleOpenNewBill}
                className="px-4 py-2 bg-[#16A34A] hover:bg-[#15803d] text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-500/20 flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <FiPlus className="w-4 h-4" />
                <span>+ New Manual Bill</span>
              </button>
            )}

            {/* Audio Chime Toggle for Live tab */}
            {isLiveTab && (
              <button
                type="button"
                onClick={() => {
                  updateSettings && updateSettings({ notificationSound: !soundEnabled });
                }}
                className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  soundEnabled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
                title={soundEnabled ? 'Kitchen chime enabled' : 'Kitchen chime muted'}
              >
                {soundEnabled ? <FiVolume2 className="w-4 h-4" /> : <FiVolumeX className="w-4 h-4" />}
                <span className="hidden sm:inline">{soundEnabled ? 'Sound ON' : 'Muted'}</span>
              </button>
            )}

            {/* Refresh */}
            <Button
              variant="outline"
              size="sm"
              leftIcon={FiRefreshCw}
              onClick={() => {
                if (isManualTab) loadManualOrders();
                else if (isLiveTab) loadLiveOrders();
                else loadHistoricalOrders();
              }}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {/* Main Tabs (Active Orders, Manual Bills, Completed Orders, Cancelled Orders) */}
      <div className="border-b border-slate-200">
        <div className="flex gap-4">
          {MAIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeMainTab === tab.key;
            const count = tab.key === 'active' ? liveOrders.length : null;

            return (
              <button
                key={tab.key}
                onClick={() => {
                  setActiveMainTab(tab.key);
                  setSearchParams(tab.key === 'active' ? {} : { tab: tab.key }, { replace: true });
                  setSearchQuery('');
                }}
                className={`flex items-center gap-2 pb-3 pt-1 text-sm font-bold border-b-2 transition-all relative ${
                  isActive
                    ? 'border-[#16A34A] text-[#16A34A]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
                {count !== null && (
                  <span
                    className={`ml-1 text-xs px-2 py-0.5 rounded-full font-extrabold ${
                      isActive ? 'bg-[#16A34A] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ======================================================== */}
      {/* MANUAL BILLS VIEW (PETPOOJA STYLE)                       */}
      {/* ======================================================== */}
      {isManualTab && (
        <div className="space-y-4">
          {/* Top KPI Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-400 block">Manual Revenue</span>
              <span className="text-lg font-black text-slate-900 mt-0.5 block">
                {formatCurrency(manualKpis.totalRevenue)}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-400 block">Total Bills</span>
              <span className="text-lg font-black text-slate-900 mt-0.5 block">
                {manualKpis.totalBills}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-emerald-600 block">Settled (Paid)</span>
              <span className="text-lg font-black text-[#16A34A] mt-0.5 block">
                {manualKpis.paidCount}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-blue-600 block">Generated (Unpaid)</span>
              <span className="text-lg font-black text-blue-600 mt-0.5 block">
                {manualKpis.generatedCount}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-2xl border border-slate-200/90 shadow-2xs">
              <span className="text-[11px] font-bold text-amber-600 block">Saved Drafts</span>
              <span className="text-lg font-black text-amber-600 mt-0.5 block">
                {manualKpis.draftCount}
              </span>
            </div>
          </div>

          {/* Timeframe Selector & Status Filter Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Timeframe Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none no-scrollbar">
                {MANUAL_TIMEFRAMES.map((tf) => (
                  <button
                    key={tf.key}
                    type="button"
                    onClick={() => {
                      setManualTimeframe(tf.key);
                      setManualPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                      manualTimeframe === tf.key
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {/* + New Manual Bill Button inside Manual Bills */}
              <button
                type="button"
                onClick={handleOpenNewBill}
                className="px-4 py-2 bg-[#16A34A] hover:bg-[#15803d] text-white font-extrabold text-xs rounded-xl shadow-md shadow-emerald-500/20 flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ml-auto"
              >
                <FiPlus className="w-4 h-4" />
                <span>+ New Manual Bill</span>
              </button>
            </div>

            {/* Sub-Filters: Status & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none no-scrollbar">
                {MANUAL_STATUS_FILTERS.map((st) => (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => {
                      setManualStatusFilter(st.key);
                      setManualPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                      manualStatusFilter === st.key
                        ? 'bg-[#16A34A] text-white shadow-2xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="w-full sm:w-56">
                  <SearchBar
                    value={searchQuery}
                    onChange={(v) => {
                      setSearchQuery(v);
                      setManualPage(1);
                    }}
                    placeholder="Search bill #, phone..."
                  />
                </div>

                <select
                  value={manualPaymentFilter}
                  onChange={(e) => {
                    setManualPaymentFilter(e.target.value);
                    setManualPage(1);
                  }}
                  className="text-xs font-semibold border border-slate-200 rounded-xl px-2.5 py-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                >
                  <option value="all">All Modes</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="split">Split</option>
                </select>
              </div>
            </div>
          </div>

          {/* Manual Bills Table Content */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <Loader size="lg" />
            </div>
          ) : manualOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-[#16A34A] mx-auto mb-2">
                <FiFileText className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-sm text-slate-800">No Manual Bills Recorded</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Create your first manual bill for walk-in or table customers using the POS billing interface.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleOpenNewBill}
                  className="px-4 py-2 bg-[#16A34A] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <FiPlus className="w-4 h-4" /> + Create First Bill
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <Table
                columns={manualTableColumns}
                data={manualOrders}
                onRowClick={(row) => handleEditManualBill(row)}
              />
            </div>
          )}

          {/* Manual Bills Pagination */}
          {manualTotal > 20 && (
            <Pagination
              currentPage={manualPage}
              totalItems={manualTotal}
              pageSize={20}
              onPageChange={setManualPage}
            />
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* QR ACTIVE / HISTORICAL ORDERS VIEW                       */}
      {/* ======================================================== */}
      {!isManualTab && (
        <>
          {/* Sub Status Filter (When Active Orders tab is selected) */}
          {isLiveTab && (
            <div className="flex flex-wrap items-center gap-2">
              {ACTIVE_SUB_STATUSES.map((sub) => {
                const isSelected = activeSubStatus === sub.key;
                const subCount =
                  sub.key === 'all'
                    ? liveOrders.length
                    : liveOrders.filter((o) => o.status === sub.key).length;

                return (
                  <button
                    key={sub.key}
                    onClick={() => setActiveSubStatus(sub.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>{sub.label}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        isSelected ? 'bg-slate-700 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {subCount}
                    </span>
                  </button>
                );
              })}

              {/* Smart Exit Alert Filter Pill */}
              {(() => {
                const exitAlertCount = liveOrders.filter(
                  (o) =>
                    o.exitAlertActive &&
                    !['paid', 'paid_online', 'paid_cash'].includes(o.paymentStatus) &&
                    !['completed', 'cancelled'].includes(o.status)
                ).length;
                if (exitAlertCount === 0 && activeSubStatus !== 'exit_alert') return null;
                const isSelected = activeSubStatus === 'exit_alert';
                return (
                  <button
                    type="button"
                    onClick={() => setActiveSubStatus(isSelected ? 'all' : 'exit_alert')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'bg-red-50 border border-red-200 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    <span>⚠ Left Premises</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        isSelected ? 'bg-red-800 text-white' : 'bg-red-200 text-red-800'
                      }`}
                    >
                      {exitAlertCount}
                    </span>
                  </button>
                );
              })()}
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
            <div className="w-full sm:w-64">
              <SearchBar
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search order #, table #..."
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              {/* Payment filter */}
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="text-xs font-semibold border border-slate-200 rounded-xl px-2.5 py-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
              >
                <option value="all">All Payments</option>
                <option value="pending">Pending Cash</option>
                <option value="paid_cash">Paid Cash</option>
                <option value="paid_online">Paid Online</option>
              </select>

              {/* Sort order */}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="text-xs font-semibold border border-slate-200 rounded-xl px-2.5 py-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>

              {/* View Mode Switcher */}
              <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden p-0.5 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'grid' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-400'
                  }`}
                  title="Grid Cards"
                >
                  <FiGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-lg transition-colors ${
                    viewMode === 'table' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-400'
                  }`}
                  title="Table View"
                >
                  <FiList className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Orders Content View */}
          {loading ? (
            <div className="py-20 flex justify-center">
              <Loader size="lg" />
            </div>
          ) : displayOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center">
              <div className="w-12 h-12 rounded-full bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 mx-auto mb-3">
                <FiClock className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-sm text-slate-800">No Orders Found</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                {isLiveTab
                  ? 'There are currently no active dining orders on the floor. Live orders appear automatically upon customer QR scan.'
                  : 'No orders recorded in this category.'}
              </p>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              <AnimatePresence>
                {(Array.isArray(displayOrders) ? displayOrders : []).map((order) => (
                  <LiveOrderCard
                    key={order._id}
                    order={order}
                    isNew={newOrderIds.has(order._id)}
                    onStatusChange={handleStatusChange}
                    onPaymentChange={handlePaymentChange}
                    onSelectOrder={setSelectedOrder}
                    onServiceAction={handleServiceAction}
                    onGenerateKitchenSlip={handleGenerateKitchenSlip}
                  />
                ))}
              </AnimatePresence>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <Table
                columns={tableColumns}
                data={displayOrders}
                onRowClick={(row) => setSelectedOrder(row)}
                className="[&_th]:px-3.5 [&_td]:px-3.5"
              />
            </div>
          )}

          {/* Pagination for historical orders */}
          {!isLiveTab && historyTotal > 20 && (
            <Pagination
              currentPage={historyPage}
              totalItems={historyTotal}
              pageSize={20}
              onPageChange={setHistoryPage}
            />
          )}
        </>
      )}

      {/* QR Order Details Modal */}
      <OrderDetailsModal
        order={selectedOrder}
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        onStatusChange={handleStatusChange}
        onPaymentChange={handlePaymentChange}
        onServiceAction={handleServiceAction}
        onOrderUpdated={handleOrderUpdated}
        onGenerateKitchenSlip={handleGenerateKitchenSlip}
        restaurantName={restaurant?.restaurantName}
      />

      {/* Thermal Receipt Modal (80mm Continuous & A4) */}
      <ThermalReceiptModal
        isOpen={isThermalReceiptOpen}
        onClose={() => {
          setIsThermalReceiptOpen(false);
          setReceiptData(null);
        }}
        receiptData={receiptData}
      />
    </div>
  );
};
