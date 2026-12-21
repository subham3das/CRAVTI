import { useEffect, useRef } from 'react';
import { sendOrderLocationUpdateApi } from '../../../shared/services/orderService';

const MONITOR_INTERVAL_MS = 20 * 1000;
const GEO_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

const PAID_STATUSES = new Set(['paid', 'paid_online', 'paid_cash']);
const FINISHED_STATUSES = new Set(['completed', 'cancelled']);

/**
 * Silent background location monitor for active, unpaid QR orders.
 * Never shows any UI, warning, popup, sound, or message to the customer.
 * Backend performs all distance calculations and alert decisions.
 */
export const useOrderExitMonitor = (order) => {
  const stoppedRef = useRef(false);
  const inFlightRef = useRef(false);

  const orderId = order?._id ? String(order._id) : '';
  const paymentStatus = order?.paymentStatus || 'pending';
  const orderStatus = order?.status || 'placed';
  const isQrOrder = String(order?.orderSource || 'QR').toUpperCase() === 'QR';
  const shouldMonitor =
    Boolean(orderId) &&
    isQrOrder &&
    !PAID_STATUSES.has(paymentStatus) &&
    !FINISHED_STATUSES.has(orderStatus);

  useEffect(() => {
    stoppedRef.current = !shouldMonitor;
    if (!shouldMonitor) return undefined;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return undefined;

    const sendPing = () => {
      if (stoppedRef.current || inFlightRef.current) return;
      inFlightRef.current = true;

      try {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            if (stoppedRef.current) {
              inFlightRef.current = false;
              return;
            }
            try {
              const res = await sendOrderLocationUpdateApi({
                orderId,
                latitude: Number(pos?.coords?.latitude),
                longitude: Number(pos?.coords?.longitude),
              });
              if (res && res.monitoring === false) {
                stoppedRef.current = true;
              }
            } catch {
              // Silent failure — never interrupt customer experience
            } finally {
              inFlightRef.current = false;
            }
          },
          () => {
            // Silent failure — never show any warning or prompt to customer
            inFlightRef.current = false;
          },
          GEO_OPTIONS
        );
      } catch {
        inFlightRef.current = false;
      }
    };

    const intervalId = setInterval(() => {
      if (stoppedRef.current) {
        clearInterval(intervalId);
        return;
      }
      sendPing();
    }, MONITOR_INTERVAL_MS);

    return () => {
      stoppedRef.current = true;
      clearInterval(intervalId);
    };
  }, [orderId, shouldMonitor]);
};
