import { clearAllCustomerInitCachesForScope } from './customerInitCache';

const SESSION_KEY_PREFIX = 'craviti_session_id';
const ACTIVE_ORDER_KEY_PREFIX = 'craviti_active_order';
const LEGACY_ACTIVE_ORDER_KEYS = [
  'craviti_active_order_id',
  'craviti_last_active_order',
  'craviti_active_order_obj',
  'craviti_last_active_order_obj',
];
const TERMINAL_ORDER_STATUSES = ['completed', 'cancelled', 'rejected'];
const PAID_PAYMENT_STATUSES = ['paid', 'paid_online', 'paid_cash'];
const SESSION_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

const generateUniqueSessionId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ses_${crypto.randomUUID()}`;
  }
  return `ses_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 12)}_${Math.random().toString(36).substring(2, 8)}`;
};

export const buildSessionScope = (restaurantSlug = '', tableIdentifier = '') => {
  const slug = String(restaurantSlug || '').trim().toLowerCase();
  const table = String(tableIdentifier || '').trim().toLowerCase();
  if (!slug && !table) return '';
  return `${slug}__${table}`;
};

const getSessionStorageKey = (scopeKey = '') =>
  scopeKey ? `${SESSION_KEY_PREFIX}:${scopeKey}` : SESSION_KEY_PREFIX;

const getActiveOrderStorageKey = (scopeKey = '') =>
  scopeKey ? `${ACTIVE_ORDER_KEY_PREFIX}:${scopeKey}` : ACTIVE_ORDER_KEY_PREFIX;

const clearLegacyActiveOrderKeys = () => {
  try {
    for (const key of LEGACY_ACTIVE_ORDER_KEYS) {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {
    /* ignore storage errors */
  }
};

export const isOrderTerminalOrExpired = (order) => {
  if (!order || typeof order !== 'object') return false;
  if (order.status && TERMINAL_ORDER_STATUSES.includes(String(order.status).toLowerCase())) {
    return true;
  }
  if (order.paymentStatus && PAID_PAYMENT_STATUSES.includes(String(order.paymentStatus).toLowerCase())) {
    return true;
  }
  const timestamp = order.createdAt || order.savedAt;
  if (timestamp) {
    const ms = new Date(timestamp).getTime();
    if (Number.isFinite(ms) && Date.now() - ms > SESSION_EXPIRY_MS) {
      return true;
    }
  }
  return false;
};

export const getOrCreateDeviceId = () => {
  const KEY = 'craviti_device_id';
  let deviceId = localStorage.getItem(KEY);
  if (!deviceId) {
    deviceId = 'dev_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
    localStorage.setItem(KEY, deviceId);
  }
  return deviceId;
};

/**
 * Unique customer QR session ID stored in localStorage so refreshing the page
 * continues ONLY this customer's order and different phones never share orders.
 */
export const getOrCreateSessionId = (scopeKey = '') => {
  const key = getSessionStorageKey(scopeKey);
  try {
    let sessionId = localStorage.getItem(key);
    if (!sessionId || !String(sessionId).trim()) {
      sessionId = generateUniqueSessionId();
      localStorage.setItem(key, sessionId);
    }
    return sessionId;
  } catch {
    return generateUniqueSessionId();
  }
};

export const setSessionId = (sessionId, scopeKey = '') => {
  if (!sessionId || !String(sessionId).trim()) return;
  try {
    localStorage.setItem(getSessionStorageKey(scopeKey), String(sessionId).trim());
  } catch {
    /* ignore storage errors */
  }
};

export const regenerateSessionId = (scopeKey = '') => {
  const key = getSessionStorageKey(scopeKey);
  const sessionId = generateUniqueSessionId();
  clearAllCustomerInitCachesForScope(scopeKey);
  try {
    localStorage.setItem(key, sessionId);
  } catch {
    /* ignore storage errors */
  }
  return sessionId;
};

export const clearCustomerSession = (scopeKey = '') => {
  clearAllCustomerInitCachesForScope(scopeKey);
  try {
    localStorage.removeItem(getActiveOrderStorageKey(scopeKey));
    sessionStorage.removeItem(getActiveOrderStorageKey(scopeKey));
    localStorage.removeItem(getSessionStorageKey(scopeKey));
    sessionStorage.removeItem('craviti_session_id');
    clearLegacyActiveOrderKeys();
  } catch {
    /* ignore storage errors */
  }
};

export const getOrCreateGuestId = () => {
  const KEY = 'craviti_guest_id';
  let guestId = localStorage.getItem(KEY);
  if (!guestId) {
    guestId = 'gst_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 7);
    localStorage.setItem(KEY, guestId);
  }
  return guestId;
};

export const setGuestId = (guestId) => {
  if (guestId) {
    localStorage.setItem('craviti_guest_id', guestId);
  }
};

/**
 * Table Session Persistence across navigation, refreshes, and checkout
 */
export const saveTableSession = ({ restaurantId, restaurantSlug, tableId, tableNumber, tableName } = {}) => {
  try {
    const session = {
      restaurantId: restaurantId ? String(restaurantId) : '',
      restaurantSlug: restaurantSlug ? String(restaurantSlug) : '',
      tableId: tableId ? String(tableId) : '',
      tableNumber: tableNumber != null ? String(tableNumber) : '',
      tableName: tableName ? String(tableName) : '',
      savedAt: Date.now(),
    };
    sessionStorage.setItem('craviti_table_session', JSON.stringify(session));
    localStorage.setItem('craviti_last_table', JSON.stringify(session));
  } catch {
    /* ignore storage errors */
  }
};

export const getTableSession = () => {
  try {
    const raw = sessionStorage.getItem('craviti_table_session') || localStorage.getItem('craviti_last_table');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const saveActiveOrderSession = (orderOrId, scopeKey = '', sessionId = '') => {
  try {
    clearLegacyActiveOrderKeys();
    const key = getActiveOrderStorageKey(scopeKey);

    if (!orderOrId) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
      return;
    }

    if (typeof orderOrId === 'object') {
      if (isOrderTerminalOrExpired(orderOrId)) {
        localStorage.removeItem(key);
        sessionStorage.removeItem(key);
        return;
      }

      const id = orderOrId._id || orderOrId.id;
      if (!id || id === '[object Object]') return;

      const resolvedSessionId = orderOrId.sessionId || sessionId || '';
      const payload = {
        ...orderOrId,
        _id: String(id),
        sessionId: resolvedSessionId,
        savedAt: Date.now(),
      };
      localStorage.setItem(key, JSON.stringify(payload));
      return;
    }

    const id = String(orderOrId);
    if (id && id !== '[object Object]') {
      localStorage.setItem(
        key,
        JSON.stringify({ _id: id, sessionId: sessionId || '', savedAt: Date.now() })
      );
    }
  } catch {
    /* ignore storage errors */
  }
};

export const getActiveOrderSession = (scopeKey = '', expectedSessionId = '') => {
  try {
    const key = getActiveOrderStorageKey(scopeKey);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || !parsed._id || parsed._id === '[object Object]') {
      localStorage.removeItem(key);
      return null;
    }

    if (isOrderTerminalOrExpired(parsed)) {
      localStorage.removeItem(key);
      return null;
    }

    if (expectedSessionId && parsed.sessionId && parsed.sessionId !== expectedSessionId) {
      localStorage.removeItem(key);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
};

export const clearTableSession = () => {
  try {
    sessionStorage.removeItem('craviti_table_session');
    localStorage.removeItem('craviti_last_table');
  } catch {
    /* ignore */
  }
};
