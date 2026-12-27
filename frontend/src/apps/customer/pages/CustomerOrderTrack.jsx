import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { getSharedSocket, joinOrderRoom } from '../../../shared/services/socketClient.js';
import {
  FiCheckCircle,
  FiClock,
  FiShoppingBag,
  FiArrowLeft,
  FiAlertCircle,
  FiRotateCcw,
  FiDownload,
} from 'react-icons/fi';
import { MdDoneAll, MdOutlineDinnerDining } from 'react-icons/md';
import {
  fetchCustomerOrderTrackApi,
  fetchOrderReceiptApi,
  callWaiterApi,
  requestWaterApi,
  fetchWaterOptionsApi,
} from '../../../shared/services/orderService';
import { generateReceiptPdf, RECEIPT_TEMPLATES } from '../../../shared/utils/receiptGenerator';
import {
  CallWaiterModal,
  RequestWaterModal,
} from '../components/TableServiceModals';
import { CustomerVegBadge } from '../components/CustomerVegBadge';
import { CustomerFooter } from '../components/CustomerFooter';
import { formatCurrency } from '../../../shared/utils/formatters';
import {
  buildSessionScope,
  getOrCreateSessionId,
  getOrCreateGuestId,
  clearCustomerSession,
  isOrderTerminalOrExpired,
  getTableSession,
  saveTableSession,
  saveActiveOrderSession,
} from '../utils/guestSession';
import { useOrderExitMonitor } from '../hooks/useOrderExitMonitor';
import toast from 'react-hot-toast';
import env from '../../../config/env.js';

// Simplified 4-stage Live Timeline
const STAGES = [
  { key: 'placed', label: 'Order Placed', desc: 'Received by kitchen', icon: FiShoppingBag },
  { key: 'accepted', label: 'Accepted', desc: 'Staff confirmed your order', icon: FiCheckCircle },
  { key: 'served', label: 'Served', desc: 'Food served hot at table', icon: MdOutlineDinnerDining },
  { key: 'completed', label: 'Completed', desc: 'Dining session completed', icon: MdDoneAll },
];

const STAGE_ORDER = ['placed', 'accepted', 'served', 'completed'];

export const CustomerOrderTrack = () => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const customerBase = pathname.toLowerCase().startsWith('/menu') ? '/menu' : '/order';

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);

  // Silently monitor active unpaid QR order location for restaurant staff only
  useOrderExitMonitor(order);

  // Table Service states
  const [isCallWaiterOpen, setIsCallWaiterOpen] = useState(false);
  const [isRequestWaterOpen, setIsRequestWaterOpen] = useState(false);
  const [waterOptions, setWaterOptions] = useState([]);
  const [waiterCooldown, setWaiterCooldown] = useState(0);
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [isRequestingWater, setIsRequestingWater] = useState(false);

  // Waiter Cooldown Timer (30s)
  useEffect(() => {
    if (waiterCooldown <= 0) return;
    const timer = setInterval(() => {
      setWaiterCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [waiterCooldown]);

  const getOrderScope = (targetOrder = order) => {
    const slug =
      (typeof targetOrder?.restaurantId === 'object' ? targetOrder?.restaurantId?.slug : targetOrder?.restaurantSlug) ||
      getTableSession()?.restaurantSlug ||
      '';
    const tbl = targetOrder?.tableNumber || getTableSession()?.tableNumber || '';
    return buildSessionScope(slug, tbl);
  };

  const syncTrackedOrderSession = (targetOrder) => {
    if (!targetOrder) return;
    const scope = getOrderScope(targetOrder);
    if (!scope) return;

    const currentSessionId = getOrCreateSessionId(scope);
    const belongsToThisBrowser =
      !targetOrder.sessionId || targetOrder.sessionId === currentSessionId;
    if (!belongsToThisBrowser) return;

    if (isOrderTerminalOrExpired(targetOrder)) {
      clearCustomerSession(scope);
    } else {
      saveActiveOrderSession(targetOrder, scope, currentSessionId);
    }
  };

  const getEffectiveSlug = () => {
    return (typeof order?.restaurantId === 'object' ? order?.restaurantId?.slug : order?.restaurantSlug) || getTableSession()?.restaurantSlug || '';
  };

  const handleOpenWaterModal = async () => {
    setIsRequestWaterOpen(true);
    const slug = getEffectiveSlug();
    if (slug) {
      try {
        const res = await fetchWaterOptionsApi(slug);
        if (res.success && res.data) {
          setWaterOptions(res.data);
        }
      } catch (e) {
        console.warn('Failed to load water options:', e);
      }
    }
  };

  const handleCallWaiterConfirm = async () => {
    if (isCallingWaiter || waiterCooldown > 0 || !order?._id) return;
    try {
      setIsCallingWaiter(true);
      const slug = getEffectiveSlug();
      const scope = getOrderScope(order);
      const res = await callWaiterApi({
        orderId: order._id,
        restaurantSlug: slug,
        tableIdentifier: order.tableNumber,
        customerName: order.customerName || 'Guest',
        sessionId: getOrCreateSessionId(scope),
        guestId: getOrCreateGuestId(),
      });
      if (res.success) {
        toast.success(res.message || 'Waiter has been notified.');
        setWaiterCooldown(30);
        setIsCallWaiterOpen(false);
      } else {
        toast.error(res.message || 'Failed to call waiter');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to call waiter');
    } finally {
      setIsCallingWaiter(false);
    }
  };

  const handleWaterSubmit = async ({ productName, quantity, price }) => {
    if (isRequestingWater || !order?._id) return;
    try {
      setIsRequestingWater(true);
      const slug = getEffectiveSlug();
      const scope = getOrderScope(order);
      const res = await requestWaterApi({
        orderId: order._id,
        restaurantSlug: slug,
        tableIdentifier: order.tableNumber,
        productName,
        quantity,
        price,
        customerName: order.customerName || 'Guest',
        sessionId: getOrCreateSessionId(scope),
        guestId: getOrCreateGuestId(),
      });
      if (res.success) {
        toast.success(res.message || 'Water request sent!');
        if (res.order) {
          setOrder(res.order);
        }
        setIsRequestWaterOpen(false);
      } else {
        toast.error(res.message || 'Failed to request water');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to request water');
    } finally {
      setIsRequestingWater(false);
    }
  };

  const handleAddMoreItems = () => {
    let slug = getEffectiveSlug();
    const tableNum = order?.tableNumber || getTableSession()?.tableNumber || '1';
    if (slug) {
      navigate(`${customerBase}/${slug}/${tableNum}?mode=add_more`);
    } else {
      navigate(-1);
    }
  };

  // Deterministic Receipt Download from immutable Receipt collection snapshot
  const handleDownloadReceipt = async () => {
    if (isDownloadingReceipt || !order?._id) return;
    try {
      setIsDownloadingReceipt(true);
      const res = await fetchOrderReceiptApi(order._id);
      if (res.success && res.receipt) {
        generateReceiptPdf(res.receipt, { template: RECEIPT_TEMPLATES.THERMAL_80MM });
        toast.success('Receipt downloaded successfully!');
      } else {
        toast.error(res.message || 'Unable to download receipt snapshot');
      }
    } catch (err) {
      console.error('Failed to download receipt snapshot:', err);
      toast.error(err.response?.data?.message || 'Error generating receipt PDF');
    } finally {
      setIsDownloadingReceipt(false);
    }
  };

  // 1. Fetch initial order data
  useEffect(() => {
    let isMounted = true;
    const loadOrder = async () => {
      try {
        setLoading(true);
        const res = await fetchCustomerOrderTrackApi(orderId);
        if (isMounted && res.success && res.order) {
          setOrder(res.order);
          if (res.order.restaurantId && typeof res.order.restaurantId === 'object' && res.order.restaurantId.slug) {
            saveTableSession({
              restaurantId: res.order.restaurantId._id,
              restaurantSlug: res.order.restaurantId.slug,
              tableId: res.order.tableId?._id || res.order.tableId,
              tableNumber: res.order.tableNumber,
            });
          }
          syncTrackedOrderSession(res.order);
        }
      } catch (err) {
        if (isMounted) setError(err.response?.data?.message || 'Order not found');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (orderId) loadOrder();
    return () => {
      isMounted = false;
    };
  }, [orderId]);

  // 2. Real-time Socket.IO live updates (single shared socket, auto-rejoins on reconnect)
  useEffect(() => {
    if (!orderId) return undefined;

    const socket = getSharedSocket();
    const leaveOrderRoom = joinOrderRoom(orderId);

    const handleUpdate = (payload) => {
      const updatedOrder =
        payload?.order || (payload?.data && typeof payload.data === 'object' ? payload.data : payload);
      if (!updatedOrder || typeof updatedOrder !== 'object') return;
      const incomingId = String(updatedOrder._id || updatedOrder.orderId || updatedOrder.id || '');
      if (incomingId && incomingId !== String(orderId)) return;

      setOrder((prev) => {
        if (!prev) {
          syncTrackedOrderSession(updatedOrder);
          return updatedOrder;
        }
        const preservedRestaurant =
          typeof prev.restaurantId === 'object' && prev.restaurantId?.slug
            ? prev.restaurantId
            : updatedOrder.restaurantId;
        const merged = {
          ...prev,
          ...updatedOrder,
          restaurantId:
            typeof updatedOrder.restaurantId === 'object' && updatedOrder.restaurantId?.slug
              ? updatedOrder.restaurantId
              : preservedRestaurant,
        };
        syncTrackedOrderSession(merged);
        return merged;
      });
    };

    const handleWaiterHandled = (data) => {
      if (data?.order) handleUpdate(data.order);
    };

    const handleWaterServed = (data) => {
      if (data?.order) handleUpdate(data.order);
    };

    const handleStatusOnly = (data) => {
      if (data?.status) {
        setOrder((prev) => {
          if (!prev) return prev;
          const next = { ...prev, status: data.status };
          syncTrackedOrderSession(next);
          return next;
        });
      }
    };

    socket.on('order-updated', handleUpdate);
    socket.on('order.updated', handleUpdate);
    socket.on('status-updated', handleUpdate);
    socket.on('payment-updated', handleUpdate);
    socket.on('order.paid', handleUpdate);
    socket.on('waiter.handled', handleWaiterHandled);
    socket.on('water.served', handleWaterServed);
    socket.on('order:status_updated', handleStatusOnly);

    return () => {
      socket.off('order-updated', handleUpdate);
      socket.off('order.updated', handleUpdate);
      socket.off('status-updated', handleUpdate);
      socket.off('payment-updated', handleUpdate);
      socket.off('order.paid', handleUpdate);
      socket.off('waiter.handled', handleWaiterHandled);
      socket.off('water.served', handleWaterServed);
      socket.off('order:status_updated', handleStatusOnly);
      leaveOrderRoom();
    };
  }, [orderId]);

  if (loading) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-full border-3 border-emerald-200 border-t-[#16A34A] animate-spin mb-4" />
        <h3 className="font-bold text-slate-800 text-sm">Tracking Live Order...</h3>
        <p className="text-xs text-slate-400 mt-1">Connecting to kitchen telemetry</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mb-3">
          <FiAlertCircle className="w-8 h-8" />
        </div>
        <h3 className="font-bold text-slate-900 text-base">Order Not Found</h3>
        <p className="text-xs text-slate-500 max-w-xs mt-1">{error || 'Please scan table QR again.'}</p>
        <button
          onClick={() => navigate('/')}
          className="mt-6 px-5 py-2.5 rounded-xl bg-slate-900 text-white font-semibold text-xs"
        >
          Return Home
        </button>
      </div>
    );
  }

  const currentStatusIndex = STAGE_ORDER.indexOf(order.status);
  const isCancelled = order.status === 'cancelled';
  const restaurant = order.restaurantId;
  const effectiveSlug = getEffectiveSlug();
  const backToMenuPath = effectiveSlug
    ? `${customerBase}/${effectiveSlug}/${order.tableNumber || getTableSession()?.tableNumber || '1'}`
    : null;
  const isPaid = ['paid', 'paid_online', 'paid_cash'].includes(order.paymentStatus);

  // Payment Received Screen (shown automatically via Socket.IO when staff marks order paid)
  if (isPaid && !isCancelled) {
    return (
      <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-6">
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <div className="w-20 h-20 rounded-full bg-emerald-50 border border-emerald-200 text-[#16A34A] flex items-center justify-center mb-5 shadow-sm">
            <FiCheckCircle className="w-10 h-10" />
          </div>

          <h2 className="text-2xl font-black text-slate-900">Payment Received</h2>
          <p className="text-sm text-slate-600 mt-2">
            Your payment has been confirmed.
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Thank you for visiting.
          </p>

          <div className="w-full bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 mt-6 space-y-2 text-xs text-left">
            <div className="flex justify-between">
              <span className="text-slate-500">Order</span>
              <span className="font-bold font-mono text-slate-900">#{order.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Table</span>
              <span className="font-bold text-slate-900">Table {order.tableNumber}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-100 text-sm">
              <span className="font-bold text-slate-700">Total Paid</span>
              <span className="font-black text-[#16A34A]">{formatCurrency(order.grandTotal)}</span>
            </div>
          </div>

          <div className="w-full space-y-2.5 mt-6">
            <button
              type="button"
              onClick={handleDownloadReceipt}
              disabled={isDownloadingReceipt}
              className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
            >
              {isDownloadingReceipt ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Preparing Bill...</span>
                </>
              ) : (
                <>
                  <FiDownload className="w-4 h-4" />
                  <span>Download Bill</span>
                </>
              )}
            </button>

            {backToMenuPath && (
              <button
                type="button"
                onClick={() => navigate(backToMenuPath)}
                className="w-full py-3.5 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-[0.98] transition-all cursor-pointer"
              >
                <FiRotateCcw className="w-3.5 h-3.5" />
                <span>Back to Menu</span>
              </button>
            )}
          </div>
        </div>

        <CustomerFooter compact className="mt-8 rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto min-h-screen bg-[#F8FAFC] flex flex-col pb-10">
      {/* Top Header */}
      <div className="bg-white px-4 py-3.5 border-b border-slate-200/80 sticky top-0 z-30 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2">
          {restaurant?.slug && (
            <button
              onClick={() => navigate(`${customerBase}/${restaurant.slug}/${order.tableNumber}`)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              title="Back to Menu"
            >
              <FiArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <h2 className="font-extrabold text-sm text-slate-900 leading-tight">
              {restaurant?.restaurantName || 'Restaurant Order'}
            </h2>
            <p className="text-[11px] text-slate-400">
              Table {order.tableNumber} • {order.orderNumber}
            </p>
          </div>
        </div>

        {/* Live Status Badge */}
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#16A34A] bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
          <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-ping" />
          <span>LIVE</span>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Status Hero Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm text-center">
          {isCancelled ? (
            <div className="text-rose-500">
              <div className="w-14 h-14 rounded-full bg-rose-50 flex items-center justify-center mx-auto mb-2">
                <FiAlertCircle className="w-7 h-7" />
              </div>
              <h3 className="font-extrabold text-lg text-slate-900">Order Cancelled</h3>
              <p className="text-xs text-slate-500 mt-1">Please speak with restaurant staff.</p>
            </div>
          ) : (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Order Status
              </p>
              <h3 className="text-2xl font-black text-slate-900 mt-0.5 capitalize">
                {order.status === 'served'
                  ? 'Served 🎉'
                  : order.status === 'completed'
                  ? 'Completed ✨'
                  : order.status}
              </h3>
              <p className="text-xs text-slate-500 mt-1 flex items-center justify-center gap-1.5">
                <FiClock className="w-3.5 h-3.5 text-amber-500" />
                Est. Prep Time: <strong>~{order.estimatedPrepTime || 15} mins</strong>
              </p>
            </div>
          )}
        </div>

        {/* Quick Table Service Action Buttons */}
        {!isCancelled && order.status !== 'completed' && (
          <div className="grid grid-cols-3 gap-2 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-sm">
            <button
              type="button"
              onClick={() => setIsCallWaiterOpen(true)}
              disabled={waiterCooldown > 0}
              className={`py-3 px-2 rounded-xl flex flex-col items-center justify-center gap-1.5 transition-all text-center ${
                waiterCooldown > 0
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/80 active:scale-95 cursor-pointer'
              }`}
            >
              <span className="text-xl">🔔</span>
              <span className="text-[11px] font-extrabold leading-tight">
                {waiterCooldown > 0 ? `${waiterCooldown}s` : 'Call Waiter'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenWaterModal}
              className="py-3 px-2 rounded-xl flex flex-col items-center justify-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200/80 active:scale-95 transition-all cursor-pointer text-center"
            >
              <span className="text-xl">💧</span>
              <span className="text-[11px] font-extrabold leading-tight">Request Water</span>
            </button>

            <button
              type="button"
              onClick={handleAddMoreItems}
              className="py-3 px-2 rounded-xl flex flex-col items-center justify-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200/80 active:scale-95 transition-all cursor-pointer text-center"
            >
              <span className="text-xl">➕</span>
              <span className="text-[11px] font-extrabold leading-tight">Add More</span>
            </button>
          </div>
        )}

        {/* Simplified Live Timeline: Placed -> Accepted -> Served -> Completed */}
        {!isCancelled && (
          <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-4">
              Live Timeline
            </h4>

            <div className="relative pl-6 space-y-6">
              <div className="absolute left-[11px] top-3 bottom-3 w-0.5 bg-slate-100" />

              {STAGES.map((stage, idx) => {
                const Icon = stage.icon;
                const isPassed = currentStatusIndex > idx;
                const isCurrent = currentStatusIndex === idx;

                let circleClass = 'bg-slate-100 text-slate-400 border-2 border-white';
                if (isPassed) {
                  circleClass = 'bg-[#16A34A] text-white shadow-sm';
                } else if (isCurrent) {
                  circleClass = 'bg-[#16A34A] text-white ring-4 ring-emerald-100';
                }

                return (
                  <div key={stage.key} className="relative flex items-start gap-3.5">
                    <div
                      className={`absolute -left-6 top-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${circleClass}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>

                    <div className="pt-0.5">
                      <p
                        className={`text-xs font-bold ${
                          isCurrent
                            ? 'text-[#16A34A] text-sm'
                            : isPassed
                            ? 'text-slate-900'
                            : 'text-slate-400'
                        }`}
                      >
                        {stage.label}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                        {stage.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Order Items Breakdown Card */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex justify-between items-center pb-2 border-b border-slate-100">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Ordered Items ({(order?.items || []).length})
            </h4>
            <span className="text-xs font-bold text-slate-900 font-mono">
              #{order?.orderNumber}
            </span>
          </div>

          <div className="space-y-2.5">
            {(order?.items || []).map((item, idx) => (
              <div key={idx} className="flex justify-between items-start text-xs">
                <div className="flex items-start gap-2">
                  <CustomerVegBadge type={item.foodType} className="mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-900">
                      {item.itemName || item.name} × {item.quantity}
                    </span>
                    {item.specialInstructions && (
                      <p className="text-[10px] text-amber-700 italic">
                        "{item.specialInstructions}"
                      </p>
                    )}
                  </div>
                </div>

                <span className="font-bold text-slate-900 shrink-0">
                  {formatCurrency((item.sellingPrice || item.price) * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          {/* Pricing & Payment Breakdown */}
          <div className="border-t border-slate-100 pt-3 space-y-1.5 text-xs text-slate-500">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-medium">
                <span>Discount</span>
                <span>- {formatCurrency(order.discount)}</span>
              </div>
            )}
            {Number(order.serviceChargeAmount ?? order.serviceCharge ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>
                  Service Charge
                  {order.serviceChargeType === 'percentage' && Number(order.serviceChargeValue) > 0
                    ? ` (${order.serviceChargeValue}%)`
                    : ''}
                </span>
                <span>{formatCurrency(order.serviceChargeAmount ?? order.serviceCharge)}</span>
              </div>
            )}
            {Number(order.gstAmount ?? order.tax ?? 0) > 0 && (
              <div className="flex justify-between">
                <span>
                  GST{Number(order.gstPercentage) > 0 ? ` (${order.gstPercentage}%)` : ''}
                </span>
                <span>{formatCurrency(order.gstAmount ?? order.tax)}</span>
              </div>
            )}
            <div className="flex justify-between font-extrabold text-sm text-slate-900 pt-1 border-t border-slate-100">
              <span>Total Amount</span>
              <span className="text-[#16A34A]">{formatCurrency(order.grandTotal)}</span>
            </div>

            {/* Pay at Counter Note */}
            <div className="flex justify-between items-center pt-2 border-t border-slate-100 text-[11px]">
              <span className="font-semibold text-slate-500">Payment:</span>
              <span className="font-bold text-slate-700">Pay at Counter</span>
            </div>
          </div>
        </div>

        {/* Customer Receipt Download Button (Deterministic Receipt Snapshot, Only when COMPLETED) */}
        {order.status === 'completed' && (
          <button
            type="button"
            onClick={handleDownloadReceipt}
            disabled={isDownloadingReceipt}
            className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm active:scale-98 transition-all disabled:opacity-60 cursor-pointer"
          >
            {isDownloadingReceipt ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Preparing Receipt...</span>
              </>
            ) : (
              <>
                <FiDownload className="w-4 h-4" />
                <span>Download Receipt</span>
              </>
            )}
          </button>
        )}

        {/* Back To Menu Button */}
        {backToMenuPath && (
          <button
            type="button"
            onClick={() => navigate(backToMenuPath)}
            className="w-full py-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 shadow-xs active:scale-98 transition-all"
          >
            <FiRotateCcw className="w-3.5 h-3.5" />
            <span>Back to Menu / Order More</span>
          </button>
        )}

        {/* Craviti Customer Ordering Footer */}
        <CustomerFooter className="mt-8 rounded-2xl" />
      </div>

      {/* Table Service Modals */}
      <CallWaiterModal
        isOpen={isCallWaiterOpen}
        onClose={() => setIsCallWaiterOpen(false)}
        onConfirm={handleCallWaiterConfirm}
        cooldown={waiterCooldown}
        isLoading={isCallingWaiter}
        tableNumber={order?.tableNumber}
      />

      <RequestWaterModal
        isOpen={isRequestWaterOpen}
        onClose={() => setIsRequestWaterOpen(false)}
        onSubmit={handleWaterSubmit}
        onSubmitWater={handleWaterSubmit}
        options={waterOptions}
        waterOptions={waterOptions}
        isLoading={isRequestingWater}
        tableNumber={order?.tableNumber}
      />
    </div>
  );
};
