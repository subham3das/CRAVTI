/**
 * Session-scoped Customer QR Menu initialization cache.
 *
 * Keeps welcome splash state, validated geofence result, loaded menu payload,
 * and minor UI navigation state alive across SPA navigation (Cart, Add More,
 * Back to Menu, Order Tracking, Browser Back) without re-running initialization.
 *
 * Strictly keyed by `${sessionScope}__${sessionId}` so different restaurants,
 * tables, or newly started/rotated customer sessions are always isolated.
 */

const INIT_CACHE_STORAGE_PREFIX = 'craviti_init_cache:';
export const INIT_CACHE_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours (matches guestSession)

// In-memory store preserves full menu payloads without hitting sessionStorage quotas
const memoryCache = new Map();

const normalizeKey = (key = '') => String(key || '').trim();

const getStorageKey = (key) => `${INIT_CACHE_STORAGE_PREFIX}${key}`;

const isExpired = (entry) => {
  if (!entry || typeof entry !== 'object') return true;
  const updatedAt = Number(entry.updatedAt);
  if (!Number.isFinite(updatedAt)) return true;
  return Date.now() - updatedAt > INIT_CACHE_EXPIRY_MS;
};

const readFromSessionStorage = (key) => {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(getStorageKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (isExpired(parsed)) {
      sessionStorage.removeItem(getStorageKey(key));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const writeToSessionStorage = (key, entry) => {
  try {
    if (typeof sessionStorage === 'undefined') return;
    // Persist lightweight flags/results only; keep full menuPayload in memory
    const serializable = {
      welcomeShown: Boolean(entry.welcomeShown),
      geofence: entry.geofence || null,
      dismissActivePrompt: Boolean(entry.dismissActivePrompt),
      updatedAt: entry.updatedAt,
    };
    sessionStorage.setItem(getStorageKey(key), JSON.stringify(serializable));
  } catch {
    /* ignore quota or private-mode storage errors */
  }
};

export const buildInitCacheKey = (sessionScope = '', sessionId = '') => {
  const scope = String(sessionScope || '').trim().toLowerCase();
  const sid = String(sessionId || '').trim();
  if (!scope || !sid) return '';
  return `${scope}__${sid}`;
};

export const getCustomerInitCache = (rawKey) => {
  const key = normalizeKey(rawKey);
  if (!key) return null;

  const memEntry = memoryCache.get(key);
  if (memEntry) {
    if (isExpired(memEntry)) {
      memoryCache.delete(key);
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(getStorageKey(key));
        }
      } catch {
        /* ignore */
      }
      return null;
    }
    return memEntry;
  }

  const stored = readFromSessionStorage(key);
  if (stored) {
    memoryCache.set(key, stored);
    return stored;
  }

  return null;
};

export const setCustomerInitCache = (rawKey, partial = {}) => {
  const key = normalizeKey(rawKey);
  if (!key || !partial || typeof partial !== 'object') return null;

  const existing = getCustomerInitCache(key) || {};
  const next = {
    ...existing,
    ...partial,
    updatedAt: Date.now(),
  };

  memoryCache.set(key, next);
  writeToSessionStorage(key, next);
  return next;
};

export const clearCustomerInitCache = (rawKey) => {
  const key = normalizeKey(rawKey);
  if (!key) return;
  memoryCache.delete(key);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(getStorageKey(key));
    }
  } catch {
    /* ignore */
  }
};

export const clearAllCustomerInitCachesForScope = (sessionScope = '') => {
  const scope = String(sessionScope || '').trim().toLowerCase();
  if (!scope) return;
  const keyPrefix = `${scope}__`;

  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(keyPrefix)) {
      memoryCache.delete(key);
    }
  }

  try {
    if (typeof sessionStorage === 'undefined') return;
    const storagePrefix = `${INIT_CACHE_STORAGE_PREFIX}${keyPrefix}`;
    const keysToRemove = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(storagePrefix)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      sessionStorage.removeItem(k);
    }
  } catch {
    /* ignore */
  }
};

export const hasValidGeofenceCache = (entry) => {
  if (!entry || isExpired(entry)) return false;
  const geo = entry.geofence;
  if (!geo || geo.allowed !== true) return false;
  const validatedAt = Number(geo.validatedAt);
  if (!Number.isFinite(validatedAt)) return false;
  return Date.now() - validatedAt <= INIT_CACHE_EXPIRY_MS;
};
