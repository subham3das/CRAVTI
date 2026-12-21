export const MIN_ACCEPTABLE_ACCURACY_METERS = 50;
export const MAX_ACCEPTABLE_ACCURACY_METERS = 100;

/**
 * Shared dynamic GPS accuracy threshold formula matching backend utils/geofence.js:
 * clamp(radius, 50, 100).
 */
export const getAcceptableAccuracy = (radius) => {
  const radNum = Number(radius);
  const base = Number.isFinite(radNum) && radNum > 0 ? radNum : MAX_ACCEPTABLE_ACCURACY_METERS;
  return Math.min(
    MAX_ACCEPTABLE_ACCURACY_METERS,
    Math.max(MIN_ACCEPTABLE_ACCURACY_METERS, Math.round(base))
  );
};
