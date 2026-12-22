import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FiX,
  FiPrinter,
  FiDownload,
  FiUser,
  FiPhone,
  FiEdit2,
  FiPlus,
  FiMinus,
  FiTrash2,
  FiSearch,
  FiTag,
  FiCheck,
} from 'react-icons/fi';
import { StatusBadge } from '../StatusBadge';
import { CustomerVegBadge } from '../../../customer/components/CustomerVegBadge';
import { formatCurrency, formatDateTime } from '../../../../shared/utils/formatters';
import { safeLower } from '../../../../shared/utils/string';
import {
  fetchOrderReceiptApi,
  applyOrderDiscountApi,
  editOngoingOrderApi,
} from '../../../../shared/services/orderService';
import { fetchMenuItemsApi } from '../../services/menuService';
import { calculateRestaurantBillApi } from '../../services/settingsService';
import { useSettings } from '../../context/SettingsContext';
import { generateReceiptPdf, RECEIPT_TEMPLATES } from '../../../../shared/utils/receiptGenerator';
import { networkMonitor, getOfflineReceipt, isOfflineOrderId } from '../../../../offline';
import toast from 'react-hot-toast';

export const OrderDetailsModal = ({
  order,
  isOpen,
  onClose,
  onStatusChange,
  onPaymentChange,
  onServiceAction,
  onOrderUpdated,
  onGenerateKitchenSlip,
  restaurantName,
}) => {
  const { settings } = useSettings();
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);

  // Discount Before Payment State
  const [discountType, setDiscountType] = useState('none');
  const [discountValue, setDiscountValue] = useState('');
  const [applyingDiscount, setApplyingDiscount] = useState(false);

  // Ongoing Order Edit State
  const [isEditingItems, setIsEditingItems] = useState(false);
  const [draftItems, setDraftItems] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [savingItems, setSavingItems] = useState(false);

  useEffect(() => {
    if (!order || !isOpen) {
      setIsEditingItems(false);
      setMenuSearch('');
      return;
    }
    setDiscountType(order.billDiscount?.type || 'none');
    setDiscountValue(order.billDiscount?.value ? String(order.billDiscount.value) : '');
    setIsEditingItems(false);
    setMenuSearch('');
  }, [order?._id, order?.billDiscount?.type, order?.billDiscount?.value, isOpen]);

  const items = Array.isArray(order?.items) ? order.items : [];

  const canApplyDiscount =
    Boolean(order) &&
    order.paymentStatus === 'pending' &&
    !['completed', 'cancelled'].includes(order.status);

  const canEditItems =
    Boolean(order) &&
    ['accepted', 'served'].includes(order.status) &&
    order.paymentStatus === 'pending';

  const isCashPending = order?.paymentStatus === 'pending';

  const maxFlatDiscount = useMemo(() => {
    let fullSub = 0;
    let itemDisc = 0;
    for (const i of items) {
      const orig = Number(i.originalPrice) || Number(i.sellingPrice) || Number(i.price) || 0;
      const sell = Number(i.sellingPrice) || Number(i.price) || orig;
      const qty = Math.max(1, parseInt(i.quantity, 10) || 1);
      fullSub += orig * qty;
      itemDisc += Math.max(0, (orig - sell) * qty);
    }
    return Math.max(0, Math.round((fullSub - itemDisc) * 100) / 100);
  }, [items]);

  const filteredMenuToAdd = useMemo(() => {
    const available = (Array.isArray(menuItems) ? menuItems : []).filter(
      (m) => m.availability !== 'out_of_stock'
    );
    const q = safeLower(menuSearch);
    if (!q) return available.slice(0, 8);
    return available
      .filter((m) => safeLower(m.itemName).includes(q))
      .slice(0, 12);
  }, [menuItems, menuSearch]);

  // Server-calculated preview while editing items (frontends never calculate taxes/charges)
  const [editPreview, setEditPreview] = useState(null);

  useEffect(() => {
    if (!isEditingItems || !Array.isArray(draftItems) || draftItems.length === 0) {
      setEditPreview(null);
      return undefined;
    }

    let cancelled = false;
    calculateRestaurantBillApi({
      items: draftItems.map((item) => ({
        itemId: item.itemId || item.menuItemId,
        menuItemId: item.menuItemId || item.itemId,
        originalPrice: Number(item.originalPrice) || Number(item.sellingPrice) || Number(item.price) || 0,
        sellingPrice: Number(item.sellingPrice) || Number(item.price) || Number(item.originalPrice) || 0,
        quantity: Math.max(1, parseInt(item.quantity, 10) || 1),
      })),
      billDiscount: order?.billDiscount || { type: 'none', value: 0 },
      packagingCharge: Number(order?.packagingCharge) || 0,
    })
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || res;
        if (data && typeof data.grandTotal === 'number') {
          setEditPreview({
            subtotal: data.subtotal,
            discount: data.discount,
            serviceCharge: data.serviceChargeAmount,
            serviceChargeType: data.serviceChargeType,
            serviceChargeValue: data.serviceChargeValue,
            tax: data.gstAmount,
            gstPercentage: data.gstPercentage,
            grandTotal: data.grandTotal,
          });
        }
      })
      .catch(() => {
        // Keep previous preview on transient error
      });

    return () => {
      cancelled = true;
    };
  }, [isEditingItems, draftItems, order?.billDiscount, order?.packagingCharge, settings]);

  if (!isOpen || !order) return null;

  const handleDownloadReceipt = async () => {
    if (isDownloadingReceipt || !order?._id) return;
    try {
      setIsDownloadingReceipt(true);
      const res =
        networkMonitor.isOffline() || isOfflineOrderId(order._id)
          ? await getOfflineReceipt({ orderId: order._id })
          : await fetchOrderReceiptApi(order._id);
      const receiptData = res.receipt || res.data?.receipt;
      if (res.success && receiptData) {
        generateReceiptPdf(receiptData, { template: RECEIPT_TEMPLATES.THERMAL_80MM });
        toast.success('Thermal receipt downloaded successfully!');
      } else {
        toast.error(res.message || 'Unable to load receipt snapshot');
      }
    } catch (err) {
      console.error('Failed to download receipt snapshot:', err);
      toast.error(err.response?.data?.message || 'Error generating receipt PDF');
    } finally {
      setIsDownloadingReceipt(false);
    }
  };

  const handleApplyDiscount = async () => {
    const val = discountType === 'none' ? 0 : Number(discountValue);
    if (discountType !== 'none' && (!Number.isFinite(val) || val < 0)) {
      toast.error('Enter a valid non-negative discount');
      return;
    }
    if (discountType === 'percentage' && (val < 0 || val > 100)) {
      toast.error('Percentage discount must be between 0% and 100%');
      return;
    }
    if (discountType === 'flat' && val > maxFlatDiscount) {
      toast.error(`Discount cannot exceed subtotal (${formatCurrency(maxFlatDiscount)})`);
      return;
    }

    try {
      setApplyingDiscount(true);
      const res = await applyOrderDiscountApi(order._id, {
        type: discountType,
        value: val,
      });
      if (res.success && res.order) {
        toast.success(discountType === 'none' ? 'Discount cleared' : 'Discount applied');
        onOrderUpdated && onOrderUpdated(res.order);
      } else {
        toast.error(res.message || 'Failed to apply discount');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to apply discount');
    } finally {
      setApplyingDiscount(false);
    }
  };

  const handleStartEditItems = async () => {
    setDraftItems(
      items.map((i) => ({
        itemId: i.itemId || i.menuItemId || i._id,
        menuItemId: i.menuItemId || i.itemId || i._id,
        itemName: i.itemName || i.name || 'Dish',
        originalPrice: Number(i.originalPrice) || Number(i.price) || Number(i.sellingPrice) || 0,
        price: Number(i.price) || Number(i.originalPrice) || Number(i.sellingPrice) || 0,
        sellingPrice: Number(i.sellingPrice) || Number(i.price) || Number(i.originalPrice) || 0,
        quantity: Math.max(1, parseInt(i.quantity, 10) || 1),
        specialInstructions: i.specialInstructions || '',
        foodType: i.foodType || 'veg',
      }))
    );
    setIsEditingItems(true);

    if (menuItems.length === 0) {
      try {
        setLoadingMenu(true);
        const res = await fetchMenuItemsApi({ limit: 500 });
        if (res.success && Array.isArray(res.data?.items)) {
          setMenuItems(res.data.items);
        }
      } catch {
        toast.error('Failed to load menu catalog');
      } finally {
        setLoadingMenu(false);
      }
    }
  };

  const handleAddMenuItemToDraft = (menuItem) => {
    setDraftItems((prev) => {
      const idx = prev.findIndex(
        (d) => String(d.menuItemId || d.itemId) === String(menuItem._id) && !d.specialInstructions
      );
      if (idx > -1) {
        return prev.map((d, i) => (i === idx ? { ...d, quantity: d.quantity + 1 } : d));
      }
      return [
        ...prev,
        {
          itemId: menuItem._id,
          menuItemId: menuItem._id,
          itemName: menuItem.itemName,
          originalPrice: Number(menuItem.price) || 0,
          price: Number(menuItem.price) || 0,
          sellingPrice: Number(menuItem.sellingPrice) || Number(menuItem.price) || 0,
          quantity: 1,
          specialInstructions: '',
          foodType: menuItem.foodType || 'veg',
        },
      ];
    });
  };

  const handleSaveEditedItems = async () => {
    if (draftItems.length === 0) {
      toast.error('Order must have at least one menu item');
      return;
    }
    try {
      setSavingItems(true);
      const res = await editOngoingOrderApi(
        order._id,
        draftItems.map((d) => ({
          itemId: d.itemId,
          menuItemId: d.menuItemId,
          itemName: d.itemName,
          quantity: d.quantity,
          specialInstructions: d.specialInstructions || '',
        }))
      );
      if (res.success && res.order) {
        toast.success('Order items updated');
        onOrderUpdated && onOrderUpdated(res.order);
        setIsEditingItems(false);
      } else {
        toast.error(res.message || 'Failed to update order items');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to update order items');
    } finally {
      setSavingItems(false);
    }
  };

  const summary = editPreview || {
    subtotal: order.subtotal,
    discount: order.discount,
    serviceCharge: order.serviceChargeAmount ?? order.serviceCharge,
    serviceChargeType: order.serviceChargeType || 'percentage',
    serviceChargeValue: Number(order.serviceChargeValue || 0),
    tax: order.gstAmount ?? order.tax,
    gstPercentage: Number(order.gstPercentage || 0),
    grandTotal: order.grandTotal,
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 15 }}
          className="relative bg-white w-full max-w-2xl rounded-2xl shadow-2xl flex flex-col max-h-[92vh] z-10 overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#16A34A] flex items-center justify-center font-extrabold text-sm border border-emerald-100">
                T{order.tableNumber}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-base text-slate-900 font-mono">
                    {order.orderNumber}
                  </h3>
                  <StatusBadge status={order.status} size="sm" />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ordered on {formatDateTime(order.createdAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onGenerateKitchenSlip && !['completed', 'cancelled'].includes(order.status) && (
                <button
                  type="button"
                  onClick={() => onGenerateKitchenSlip(order)}
                  className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FiPrinter className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {order.kitchenSlipGenerated ? 'Reprint Kitchen Slip' : 'Generate Kitchen Slip'}
                  </span>
                </button>
              )}
              {order.status === 'completed' && (
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  disabled={isDownloadingReceipt}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs disabled:opacity-60 cursor-pointer"
                  title="Download Receipt (Thermal PDF)"
                >
                  <FiDownload className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download Receipt</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors"
                title="Print / Download Receipt"
              >
                <FiPrinter className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1">
            {/* Smart Exit Information (Shown when exit alert has been triggered or active) */}
            {(order.exitAlertActive || order.exitAlertTriggered) && (
              <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-red-700">
                    ⚠ Smart Exit Information
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      order.exitAlertActive &&
                      !['paid', 'paid_online', 'paid_cash'].includes(order.paymentStatus) &&
                      !['completed', 'cancelled'].includes(order.status)
                        ? 'bg-red-600 text-white'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {order.exitAlertActive &&
                    !['paid', 'paid_online', 'paid_cash'].includes(order.paymentStatus) &&
                    !['completed', 'cancelled'].includes(order.status)
                      ? 'Left Premises'
                      : 'Cleared'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-lg bg-white border border-red-100 p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Last Seen
                    </span>
                    <span className="font-semibold text-slate-900">
                      {order.lastSeenAt ? formatDateTime(order.lastSeenAt) : '--'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white border border-red-100 p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Distance
                    </span>
                    <span className="font-semibold text-red-700">
                      {typeof order.lastDistance === 'number'
                        ? `${order.lastDistance} meters`
                        : '--'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white border border-red-100 p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Status
                    </span>
                    <span className="font-semibold text-slate-900">
                      {order.exitStatus === 'outside'
                        ? 'Outside Restaurant'
                        : order.exitStatus === 'inside'
                        ? 'Inside Restaurant'
                        : 'Unknown'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white border border-red-100 p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Latitude
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {typeof order.lastKnownLatitude === 'number'
                        ? order.lastKnownLatitude.toFixed(6)
                        : '--'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white border border-red-100 p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Longitude
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {typeof order.lastKnownLongitude === 'number'
                        ? order.lastKnownLongitude.toFixed(6)
                        : '--'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white border border-red-100 p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-slate-400">
                      Alert Time
                    </span>
                    <span className="font-semibold text-slate-900">
                      {order.exitAlertTime ? formatDateTime(order.exitAlertTime) : '--'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Customer & Table Meta */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl border border-slate-100 bg-slate-50">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Customer
                </p>
                <p className="font-bold text-xs text-slate-800 mt-1 flex items-center gap-1.5">
                  <FiUser className="w-3.5 h-3.5 text-slate-400" />
                  <span>{order.customerName || 'Guest'}</span>
                </p>
                {order.customerPhone && (
                  <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                    <FiPhone className="w-3 h-3 text-slate-400" />
                    <span>{order.customerPhone}</span>
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl border border-slate-100 bg-slate-50">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Dining Table
                </p>
                <p className="font-bold text-xs text-slate-800 mt-1">
                  Table {order.tableNumber}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {order.tableId?.floor || 'Main Hall'}
                </p>
              </div>

              <div className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex flex-col justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Payment Status
                  </p>
                  <p className="font-bold text-xs mt-1 capitalize text-slate-800">
                    {order.paymentStatus === 'paid_cash'
                      ? 'Paid Cash'
                      : order.paymentStatus === 'paid_online'
                      ? 'Paid Online'
                      : 'Pending Payment'}
                  </p>
                </div>
              </div>
            </div>

            {/* Table Service Requests (Waiter Calls / Water Requests) */}
            {Array.isArray(order.serviceRequests) && order.serviceRequests.length > 0 && (
              <div>
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-2">
                  Table Service Requests
                </h4>
                <div className="space-y-2">
                  {order.serviceRequests.map((req) => (
                    <div
                      key={req.requestId || req._id}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{req.type === 'waiter' ? '🔔' : '💧'}</span>
                        <div>
                          <p className="font-bold text-xs text-slate-900">
                            {req.type === 'waiter'
                              ? 'Waiter Call'
                              : `Water Request: ${req.quantity || 1}× ${req.productName || 'Water'}`}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {req.status === 'pending'
                              ? 'Pending assistance'
                              : req.status === 'handled'
                              ? `Handled by ${req.handledBy || 'staff'}`
                              : `Served by ${req.handledBy || 'staff'}`}
                            {req.price > 0 && ` • ₹${req.price * (req.quantity || 1)}`}
                          </p>
                        </div>
                      </div>

                      {req.status === 'pending' && onServiceAction ? (
                        <div className="flex items-center gap-1.5">
                          {req.type === 'waiter' ? (
                            <button
                              type="button"
                              onClick={() =>
                                onServiceAction(order._id, req.requestId || req._id, 'handled')
                              }
                              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 transition-all shadow-xs cursor-pointer"
                            >
                              Mark Handled
                            </button>
                          ) : (
                            <>
                              {!req.addedToBill && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onServiceAction(order._id, req.requestId || req._id, 'add_to_bill')
                                  }
                                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all shadow-xs cursor-pointer"
                                >
                                  Add To Bill
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onServiceAction(order._id, req.requestId || req._id, 'dismiss')
                                }
                                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 active:scale-95 transition-all shadow-xs cursor-pointer"
                              >
                                Dismiss
                              </button>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          ✓ {req.addedToBill ? 'Added to Bill' : req.status === 'handled' ? 'Handled' : req.status === 'cancelled' ? 'Dismissed' : 'Served'}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Ordered Dishes List (+ Ongoing Edit Mode) */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400">
                  Ordered Items ({isEditingItems ? draftItems.length : items.length})
                </h4>

                {canEditItems && !isEditingItems && (
                  <button
                    type="button"
                    onClick={handleStartEditItems}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center gap-1.5 cursor-pointer"
                  >
                    <FiEdit2 className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>Edit Items</span>
                  </button>
                )}

                {isEditingItems && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsEditingItems(false)}
                      disabled={savingItems}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEditedItems}
                      disabled={savingItems || draftItems.length === 0}
                      className="px-3 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      <FiCheck className="w-3.5 h-3.5" />
                      <span>{savingItems ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </div>
                )}
              </div>

              {!isEditingItems ? (
                <div className="border border-slate-100 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <div key={idx} className="p-3 flex items-start justify-between gap-3 bg-white">
                      <div className="flex items-start gap-2.5">
                        <CustomerVegBadge type={item.foodType} className="mt-0.5" />
                        <div>
                          <p className="font-bold text-xs text-slate-900 leading-tight">
                            {item.quantity}× {item.itemName || item.name || 'Dish'}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {formatCurrency(item.sellingPrice || item.price || 0)} each
                          </p>

                          {item.specialInstructions && (
                            <div className="mt-1.5 inline-block bg-amber-50 text-amber-800 border border-amber-200/80 rounded-md px-2 py-0.5 text-[11px] font-medium">
                              Kitchen Note: <strong>{item.specialInstructions}</strong>
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="font-extrabold text-xs text-slate-900">
                        {formatCurrency((item.sellingPrice || item.price || 0) * (item.quantity || 1))}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
                    {draftItems.map((item, idx) => (
                      <div key={idx} className="p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <CustomerVegBadge type={item.foodType} />
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-slate-900 truncate">
                                {item.itemName}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {formatCurrency(item.sellingPrice || item.price || 0)} each
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftItems((prev) =>
                                    prev.map((d, i) =>
                                      i === idx ? { ...d, quantity: Math.max(1, d.quantity - 1) } : d
                                    )
                                  )
                                }
                                className="w-6 h-6 flex items-center justify-center text-slate-700 hover:bg-white rounded cursor-pointer"
                              >
                                <FiMinus className="w-3 h-3" />
                              </button>
                              <span className="w-6 text-center text-xs font-black text-slate-900 font-mono">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftItems((prev) =>
                                    prev.map((d, i) =>
                                      i === idx ? { ...d, quantity: d.quantity + 1 } : d
                                    )
                                  )
                                }
                                className="w-6 h-6 flex items-center justify-center text-slate-700 hover:bg-white rounded cursor-pointer"
                              >
                                <FiPlus className="w-3 h-3" />
                              </button>
                            </div>

                            <span className="font-extrabold text-xs text-slate-900 min-w-14 text-right">
                              {formatCurrency(
                                (item.sellingPrice || item.price || 0) * (item.quantity || 1)
                              )}
                            </span>

                            <button
                              type="button"
                              disabled={draftItems.length <= 1}
                              onClick={() =>
                                setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                              title="Remove item"
                            >
                              <FiTrash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          placeholder="Item note / special instructions..."
                          value={item.specialInstructions || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftItems((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, specialInstructions: val } : d
                              )
                            );
                          }}
                          className="w-full text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#16A34A]"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Add Menu Item Picker */}
                  <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                    <div className="relative">
                      <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Add menu item to order..."
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        className="w-full text-xs pl-8 pr-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#16A34A]"
                      />
                    </div>

                    {loadingMenu ? (
                      <p className="text-[11px] text-slate-400 py-2 text-center">
                        Loading menu items...
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                        {filteredMenuToAdd.map((m) => (
                          <button
                            key={m._id}
                            type="button"
                            onClick={() => handleAddMenuItemToDraft(m)}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#16A34A] text-left text-xs cursor-pointer"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <CustomerVegBadge type={m.foodType} />
                              <span className="font-semibold text-slate-800 truncate">
                                {m.itemName}
                              </span>
                            </div>
                            <span className="font-bold text-[#16A34A] shrink-0">
                              + {formatCurrency(m.sellingPrice || m.price || 0)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Bill Summary, Discount Before Payment & Payment Methods */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
              {/* Discount Control (Restaurant Panel Only, Before Payment) */}
              {canApplyDiscount && !isEditingItems && (
                <div className="pb-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <FiTag className="w-3.5 h-3.5 text-amber-600" />
                    <span>Discount</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={discountType}
                      onChange={(e) => {
                        const nextType = e.target.value;
                        setDiscountType(nextType);
                        if (nextType === 'none') setDiscountValue('');
                      }}
                      className="text-xs px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-slate-800 focus:outline-none focus:ring-1 focus:ring-[#16A34A]"
                    >
                      <option value="none">None</option>
                      <option value="flat">Flat ₹</option>
                      <option value="percentage">% Percent</option>
                    </select>
                    {discountType !== 'none' && (
                      <input
                        type="number"
                        min="0"
                        max={discountType === 'percentage' ? 100 : maxFlatDiscount}
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        placeholder={discountType === 'percentage' ? '0-100' : 'Amount'}
                        className="w-20 text-xs px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-bold text-right text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#16A34A]"
                      />
                    )}
                    <button
                      type="button"
                      disabled={applyingDiscount}
                      onClick={handleApplyDiscount}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {applyingDiscount ? '...' : 'Apply'}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-between text-xs text-slate-600">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-900">{formatCurrency(summary.subtotal)}</span>
              </div>
              {summary.discount > 0 && (
                <div className="flex justify-between text-xs font-semibold text-emerald-600">
                  <span>
                    Discount
                    {order.billDiscount?.type === 'percentage'
                      ? ` (${order.billDiscount.value}%)`
                      : ''}
                  </span>
                  <span>- {formatCurrency(summary.discount)}</span>
                </div>
              )}
              {summary.serviceCharge > 0 && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>
                    Service Charge
                    {summary.serviceChargeType === 'percentage' && summary.serviceChargeValue > 0
                      ? ` (${summary.serviceChargeValue}%)`
                      : ''}
                  </span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(summary.serviceCharge)}
                  </span>
                </div>
              )}
              {summary.tax > 0 && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>
                    GST{summary.gstPercentage > 0 ? ` (${summary.gstPercentage}%)` : ''}
                  </span>
                  <span className="font-semibold text-slate-900">{formatCurrency(summary.tax)}</span>
                </div>
              )}
              <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-extrabold text-slate-900">
                <span>Grand Total</span>
                <span className="text-[#16A34A] text-base">{formatCurrency(summary.grandTotal)}</span>
              </div>

              {/* Payment Method Actions when Served & Payment Pending */}
              {order.status === 'served' && isCashPending && onPaymentChange && !isEditingItems && (
                <div className="pt-2.5 border-t border-slate-200 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Payment Method
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onPaymentChange(order._id, 'paid_cash', 'cash')}
                      className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Cash
                    </button>
                    <button
                      type="button"
                      onClick={() => onPaymentChange(order._id, 'paid_online', 'upi')}
                      className="py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      UPI
                    </button>
                    <button
                      type="button"
                      onClick={() => onPaymentChange(order._id, 'paid_online', 'card')}
                      className="py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Card
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Status History Timeline */}
            <div>
              <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 mb-3">
                Order Activity Timeline
              </h4>

              <div className="relative pl-6 space-y-3.5 border-l-2 border-slate-100 ml-2">
                {(order.statusHistory || []).map((hist, idx) => (
                  <div key={idx} className="relative">
                    <span className="absolute -left-[31px] top-0.5 w-3 h-3 rounded-full bg-[#16A34A] border-2 border-white ring-2 ring-emerald-100" />
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-bold text-slate-900 capitalize">
                        {hist.status}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(hist.timestamp)}
                      </span>
                    </div>
                    {hist.note && (
                      <p className="text-[11px] text-slate-500 mt-0.5">{hist.note}</p>
                    )}
                    <span className="text-[10px] text-slate-400 font-mono">
                      By: {hist.updatedBy}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">Quick Move:</span>
              {['placed', 'accepted', 'preparing', 'served', 'completed'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onStatusChange(order._id, st)}
                  disabled={order.status === st}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg capitalize transition-colors ${
                    order.status === st
                      ? 'bg-slate-900 text-white cursor-default'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {(order.status === 'completed' || order.paymentStatus === 'paid' || order.paymentStatus === 'paid_cash' || order.paymentStatus === 'paid_online') && (
                <button
                  type="button"
                  onClick={handleDownloadReceipt}
                  disabled={isDownloadingReceipt}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  <FiDownload className="w-3.5 h-3.5" />
                  <span>Download Receipt</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
