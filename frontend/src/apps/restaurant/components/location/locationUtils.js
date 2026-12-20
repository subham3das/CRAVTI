export const MIN_RADIUS = 30;
export const MAX_RADIUS = 300;
export const DEFAULT_RADIUS = 100;
export const RADIUS_STEP = 5;

export const DEFAULT_CENTER = [22.9734, 78.6569]; // India overview fallback
export const DEFAULT_UNSET_ZOOM = 5;
export const LOCATED_ZOOM = 18;

export const ACCENT_ORANGE = '#16A34A';

// Standard free OpenStreetMap tiles — zero API key, zero payment, zero watermark
export const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

export const isValidLatLng = (lat, lng) =>
  typeof lat === 'number' &&
  typeof lng === 'number' &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  lat >= -90 &&
  lat <= 90 &&
  lng >= -180 &&
  lng <= 180;

export const validateRadius = (raw) => {
  if (raw === '' || raw === null || raw === undefined) {
    return 'Minimum allowed radius is 30 meters.';
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return 'Please enter a valid radius between 30 and 300 meters.';
  }
  if (num < MIN_RADIUS) {
    return 'Minimum allowed radius is 30 meters.';
  }
  if (num > MAX_RADIUS) {
    return 'Maximum allowed radius is 300 meters.';
  }
  return '';
};

export const clampRadius = (raw) => {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_RADIUS;
  return Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, Math.round(num)));
};
