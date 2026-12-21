import { useState, useEffect, useCallback, useRef } from 'react';
import { validateGeofenceApi } from '../../../shared/services/orderService';

const CACHE_TTL_MS = 30 * 1000;
const REVALIDATE_INTERVAL_MS = 30 * 1000;
const GEO_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

// In-memory + sessionStorage cache to avoid unnecessary API calls within 30s
const memoryCache = new Map();

const getCacheKey = (restaurantSlug, restaurantId) =>
  `craviti_geofence_${String(restaurantId || restaurantSlug || '').toLowerCase()}`;

const readValidCache = (key) => {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && mem.allowed && now - mem.timestamp < CACHE_TTL_MS) {
    return mem;
  }
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.allowed && now - parsed.timestamp < CACHE_TTL_MS) {
      memoryCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // Ignore storage errors (e.g. Safari private mode)
  }
  return null;
};

const writeCache = (key, entry) => {
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // Ignore storage errors
  }
};

const clearCache = (key) => {
  memoryCache.delete(key);
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
};

const getCurrentPositionAsync = () =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const err = new Error('GEOLOCATION_UNSUPPORTED');
      err.code = 'UNSUPPORTED';
      reject(err);
      return;
    }
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      console.warn(
        '[Geofence] Insecure context detected (not HTTPS or localhost). Browser geolocation requires a secure context.',
        window.location.origin
      );
    }
    console.log('[Geofence] Requesting geolocation permission');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        console.log('[Geofence] Permission granted', {
          latitude: position?.coords?.latitude,
          longitude: position?.coords?.longitude,
          accuracy: position?.coords?.accuracy,
        });
        resolve(position);
      },
      (error) => {
        if (error?.code === 1) {
          console.warn('[Geofence] Permission denied', error?.message);
        } else {
          console.warn('[Geofence] Geolocation error', {
            code: error?.code,
            message: error?.message,
          });
        }
        reject(error);
      },
      GEO_OPTIONS
    );
  });

/**
 * Customer QR Geofencing hook:
 * 1. Gates initial menu load behind geolocation + backend validation.
 * 2. Caches successful validation for 30s.
 * 3. Continuously revalidates every 30s after menu loads, pausing ordering (without clearing cart)
 *    if the customer leaves the geofence and auto-resuming when they return.
 */
export const useCustomerGeofence = ({ restaurantSlug, restaurantId = null, enabled = true }) => {
  const [status, setStatus] = useState('checking'); // 'checking' | 'allowed' | 'outside' | 'not_configured' | 'denied' | 'unavailable' | 'unsupported'
  const [distance, setDistance] = useState(null);
  const [radius, setRadius] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [reason, setReason] = useState('');
  const [coords, setCoords] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [hasEnteredMenu, setHasEnteredMenu] = useState(false);

  const hasEnteredMenuRef = useRef(false);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const cacheKey = getCacheKey(restaurantSlug, restaurantId);

  const runValidation = useCallback(
    async ({ bypassCache = false, isBackground = false } = {}) => {
      if (!enabled || (!restaurantSlug && !restaurantId)) return;
      if (inFlightRef.current) return;

      console.log('[Geofence] useCustomerGeofence started', {
        restaurantSlug,
        restaurantId,
        isSecureContext: typeof window !== 'undefined' ? window.isSecureContext : null,
        origin: typeof window !== 'undefined' ? window.location.origin : '',
        bypassCache,
        isBackground,
      });

      // Reuse cached successful validation within 30 seconds only when explicitly not retrying
      if (!bypassCache && !isBackground) {
        const cached = readValidCache(cacheKey);
        if (cached) {
          console.log('[Geofence] Reusing cached validation result (within 30s)', cached);
          if (!mountedRef.current) return;
          setStatus('allowed');
          setCoords(cached.coords || null);
          setDistance(typeof cached.distance === 'number' ? cached.distance : null);
          setRadius(typeof cached.radius === 'number' ? cached.radius : null);
          setReason('');
          setIsPaused(false);
          hasEnteredMenuRef.current = true;
          setHasEnteredMenu(true);
          return;
        }
      }

      inFlightRef.current = true;
      if (!isBackground && !hasEnteredMenuRef.current) {
        setStatus('checking');
      }
      if (!isBackground) {
        setIsRetrying(true);
      }

      try {
        let position;
        try {
          position = await getCurrentPositionAsync();
        } catch (geoErr) {
          if (!mountedRef.current) return;

          if (geoErr?.code === 'UNSUPPORTED') {
            clearCache(cacheKey);
            if (hasEnteredMenuRef.current) {
              setIsPaused(true);
              setReason('Location is not supported on this device.');
            } else {
              setStatus('unsupported');
              setReason('Location is not supported on this device.');
            }
            return;
          }

          if (geoErr?.code === 1) {
            clearCache(cacheKey);
            if (hasEnteredMenuRef.current) {
              setIsPaused(true);
              setReason('Please allow location access to continue.');
            } else {
              setStatus('denied');
              setReason('Please allow location access to continue.');
            }
            return;
          }

          // Timeout (3) or position unavailable (2)
          clearCache(cacheKey);
          if (hasEnteredMenuRef.current) {
            setIsPaused(true);
            setReason('Unable to determine your location. Please enable GPS and try again.');
          } else {
            setStatus('unavailable');
            setReason('Unable to determine your location. Please enable GPS and try again.');
          }
          return;
        }

        const lat = Number(position?.coords?.latitude);
        const lng = Number(position?.coords?.longitude);
        const gpsAccuracy =
          typeof position?.coords?.accuracy === 'number' &&
          Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null;
        const nextCoords = { latitude: lat, longitude: lng };
        setAccuracy(gpsAccuracy);

        const payload = {
          ...(restaurantId ? { restaurantId } : {}),
          ...(restaurantSlug ? { restaurantSlug } : {}),
          latitude: lat,
          longitude: lng,
          ...(gpsAccuracy !== null ? { accuracy: gpsAccuracy } : {}),
        };

        console.log('[Geofence] Geofence validation started', payload);
        const res = await validateGeofenceApi(payload);
        console.log('[Geofence] Geofence validation result', {
          customerLatitude: lat,
          customerLongitude: lng,
          gpsAccuracy,
          calculatedHaversineDistance: res?.distance ?? null,
          configuredRadius: res?.radius ?? null,
          gpsTolerance: 10,
          decision: res?.allowed === true ? 'ALLOWED' : 'REJECTED',
          reason: res?.reason || null,
        });
        if (!mountedRef.current) return;

        if (res?.allowed === true) {
          const distVal = typeof res.distance === 'number' ? res.distance : null;
          const radVal = typeof res.radius === 'number' ? res.radius : null;

          writeCache(cacheKey, {
            allowed: true,
            coords: nextCoords,
            distance: distVal,
            radius: radVal,
            timestamp: Date.now(),
          });

          setCoords(nextCoords);
          setDistance(distVal);
          setRadius(radVal);
          setReason('');
          setStatus('allowed');
          setIsPaused(false);
          hasEnteredMenuRef.current = true;
          setHasEnteredMenu(true);
          return;
        }

        // Denied by backend
        clearCache(cacheKey);
        setCoords(nextCoords);
        setDistance(typeof res?.distance === 'number' ? res.distance : null);
        setRadius(typeof res?.radius === 'number' ? res.radius : null);

        const backendReason = String(res?.reason || '');
        const isNotConfigured = backendReason.toLowerCase().includes('not configured');
        const isLowAccuracy = Boolean(res?.lowAccuracy);

        if (hasEnteredMenuRef.current && !isNotConfigured) {
          setIsPaused(true);
          setReason(backendReason || 'You are now outside the restaurant.');
        } else {
          setStatus(
            isNotConfigured
              ? 'not_configured'
              : isLowAccuracy
              ? 'low_accuracy'
              : 'outside'
          );
          setReason(backendReason || 'Outside restaurant service area.');
          setIsPaused(false);
        }
      } catch (err) {
        if (!mountedRef.current) return;
        const msg = err?.response?.data?.reason || err?.response?.data?.message || '';
        if (!hasEnteredMenuRef.current) {
          setStatus('unavailable');
          setReason(msg || 'Unable to determine your location. Please enable GPS and try again.');
        } else {
          setIsPaused(true);
          setReason(msg || 'Unable to verify your location.');
        }
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setIsRetrying(false);
        }
      }
    },
    [cacheKey, enabled, restaurantId, restaurantSlug]
  );

  // Initial validation on mount / slug change — always requests geolocation immediately on page open
  useEffect(() => {
    if (!enabled) return;
    runValidation({ bypassCache: true, isBackground: false });
  }, [enabled, runValidation]);

  // Continuous background revalidation every 30 seconds AFTER menu has loaded
  useEffect(() => {
    if (!enabled || !hasEnteredMenu) return undefined;
    const timer = setInterval(() => {
      runValidation({ bypassCache: true, isBackground: true });
    }, REVALIDATE_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [enabled, hasEnteredMenu, runValidation]);

  const retry = useCallback(() => {
    runValidation({ bypassCache: true, isBackground: false });
  }, [runValidation]);

  return {
    status,
    distance,
    radius,
    accuracy,
    reason,
    coords,
    isPaused,
    isRetrying,
    hasEnteredMenu,
    retry,
  };
};
