import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { FiAlertTriangle, FiX } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import {
  playNewOrderSound,
  showBackgroundDesktopNotification,
  requestDesktopNotificationPermission,
  unlockAudio,
} from '../utils/soundNotification';
import env from '../../../config/env.js';
import { restaurantPath } from '../../../shared/utils/appPaths';

/**
 * Global Order Notification Watcher
 *
 * Persistently mounted at the DashboardLayout level.
 * Receives all real-time order notifications (QR, Online, Cash, Manual Billing)
 * across EVERY restaurant page (Dashboard, Orders, Menu, Tables, Analytics, Settings, etc.)
 * and even when the browser tab is inactive in the background.
 */
export const OrderNotificationWatcher = () => {
  const { restaurant } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const socketRef = useRef(null);
  const [activeExitAlert, setActiveExitAlert] = useState(null);

  // Set of recently notified order IDs to prevent duplicate sound/toast
  // when backend broadcasts both 'new-order' and 'order.created'
  const processedOrderIdsRef = useRef(new Set());
  const processedExitAlertIdsRef = useRef(new Set());

  // Proactively request desktop notification permission on first interaction
  useEffect(() => {
    requestDesktopNotificationPermission().catch(() => {});
  }, []);

  useEffect(() => {
    const restaurantId = restaurant?._id;
    if (!restaurantId) return;

    const socketUrl = env.SOCKET_URL;

    // Initialize dedicated persistent socket for restaurant notifications
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    // Join restaurant rooms on initial connection and upon reconnection
    const joinRooms = () => {
      socket.emit('join-restaurant', restaurantId);
    };

    socket.on('connect', joinRooms);
    socket.on('reconnect', joinRooms);
    joinRooms(); // Emit immediately if socket connects synchronously

    // Unified order event handler
    const handleIncomingOrder = (payload) => {
      if (!payload) return;

      // Extract order object from various payload formats
      const order = payload.order || payload;
      const orderId = order._id || order.id || order.orderNumber;

      if (!orderId) return;

      const orderKey = String(orderId);

      // Deduplication check: prevent multiple sounds for the same order within 30 seconds
      if (processedOrderIdsRef.current.has(orderKey)) {
        return;
      }

      processedOrderIdsRef.current.add(orderKey);
      setTimeout(() => {
        processedOrderIdsRef.current.delete(orderKey);
      }, 30000);

      // 1. Play Canonical Notification Sound
      const soundEnabled = settings?.notificationSound !== false;
      if (soundEnabled) {
        unlockAudio();
        playNewOrderSound();
      }

      // 2. Display Rich Toast Notification
      const orderNum = order.orderNumber ? `#${order.orderNumber}` : 'New Order';
      const tableInfo = order.tableNumber ? `Table ${order.tableNumber}` : 'Takeaway / POS';
      const grandTotal = order.grandTotal !== undefined ? ` • ₹${order.grandTotal}` : '';

      toast(
        (t) => (
          <div
            className="flex items-center gap-3 cursor-pointer"
            onClick={() => {
              toast.dismiss(t.id);
              if (typeof window !== 'undefined' && window.location.pathname !== restaurantPath('/orders')) {
                window.location.href = restaurantPath('/orders');
              }
            }}
          >
            <span className="text-xl">🔔</span>
            <div className="flex flex-col">
              <span className="font-bold text-slate-900 text-sm">
                {orderNum} ({tableInfo})
              </span>
              <span className="text-xs text-slate-500">
                Incoming order received{grandTotal}. Click to view.
              </span>
            </div>
          </div>
        ),
        {
          duration: 6000,
          position: 'top-right',
          style: {
            borderLeft: '4px solid #16A34A',
            background: '#FFFFFF',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
          },
        }
      );

      // 3. Desktop Background Notification
      showBackgroundDesktopNotification({
        title: `CRAVITI: Order ${orderNum} (${tableInfo})`,
        body: `New incoming order received${grandTotal}. Open dashboard to accept.`,
      });

      // 4. Dispatch DOM custom event so in-page views (Orders, Dashboard) update state
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('craviti:new-order-received', { detail: order })
        );
      }
    };

    // Unified customer table service event handler (Waiter Call / Water Request)
    const handleServiceRequestEvent = (payload) => {
      if (!payload) return;

      const isWater = payload.type === 'water' || Boolean(payload.productName);
      const reqKey = payload.requestId || (payload.orderId ? `${payload.orderId}-${isWater ? 'water' : 'waiter'}` : String(Date.now()));

      if (processedOrderIdsRef.current.has(reqKey)) {
        return;
      }
      processedOrderIdsRef.current.add(reqKey);
      setTimeout(() => {
        processedOrderIdsRef.current.delete(reqKey);
      }, 15000);

      // Play Notification Sound
      const soundEnabled = settings?.notificationSound !== false;
      if (soundEnabled) {
        unlockAudio();
        playNewOrderSound();
      }

      // Display Rich Toast Notification
      const tableInfo = payload.tableNumber ? `Table T${payload.tableNumber}` : 'Dining Table';
      const title = isWater ? `💧 Water Requested (${tableInfo})` : `🔔 Waiter Call (${tableInfo})`;
      const desc = isWater
        ? `${payload.quantity || 1}× ${payload.productName || 'Water'}${payload.price > 0 ? ` (₹${payload.price * (payload.quantity || 1)})` : ' (Complimentary)'}`
        : `${payload.customerName || 'Customer'} called for waiter assistance`;

      toast(
        (t) => (
          <div
            className="flex items-center gap-3 cursor-pointer"
            onClick={() => {
              toast.dismiss(t.id);
              if (typeof window !== 'undefined' && window.location.pathname !== restaurantPath('/orders')) {
                window.location.href = restaurantPath('/orders');
              }
            }}
          >
            <span className="text-xl">{isWater ? '💧' : '🔔'}</span>
            <div className="flex flex-col">
              <span className="font-bold text-slate-900 text-sm">{title}</span>
              <span className="text-xs text-slate-500">{desc}</span>
            </div>
          </div>
        ),
        {
          duration: 7000,
          position: 'top-right',
          style: {
            borderLeft: isWater ? '4px solid #2563EB' : '4px solid #D97706',
            background: '#FFFFFF',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
          },
        }
      );

      // Desktop Background Notification
      showBackgroundDesktopNotification({
        title: `CRAVITI: ${title}`,
        body: desc,
      });

      // Dispatch custom event for Orders page
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('craviti:service-requested', { detail: payload })
        );
      }
    };

    // Smart Exit Alert handler (strictly restaurant-scoped)
    const handleCustomerExitAlert = (payload) => {
      if (!payload || !payload.orderId) return;
      const alertKey = String(payload.orderId);
      if (processedExitAlertIdsRef.current.has(alertKey)) return;
      processedExitAlertIdsRef.current.add(alertKey);

      const soundEnabled = settings?.notificationSound !== false;
      if (soundEnabled) {
        unlockAudio();
        playNewOrderSound();
      }

      setActiveExitAlert(payload);

      showBackgroundDesktopNotification({
        title: `⚠ CUSTOMER LEFT RESTAURANT (Table ${payload.tableNumber || '?'})`,
        body: `Order #${payload.orderNumber || ''} appears to have left (${payload.distance ?? '--'} m). Payment: UNPAID.`,
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('craviti:customer-exit-alert', { detail: payload })
        );
      }
    };

    // Auto-dismiss active modal when the flagged order is paid, completed, or cancelled
    const handleOrderSettledCheck = (updatedOrder) => {
      if (!updatedOrder) return;
      const ordId = String(updatedOrder._id || updatedOrder.id || '');
      const isPaid = ['paid', 'paid_online', 'paid_cash'].includes(updatedOrder.paymentStatus);
      const isDone = ['completed', 'cancelled'].includes(updatedOrder.status);
      if (ordId && (isPaid || isDone)) {
        setActiveExitAlert((prev) => (prev && String(prev.orderId) === ordId ? null : prev));
      }
    };

    // Listen to all canonical new order events from backend
    socket.on('new-order', handleIncomingOrder);
    socket.on('order.created', handleIncomingOrder);
    socket.on('manual-order-created', handleIncomingOrder);
    socket.on('waiter.requested', handleServiceRequestEvent);
    socket.on('water.requested', handleServiceRequestEvent);
    socket.on('customer_exit_alert', handleCustomerExitAlert);
    socket.on('order-updated', handleOrderSettledCheck);
    socket.on('payment-updated', handleOrderSettledCheck);
    socket.on('status-updated', handleOrderSettledCheck);

    return () => {
      socket.off('connect', joinRooms);
      socket.off('reconnect', joinRooms);
      socket.off('new-order', handleIncomingOrder);
      socket.off('order.created', handleIncomingOrder);
      socket.off('manual-order-created', handleIncomingOrder);
      socket.off('waiter.requested', handleServiceRequestEvent);
      socket.off('water.requested', handleServiceRequestEvent);
      socket.off('customer_exit_alert', handleCustomerExitAlert);
      socket.off('order-updated', handleOrderSettledCheck);
      socket.off('payment-updated', handleOrderSettledCheck);
      socket.off('status-updated', handleOrderSettledCheck);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [restaurant?._id, settings?.notificationSound]);

  if (!activeExitAlert) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border-2 border-red-300 bg-white shadow-2xl overflow-hidden">
        <div className="bg-red-600 px-5 py-3.5 text-white flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm tracking-wide">
            <FiAlertTriangle className="w-4 h-4 shrink-0" />
            <span>CUSTOMER LEFT RESTAURANT</span>
          </div>
          <button
            type="button"
            onClick={() => setActiveExitAlert(null)}
            className="p-1 rounded-lg hover:bg-red-700/80 transition-colors cursor-pointer"
            aria-label="Dismiss"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-base font-black text-slate-900">
                Table {activeExitAlert.tableNumber || '--'}
              </span>
              <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                Order #{activeExitAlert.orderNumber || '--'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed pt-1">
              Customer appears to have left the restaurant before payment.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Distance
              </span>
              <span className="mt-0.5 block text-sm font-extrabold text-slate-900 tabular-nums">
                {typeof activeExitAlert.distance === 'number'
                  ? `${activeExitAlert.distance} meters`
                  : '--'}
              </span>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-red-600">
                Payment
              </span>
              <span className="mt-0.5 block text-sm font-extrabold text-red-700">
                UNPAID
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                const targetId = activeExitAlert.orderId;
                setActiveExitAlert(null);
                navigate(restaurantPath(`/orders?orderId=${encodeURIComponent(targetId)}`));
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              Open Order
            </button>
            <button
              type="button"
              onClick={() => setActiveExitAlert(null)}
              className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderNotificationWatcher;
