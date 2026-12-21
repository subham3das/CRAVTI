/**
 * QR Geofencing Utility — Single Source of Truth for distance calculation & validation.
 * Uses the Haversine formula to compute great-circle distance in meters.
 */

const EARTH_RADIUS_METERS = 6371000;
export const GPS_TOLERANCE_METERS = 10;
export const MIN_ACCEPTABLE_ACCURACY_METERS = 50;
export const MAX_ACCEPTABLE_ACCURACY_METERS = 100;

/**
 * Calculates the acceptable GPS accuracy threshold from a restaurant's geofence radius.
 * Always clamped between 50 m and 100 m.
 */
export const getAcceptableAccuracy = (radius) => {
  const radNum = Number(radius);
  const base = Number.isFinite(radNum) && radNum > 0 ? radNum : MAX_ACCEPTABLE_ACCURACY_METERS;
  return Math.min(
    MAX_ACCEPTABLE_ACCURACY_METERS,
    Math.max(MIN_ACCEPTABLE_ACCURACY_METERS, Math.round(base))
  );
};

const toRadians = (degrees) => (degrees * Math.PI) / 180;

export const isValidCoordinate = (lat, lng) => {
  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') {
    return false;
  }
  const latNum = Number(lat);
  const lngNum = Number(lng);
  return (
    Number.isFinite(latNum) &&
    Number.isFinite(lngNum) &&
    latNum >= -90 &&
    latNum <= 90 &&
    lngNum >= -180 &&
    lngNum <= 180
  );
};

/**
 * Calculates the distance in meters between two geographic coordinates using the Haversine formula.
 */
export const calculateDistance = (lat1, lng1, lat2, lng2) => {
  const phi1 = toRadians(Number(lat1));
  const phi2 = toRadians(Number(lat2));
  const deltaPhi = toRadians(Number(lat2) - Number(lat1));
  const deltaLambda = toRadians(Number(lng2) - Number(lng1));

  const sinHalfPhi = Math.sin(deltaPhi / 2);
  const sinHalfLambda = Math.sin(deltaLambda / 2);

  const a =
    sinHalfPhi * sinHalfPhi +
    Math.cos(phi1) * Math.cos(phi2) * sinHalfLambda * sinHalfLambda;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_METERS * c;
};

/**
 * Checks whether a distance (in meters) is within the allowed geofence radius (+ GPS tolerance).
 */
export const isInsideRadius = (distance, radius, tolerance = GPS_TOLERANCE_METERS) => {
  const distNum = Number(distance);
  const radNum = Number(radius);
  const tolNum = Number(tolerance);
  if (!Number.isFinite(distNum) || !Number.isFinite(radNum) || !Number.isFinite(tolNum)) {
    return false;
  }
  return distNum <= radNum + tolNum;
};

/**
 * Evaluates a customer's coordinates against a restaurant's configured geofence.
 * Never trusts client-side validation.
 */
export const validateRestaurantGeofence = (
  restaurant,
  customerLat,
  customerLng
) => {
  const geofence = restaurant?.geofence || {};

  // Explicitly disabled geofencing allows all orders
  if (geofence.enabled === false) {
    return { allowed: true };
  }

  // Enabled (default) but restaurant has not saved coordinates yet
  if (!isValidCoordinate(geofence.latitude, geofence.longitude)) {
    return {
      allowed: false,
      reason: 'Restaurant location not configured.',
      code: 'GEOFENCE_NOT_CONFIGURED',
    };
  }

  // Customer coordinates missing or invalid
  if (!isValidCoordinate(customerLat, customerLng)) {
    return {
      allowed: false,
      reason: 'Location access is required to place QR orders.',
      code: 'LOCATION_REQUIRED',
    };
  }

  const radius =
    typeof geofence.radius === 'number' && Number.isFinite(geofence.radius)
      ? geofence.radius
      : 100;
  const acceptableAccuracy = getAcceptableAccuracy(radius);

  const rawDistance = calculateDistance(
    Number(geofence.latitude),
    Number(geofence.longitude),
    Number(customerLat),
    Number(customerLng)
  );
  const roundedDistance = Math.round(rawDistance);
  const allowed = isInsideRadius(rawDistance, radius, GPS_TOLERANCE_METERS);

  if (allowed) {
    return {
      allowed: true,
      distance: roundedDistance,
      radius,
      acceptableAccuracy,
    };
  }

  return {
    allowed: false,
    distance: roundedDistance,
    radius,
    acceptableAccuracy,
    reason: 'Outside restaurant service area.',
    code: 'OUTSIDE_GEOFENCE',
  };
};
