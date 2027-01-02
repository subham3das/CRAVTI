import { useState, useEffect, useCallback, useRef } from 'react';
import { validateGeofenceApi } from '../../../shared/services/orderService';
import {
  MAX_ACCEPTABLE_ACCURACY_METERS,
  getAcceptableAccuracy,
} from '../utils/geofenceAccuracy';
import {
  getCustomerInitCache,
  setCustomerInitCache,
  hasValidGeofenceCache,
} from '../utils/customerInitCache';

const readCachedGeofence = (sessionKey) => {
  if (!sessionKey) return null;
  const entry = getCustomerInitCache(sessionKey);
  return hasValidGeofenceCache(entry) ? entry.geofence : null;
};

const REVALIDATE_INTERVAL_MS = 30 * 1000;
const STABILIZATION_TIMEOUT_MS = 30 * 1000;
const WATCH_RESTART_DELAY_MS = 1500;
const MAX_WATCH_RESTARTS = 2;

const MAX_STORED_READINGS = 5;
const BEST_READINGS_TO_AVERAGE = 3;

const GEO_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 60000,
  maximumAge: 0,
};

const getCacheKey = (restaurantSlug, restaurantId) =>
  `craviti_geofence_${String(restaurantId || restaurantSlug || '').toLowerCase()}`;

const clearLegacyCache = (key) => {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors (e.g. Safari private mode)
  }
};

const isValidReading = (position) => {
  const lat = Number(position?.coords?.latitude);
  const lng = Number(position?.coords?.longitude);
  const acc = Number(position?.coords?.accuracy);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    Number.isFinite(acc) &&
    acc > 0
  );
};

const selectBestReadings = (readings, acceptableAccuracy) =>
  readings
    .filter((r) => r.accuracy <= acceptableAccuracy)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, MAX_STORED_READINGS);

const averageBestReadings = (readings) => {
  const best = readings
    .slice()
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, BEST_READINGS_TO_AVERAGE);

  let latSum = 0;
  let lngSum = 0;
  let accSum = 0;

  for (const r of best) {
    latSum += r.latitude;
    lngSum += r.longitude;
    accSum += r.accuracy;
  }

  return {
    latitude: latSum / best.length,
    longitude: lngSum / best.length,
    accuracy: Math.round(accSum / best.length),
  };
};

/**
 * Customer QR Geofencing hook:
 * - Single watchPosition() instance (enableHighAccuracy: true, timeout: 60000, maximumAge: 0).
 * - Dynamic accuracy threshold shared with backend: clamp(radius, 50, 100).
 * - Keeps up to the best 5 readings with accuracy <= acceptableAccuracy (non-consecutive).
 * - Sorts by accuracy and averages the best 3 readings before validating.
 * - Maximum 30s stabilization window: if no usable readings arrive, shows a retryable
 *   signal screen and NEVER falsely displays "Outside Restaurant".
 * - Continuous 30s revalidation after entering the menu using the same stabilization logic.
 */
export const useCustomerGeofence = ({
  restaurantSlug,
  restaurantId = null,
  enabled = true,
  sessionKey = '',
}) => {
  const initialCachedGeo = readCachedGeofence(sessionKey);

  const [status, setStatus] = useState(initialCachedGeo ? 'allowed' : 'checking'); // 'checking' | 'stabilizing' | 'allowed' | 'outside' | 'not_configured' | 'denied' | 'unavailable' | 'unsupported'
  const [distance, setDistance] = useState(initialCachedGeo?.distance ?? null);
  const [radius, setRadius] = useState(initialCachedGeo?.radius ?? null);
  const [accuracy, setAccuracy] = useState(initialCachedGeo?.accuracy ?? null);
  const [acceptableAccuracy, setAcceptableAccuracy] = useState(
    initialCachedGeo?.acceptableAccuracy ?? MAX_ACCEPTABLE_ACCURACY_METERS
  );
  const [goodReadingsCount, setGoodReadingsCount] = useState(0);
  const [reason, setReason] = useState('');
  const [coords, setCoords] = useState(initialCachedGeo?.coords ?? null);
  const [isPaused, setIsPaused] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [hasEnteredMenu, setHasEnteredMenu] = useState(Boolean(initialCachedGeo));

  const mountedRef = useRef(true);
  const hasEnteredMenuRef = useRef(Boolean(initialCachedGeo));
  const watchIdRef = useRef(null);
  const stabilizationTimerRef = useRef(null);
  const restartTimerRef = useRef(null);
  const watchRestartCountRef = useRef(0);
  const bestReadingsRef = useRef([]);
  const acceptableAccuracyRef = useRef(
    initialCachedGeo?.acceptableAccuracy ?? MAX_ACCEPTABLE_ACCURACY_METERS
  );
  const lastAccuracyRef = useRef(initialCachedGeo?.accuracy ?? null);
  const lastGoodCountRef = useRef(0);
  const validatingRef = useRef(false);
  const runGenerationRef = useRef(0);
  const prevSessionKeyRef = useRef(sessionKey);
  const initializedSessionKeyRef = useRef(initialCachedGeo ? sessionKey : null);

  const cacheKey = getCacheKey(restaurantSlug, restaurantId);

  const updateAccuracyIfChanged = useCallback((roundedAcc) => {
    if (lastAccuracyRef.current !== roundedAcc) {
      lastAccuracyRef.current = roundedAcc;
      setAccuracy(roundedAcc);
    }
  }, []);

  const updateGoodCountIfChanged = useCallback((count) => {
    if (lastGoodCountRef.current !== count) {
      lastGoodCountRef.current = count;
      setGoodReadingsCount(count);
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (stabilizationTimerRef.current !== null) {
      clearTimeout(stabilizationTimerRef.current);
      stabilizationTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
  }, []);

  const stopAll = useCallback(() => {
    clearTimers();
    stopWatch();
  }, [clearTimers, stopWatch]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runGenerationRef.current += 1;
      stopAll();
    };
  }, [stopAll]);

  const validateCoordinates = useCallback(
    async ({ latitude, longitude, avgAccuracy, isBackground, generation }) => {
      if (!mountedRef.current || generation !== runGenerationRef.current) return null;

      const payload = {
        ...(restaurantId ? { restaurantId } : {}),
        ...(restaurantSlug ? { restaurantSlug } : {}),
        latitude,
        longitude,
        accuracy: avgAccuracy,
      };

      const res = await validateGeofenceApi(payload);
      if (!mountedRef.current || generation !== runGenerationRef.current) return null;

      // Sync frontend threshold with the restaurant's exact backend threshold
      const backendRadius = typeof res?.radius === 'number' ? res.radius : null;
      const backendThreshold =
        typeof res?.acceptableAccuracy === 'number'
          ? res.acceptableAccuracy
          : backendRadius !== null
          ? getAcceptableAccuracy(backendRadius)
          : acceptableAccuracyRef.current;

      if (acceptableAccuracyRef.current !== backendThreshold) {
        acceptableAccuracyRef.current = backendThreshold;
        setAcceptableAccuracy(backendThreshold);
        bestReadingsRef.current = selectBestReadings(bestReadingsRef.current, backendThreshold);
      }

      const nextCoords = { latitude, longitude };

      if (res?.allowed === true) {
        const distVal = typeof res.distance === 'number' ? res.distance : null;
        setCoords(nextCoords);
        setDistance(distVal);
        setRadius(backendRadius);
        updateAccuracyIfChanged(avgAccuracy);
        setReason('');
        setStatus('allowed');
        setIsPaused(false);
        setIsRetrying(false);
        hasEnteredMenuRef.current = true;
        setHasEnteredMenu(true);
        if (sessionKey) {
          initializedSessionKeyRef.current = sessionKey;
          setCustomerInitCache(sessionKey, {
            geofence: {
              allowed: true,
              distance: distVal,
              radius: backendRadius,
              accuracy: avgAccuracy,
              acceptableAccuracy: backendThreshold,
              coords: nextCoords,
              validatedAt: Date.now(),
            },
          });
        }
        return { outcome: 'allowed' };
      }

      const backendReason = String(res?.reason || '');
      const isNotConfigured = backendReason.toLowerCase().includes('not configured');
      const isLowAccuracy =
        Boolean(res?.lowAccuracy) || avgAccuracy > backendThreshold;

      // Poor GPS accuracy alone must never label a customer as outside
      if (isLowAccuracy && !isNotConfigured) {
        if (!isBackground) {
          updateAccuracyIfChanged(avgAccuracy);
          updateGoodCountIfChanged(bestReadingsRef.current.length);
        }
        return { outcome: 'low_accuracy' };
      }

      clearLegacyCache(cacheKey);
      if (sessionKey) {
        setCustomerInitCache(sessionKey, { geofence: null });
      }
      setCoords(nextCoords);
      setDistance(typeof res?.distance === 'number' ? res.distance : null);
      setRadius(backendRadius);
      updateAccuracyIfChanged(avgAccuracy);
      setIsRetrying(false);

      if (hasEnteredMenuRef.current && !isNotConfigured) {
        setIsPaused(true);
        setReason(backendReason || 'You are now outside the restaurant.');
      } else {
        setStatus(isNotConfigured ? 'not_configured' : 'outside');
        setReason(backendReason || 'Outside restaurant service area.');
        setIsPaused(false);
      }

      return { outcome: isNotConfigured ? 'not_configured' : 'outside' };
    },
    [cacheKey, restaurantId, restaurantSlug, sessionKey, updateAccuracyIfChanged, updateGoodCountIfChanged]
  );

  const startAcquisition = useCallback(
    ({ isBackground = false, preserveRestartCount = false, preserveReadings = false, deadlineRemainingMs = STABILIZATION_TIMEOUT_MS } = {}) => {
      if (!enabled || (!restaurantSlug && !restaurantId)) return;
      if (isBackground && (watchIdRef.current !== null || validatingRef.current)) return;

      stopWatch();
      clearTimers();

      const generation = preserveRestartCount
        ? runGenerationRef.current
        : (runGenerationRef.current += 1);

      if (!preserveReadings) {
        bestReadingsRef.current = [];
        updateGoodCountIfChanged(0);
      }
      if (!preserveRestartCount) {
        watchRestartCountRef.current = 0;
        validatingRef.current = false;
      }

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        if (!isBackground) {
          clearLegacyCache(cacheKey);
          setStatus('unsupported');
          setReason('Location is not supported on this device.');
          setIsRetrying(false);
        }
        return;
      }

      if (!isBackground && !preserveRestartCount) {
        setStatus('checking');
        setReason('');
        setIsRetrying(true);
      }

      const startedAt = Date.now();
      const timeoutMs = Math.max(1000, deadlineRemainingMs);

      const submitReadings = async (readingsToUse) => {
        if (!mountedRef.current || generation !== runGenerationRef.current) return;
        const averaged = averageBestReadings(readingsToUse);
        validatingRef.current = true;
        stopWatch();
        clearTimers();

        try {
          const result = await validateCoordinates({
            latitude: averaged.latitude,
            longitude: averaged.longitude,
            avgAccuracy: averaged.accuracy,
            isBackground,
            generation,
          });

          if (
            !mountedRef.current ||
            generation !== runGenerationRef.current
          ) {
            return;
          }

          if (result?.outcome === 'low_accuracy' && !isBackground) {
            const elapsed = Date.now() - startedAt;
            const remaining = timeoutMs - elapsed;
            validatingRef.current = false;

            if (remaining <= 1000) {
              setStatus('stabilizing');
              setIsRetrying(false);
              return;
            }

            // Resume watching with the tightened backend threshold and remaining time
            startAcquisition({
              isBackground: false,
              preserveRestartCount: true,
              preserveReadings: true,
              deadlineRemainingMs: remaining,
            });
            return;
          }

          validatingRef.current = false;
        } catch (err) {
          if (!mountedRef.current || generation !== runGenerationRef.current) return;
          validatingRef.current = false;
          if (!isBackground) {
            const msg = err?.response?.data?.reason || err?.response?.data?.message || '';
            setStatus('unavailable');
            setReason(msg || 'Unable to determine your location. Please enable GPS and try again.');
            setIsRetrying(false);
          } else {
            setIsRetrying(false);
          }
        }
      };

      stabilizationTimerRef.current = setTimeout(() => {
        if (!mountedRef.current || generation !== runGenerationRef.current) return;
        if (validatingRef.current) return;

        stopWatch();
        stabilizationTimerRef.current = null;

        if (bestReadingsRef.current.length > 0) {
          submitReadings(bestReadingsRef.current);
          return;
        }

        if (!isBackground) {
          setStatus('stabilizing');
          setIsRetrying(false);
        } else {
          setIsRetrying(false);
        }
      }, timeoutMs);

      const onPosition = (position) => {
        if (!mountedRef.current || generation !== runGenerationRef.current) return;
        if (validatingRef.current) return;
        if (!isValidReading(position)) return;

        const lat = Number(position.coords.latitude);
        const lng = Number(position.coords.longitude);
        const acc = Number(position.coords.accuracy);

        if (!isBackground) {
          updateAccuracyIfChanged(Math.round(acc));
        }

        const threshold = acceptableAccuracyRef.current;
        if (acc > threshold) {
          return;
        }

        const updated = selectBestReadings(
          [...bestReadingsRef.current, { latitude: lat, longitude: lng, accuracy: acc }],
          threshold
        );
        bestReadingsRef.current = updated;

        if (!isBackground) {
          updateGoodCountIfChanged(Math.min(BEST_READINGS_TO_AVERAGE, updated.length));
        }

        if (updated.length >= BEST_READINGS_TO_AVERAGE) {
          submitReadings(updated);
        }
      };

      const onError = (geoErr) => {
        if (!mountedRef.current || generation !== runGenerationRef.current) return;
        if (validatingRef.current) return;

        if (geoErr?.code === 1) {
          stopAll();
          clearLegacyCache(cacheKey);
          if (sessionKey) {
            setCustomerInitCache(sessionKey, { geofence: null });
          }
          setIsRetrying(false);
          if (hasEnteredMenuRef.current) {
            setIsPaused(true);
            setReason('Please allow location access to continue.');
          } else {
            setStatus('denied');
            setReason('Please allow location access to continue.');
          }
          return;
        }

        if (isBackground) {
          stopAll();
          setIsRetrying(false);
          return;
        }

        const elapsed = Date.now() - startedAt;
        const remaining = timeoutMs - elapsed;
        stopWatch();

        if (watchRestartCountRef.current < MAX_WATCH_RESTARTS && remaining > WATCH_RESTART_DELAY_MS + 1000) {
          watchRestartCountRef.current += 1;
          restartTimerRef.current = setTimeout(() => {
            if (!mountedRef.current || generation !== runGenerationRef.current) return;
            startAcquisition({
              isBackground: false,
              preserveRestartCount: true,
              preserveReadings: true,
              deadlineRemainingMs: remaining - WATCH_RESTART_DELAY_MS,
            });
          }, WATCH_RESTART_DELAY_MS);
          return;
        }

        clearTimers();
        if (bestReadingsRef.current.length > 0) {
          submitReadings(bestReadingsRef.current);
          return;
        }
        setStatus('stabilizing');
        setIsRetrying(false);
      };

      try {
        watchIdRef.current = navigator.geolocation.watchPosition(
          onPosition,
          onError,
          GEO_OPTIONS
        );
      } catch {
        clearTimers();
        if (!isBackground) {
          setStatus('unavailable');
          setReason('Unable to determine your location. Please enable GPS and try again.');
          setIsRetrying(false);
        }
      }
    },
    [
      cacheKey,
      clearTimers,
      enabled,
      restaurantId,
      restaurantSlug,
      sessionKey,
      stopAll,
      stopWatch,
      updateAccuracyIfChanged,
      updateGoodCountIfChanged,
      validateCoordinates,
    ]
  );

  // Start stabilization immediately on mount (skip if already validated for this session)
  useEffect(() => {
    if (!enabled) return undefined;

    if (prevSessionKeyRef.current !== sessionKey) {
      prevSessionKeyRef.current = sessionKey;
      stopAll();
      bestReadingsRef.current = [];
      validatingRef.current = false;
      watchRestartCountRef.current = 0;

      const nextCached = readCachedGeofence(sessionKey);
      if (nextCached) {
        initializedSessionKeyRef.current = sessionKey;
        hasEnteredMenuRef.current = true;
        acceptableAccuracyRef.current =
          nextCached.acceptableAccuracy ?? MAX_ACCEPTABLE_ACCURACY_METERS;
        lastAccuracyRef.current = nextCached.accuracy ?? null;
        setCoords(nextCached.coords ?? null);
        setDistance(nextCached.distance ?? null);
        setRadius(nextCached.radius ?? null);
        setAccuracy(nextCached.accuracy ?? null);
        setAcceptableAccuracy(
          nextCached.acceptableAccuracy ?? MAX_ACCEPTABLE_ACCURACY_METERS
        );
        setReason('');
        setIsPaused(false);
        setIsRetrying(false);
        setStatus('allowed');
        setHasEnteredMenu(true);
        return undefined;
      }

      initializedSessionKeyRef.current = null;
      hasEnteredMenuRef.current = false;
      setHasEnteredMenu(false);
      setIsPaused(false);
    } else if (
      sessionKey &&
      initializedSessionKeyRef.current === sessionKey &&
      hasEnteredMenuRef.current
    ) {
      return undefined;
    }

    startAcquisition({ isBackground: false });
    return () => {
      runGenerationRef.current += 1;
      stopAll();
    };
  }, [enabled, sessionKey, startAcquisition, stopAll]);

  // Continuous background revalidation every 30 seconds after entering the menu
  useEffect(() => {
    if (!enabled || !hasEnteredMenu) return undefined;
    const timer = setInterval(() => {
      startAcquisition({ isBackground: true });
    }, REVALIDATE_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      stopAll();
    };
  }, [enabled, hasEnteredMenu, startAcquisition, stopAll]);

  const retry = useCallback(() => {
    stopAll();
    bestReadingsRef.current = [];
    validatingRef.current = false;
    watchRestartCountRef.current = 0;
    updateGoodCountIfChanged(0);

    if (hasEnteredMenuRef.current) {
      setIsRetrying(true);
      startAcquisition({ isBackground: true, preserveRestartCount: false, preserveReadings: false });
      return;
    }

    startAcquisition({ isBackground: false, preserveRestartCount: false, preserveReadings: false });
  }, [startAcquisition, stopAll, updateGoodCountIfChanged]);

  return {
    status,
    distance,
    radius,
    accuracy,
    acceptableAccuracy,
    goodReadingsCount,
    requiredReadings: BEST_READINGS_TO_AVERAGE,
    reason,
    coords,
    isPaused,
    isRetrying,
    hasEnteredMenu,
    retry,
  };
};
