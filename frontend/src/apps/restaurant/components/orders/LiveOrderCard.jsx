import React from 'react';
import { motion } from 'framer-motion';
import {
  FiCheck,
  FiX,
  FiDollarSign,
  FiUser,
  FiChevronRight,
  FiClock,
  FiPrinter,
} from 'react-icons/fi';
import { MdOutlineDinnerDining } from 'react-icons/md';
import { StatusBadge } from '../StatusBadge';
import { LiveOrderTimer } from './LiveOrderTimer';
import { formatCurrency, formatTime } from '../../../../shared/utils/formatters';

export const LiveOrderCard = React.memo(({
  order,
  onStatusChange,
  onPaymentChange,
  onSelectOrder,
  onServiceAction,
  onGenerateKitchenSlip,
  isNew = false,
}) => {
  if (!order) return null;

  const isFinished = ['completed', 'cancelled'].includes(order.status);
  const isPaid = ['paid', 'paid_online', 'paid_cash'].includes(order.paymentStatus);
  const hasExitAlert = Boolean(order.exitAlertActive && !isFinished && !isPaid);
  const isCashPending =
    order.paymentStatus === 'pending' ||
    (order.paymentMethod === 'cash' && order.paymentStatus !== 'paid_cash');
  const items = Array.isArray(order.items) ? order.items : [];
  const pendingServices = Array.isArray(order.serviceRequests)
    ? order.serviceRequests.filter((r) => r.status === 'pending')
    : [];

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className={`bg-white rounded-2xl border transition-all shadow-sm hover:shadow-md flex flex-col justify-between overflow-hidden cursor-pointer ${
        isNew
          ? 'ring-2 ring-emerald-500 border-emerald-400'
          : order.status === 'placed'
          ? 'border-amber-300 bg-amber-50/15'
          : 'border-slate-200'
      }`}
      onClick={() => onSelectOrder && onSelectOrder(order)}
    >
      {/* Top Bar: Table Number, Order ID & Timer */}
      <div className="p-3.5 pb-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-[#16A34A] flex items-center justify-center font-extrabold text-xs border border-emerald-200 shrink-0">
            T{order.tableNumber}
          </div>
          <div>
            <h4 className="font-extrabold text-xs font-mono text-slate-900 leading-tight">
              {order.orderNumber}
            </h4>
            <p className="text-[10px] text-slate-400">
              {formatTime(order.createdAt)} • {order.customerName || 'Guest'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <LiveOrderTimer
            createdAt={order.createdAt}
            estimatedPrepTime={order.estimatedPrepTime || 15}
            isFinished={isFinished}
          />
          <StatusBadge status={order.status} size="sm" />
        </div>
      </div>

      {/* Smart Exit Alert Flag (visible until paid or completed) */}
      {hasExitAlert && (
        <div className="px-3.5 py-2 bg-red-600 text-white text-[11px] font-extrabold flex items-center justify-between gap-2">
          <span>⚠ Left Premises</span>
          {typeof order.lastDistance === 'number' && (
            <span className="font-mono text-[10px] bg-red-700/80 px-2 py-0.5 rounded-full">
              {order.lastDistance} m
            </span>
          )}
        </div>
      )}

      {/* Pending Table Service Badges (Waiter Call / Water Request) */}
      {pendingServices.length > 0 && (
        <div
          className="p-2.5 bg-amber-50/80 border-b border-amber-200/60 space-y-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {pendingServices.map((req) => (
            <div
              key={req.requestId || req._id}
              className="flex items-center justify-between text-xs py-1.5 px-2 rounded-lg bg-white border border-amber-200 shadow-2xs gap-1.5"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-sm shrink-0">{req.type === 'waiter' ? '🔔' : '💧'}</span>
                <div className="truncate">
                  <div className="font-extrabold text-amber-950 flex items-center gap-1">
                    <span>{req.type === 'waiter' ? 'Waiter Calling' : 'Water Requested'}</span>
                    {req.type === 'water' && (
                      <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded font-bold">
                        Qty: {req.quantity || 1}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 truncate">
                    {req.type === 'waiter'
                      ? 'Customer requested assistance'
                      : `${req.productName || 'Water'}${req.price > 0 ? ` • ₹${req.price * (req.quantity || 1)}` : ' • Free'}`}
                  </p>
                </div>
              </div>

              {onServiceAction && (
                <div className="flex items-center gap-1 shrink-0">
                  {req.type === 'waiter' ? (
                    <button
                      type="button"
                      onClick={() =>
                        onServiceAction(order._id, req.requestId || req._id, 'handled')
                      }
                      className="px-2.5 py-1 rounded-md text-[11px] font-extrabold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 transition-all shadow-2xs cursor-pointer"
                    >
                      Handled
                    </button>
                  ) : (
                    <>
                      {!req.addedToBill ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onServiceAction(order._id, req.requestId || req._id, 'add_to_bill')
                            }
                            className="px-2.5 py-1 rounded-md text-[11px] font-extrabold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 transition-all shadow-2xs cursor-pointer"
                            title="Add water bottle to bill"
                          >
                            Add To Bill
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onServiceAction(order._id, req.requestId || req._id, 'dismiss')
                            }
                            className="px-2 py-1 rounded-md text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 active:scale-95 transition-all shadow-2xs cursor-pointer"
                            title="Dismiss water request"
                          >
                            Dismiss
                          </button>
                        </>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200">
                          ✓ Added to Bill
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Middle: Dish List & Special Notes */}
      <div className="p-3.5 space-y-2 flex-1">
        <div className="space-y-1.5">
          {items.map((item, idx) => (
            <div key={idx} className="text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 line-clamp-1">
                  <span className="font-extrabold text-slate-900">{item.quantity}×</span>{' '}
                  {item.itemName || item.name || 'Dish'}
                </span>
                <span className="text-[11px] font-bold text-slate-600 shrink-0 ml-2">
                  {formatCurrency((item.sellingPrice || item.price || 0) * (item.quantity || 1))}
                </span>
              </div>

              {/* Special Instructions Pill */}
              {item.specialInstructions && (
                <p className="text-[10px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 mt-0.5 inline-block">
                  Note: {item.specialInstructions}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Kitchen Slip (KOT) Action Bar */}
      {onGenerateKitchenSlip && !isFinished && (
        <div
          className="px-3 py-2 border-t border-slate-100 bg-white flex items-center justify-between gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {order.kitchenSlipGenerated ? 'KOT Generated' : 'Kitchen Slip'}
          </span>
          <button
            type="button"
            onClick={() => onGenerateKitchenSlip(order)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
              order.kitchenSlipGenerated
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
            }`}
          >
            <FiPrinter className="w-3 h-3" />
            <span>{order.kitchenSlipGenerated ? 'Reprint Kitchen Slip' : 'Generate Kitchen Slip'}</span>
          </button>
        </div>
      )}

      {/* Bottom Bar: Total, Payment Status & Simplified Action Buttons */}
      <div className="p-3 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total
            </span>
            <span className="text-xs font-extrabold text-slate-900">
              {formatCurrency(order.grandTotal)}
            </span>
          </div>

          <span
            className={`text-[10px] font-bold uppercase tracking-wider block ${
              order.paymentStatus === 'paid_cash' || order.paymentStatus === 'paid_online'
                ? 'text-emerald-600'
                : 'text-amber-600'
            }`}
          >
            {order.paymentStatus === 'paid_cash'
              ? 'Paid Cash'
              : order.paymentStatus === 'paid_online'
              ? 'Paid Online'
              : 'Pending (Cash)'}
          </span>
        </div>

        {/* Simplified Actions: Placed -> Accepted -> Served -> Auto Complete */}
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {/* Action 1: If Placed -> Accept Order / Reject */}
          {order.status === 'placed' && onStatusChange && (
            <>
              <button
                type="button"
                onClick={() => onStatusChange(order._id, 'cancelled', 'Rejected by staff')}
                className="px-2 py-1.5 rounded-lg text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => onStatusChange(order._id, 'accepted')}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white bg-[#16A34A] hover:bg-[#15803d] shadow-sm transition-all active:scale-95"
              >
                Accept Order
              </button>
            </>
          )}

          {/* Action 2: If Accepted or Preparing -> Mark Served */}
          {['accepted', 'preparing'].includes(order.status) && onStatusChange && (
            <button
              type="button"
              onClick={() => onStatusChange(order._id, 'served')}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-all active:scale-95 flex items-center gap-1"
            >
              <MdOutlineDinnerDining className="w-4 h-4" />
              Mark Served
            </button>
          )}

          {/* Action 3: If Served & Pending -> Cash / UPI / Card (Auto completes & frees table!) */}
          {order.status === 'served' && isCashPending && onPaymentChange && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onPaymentChange(order._id, 'paid_cash', 'cash')}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-all active:scale-95"
              >
                Cash
              </button>
              <button
                type="button"
                onClick={() => onPaymentChange(order._id, 'paid_online', 'upi')}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-all active:scale-95"
              >
                UPI
              </button>
              <button
                type="button"
                onClick={() => onPaymentChange(order._id, 'paid_online', 'card')}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-slate-800 hover:bg-slate-900 shadow-sm transition-all active:scale-95"
              >
                Card
              </button>
            </div>
          )}

          {/* Read Only / Finished indicator */}
          {isFinished && (
            <button
              type="button"
              onClick={() => onSelectOrder && onSelectOrder(order)}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <FiChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
});

export default LiveOrderCard;
