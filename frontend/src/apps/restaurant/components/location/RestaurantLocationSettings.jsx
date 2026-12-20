import { useState, useEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { FiSave, FiCrosshair, FiAlertCircle, FiLoader, FiRadio } from 'react-icons/fi';
import { fetchGeofenceApi, updateGeofenceApi } from '../../services/settingsService';
import { LocationSearchBar } from './LocationSearchBar';
import { LocationMap } from './LocationMap';
import { LocationControls } from './LocationControls';
import { LocationSummaryCard } from './LocationSummaryCard';
import {
  DEFAULT_RADIUS,
  LOCATED_ZOOM,
  isValidLatLng,
  validateRadius,
  clampRadius,
} from './locationUtils';
import './locationMap.css';

/**
 * Modular Restaurant Location & QR Geofencing settings panel.
 * Surrounding UI matches Craviti's dark theme while the map renders crisp,
 * API-key-free light OpenStreetMap tiles.
 * Does NOT implement QR blocking, distance checks, or order validation.
 */
export const RestaurantLocationSettings = ({
  title = 'Restaurant Location',
  subtitle = 'Set your restaurant location to enable QR geofencing. Customers must be inside this area to place QR orders.',
  onLoad = fetchGeofenceApi,
  onSave = updateGeofenceApi,
  initialGeofence = null,
}) => {
  const [enabled, setEnabled] = useState(true);
  const [position, setPosition] = useState(null); // { lat, lng } | null
  const [radius, setRadius] = useState(DEFAULT_RADIUS);
  const [radiusInput, setRadiusInput] = useState(String(DEFAULT_RADIUS));
  const [radiusError, setRadiusError] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [loading, setLoading] = useState(!initialGeofence);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapTarget, setMapTarget] = useState(null);
  const [validationError, setValidationError] = useState('');

  const applyGeofenceData = useCallback((gf) => {
    const nextEnabled = typeof gf?.enabled === 'boolean' ? gf.enabled : true;
    const rawRadius = gf?.radius ?? DEFAULT_RADIUS;
    const nextRadius = clampRadius(rawRadius);
    const hasCoords =
      gf?.latitude !== null &&
      gf?.latitude !== undefined &&
      gf?.longitude !== null &&
      gf?.longitude !== undefined &&
      isValidLatLng(Number(gf.latitude), Number(gf.longitude));

    const nextPos = hasCoords
      ? { lat: Number(Number(gf.latitude).toFixed(6)), lng: Number(Number(gf.longitude).toFixed(6)) }
      : null;

    setEnabled(nextEnabled);
    setRadius(nextRadius);
    setRadiusInput(String(nextRadius));
    setRadiusError('');
    setPosition(nextPos);
    setSavedSnapshot({
      enabled: nextEnabled,
      latitude: nextPos ? nextPos.lat : null,
      longitude: nextPos ? nextPos.lng : null,
      radius: nextRadius,
    });

    if (nextPos) {
      setMapTarget({ lat: nextPos.lat, lng: nextPos.lng, zoom: LOCATED_ZOOM, ts: Date.now() });
    }
    return Boolean(nextPos);
  }, []);

  const detectCurrentLocation = useCallback(({ silentOnFailure = false } = {}) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (!silentOnFailure) {
        toast.error('Unable to detect your location.');
      }
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (geo) => {
        const lat = Number(geo?.coords?.latitude);
        const lng = Number(geo?.coords?.longitude);
        setLocating(false);
        if (!isValidLatLng(lat, lng)) {
          if (!silentOnFailure) {
            toast.error('Unable to detect your location.');
          }
          return;
        }
        const nextPos = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
        setPosition(nextPos);
        setMapTarget({ lat: nextPos.lat, lng: nextPos.lng, zoom: LOCATED_ZOOM, ts: Date.now() });
        setValidationError('');
      },
      (err) => {
        setLocating(false);
        if (silentOnFailure) return;
        if (err?.code === 1) {
          toast.error('Location permission denied. Please enable location access in your browser or search manually.');
        } else {
          toast.error('Unable to detect your location.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }, []);

  // Load saved geofence; if none exists yet, gracefully try browser location (fallback: India zoom 5)
  useEffect(() => {
    if (initialGeofence) {
      const hasSaved = applyGeofenceData(initialGeofence);
      setLoading(false);
      if (!hasSaved) {
        detectCurrentLocation({ silentOnFailure: true });
      }
      return undefined;
    }

    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        const res = await onLoad();
        const gf = res?.geofence || res?.data?.geofence || res?.data || {};
        if (!cancelled) {
          const hasSaved = applyGeofenceData(gf);
          if (!hasSaved) {
            detectCurrentLocation({ silentOnFailure: true });
          }
        }
      } catch {
        if (!cancelled) {
          toast.error('Unable to load saved location.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [applyGeofenceData, detectCurrentLocation, initialGeofence, onLoad]);

  const handleSelectSearchLocation = useCallback((lat, lng) => {
    const nextPos = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    setPosition(nextPos);
    setMapTarget({ lat: nextPos.lat, lng: nextPos.lng, zoom: LOCATED_ZOOM, ts: Date.now() });
    setValidationError('');
  }, []);

  const handlePickLocation = useCallback((lat, lng) => {
    if (!isValidLatLng(lat, lng)) return;
    setPosition({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    setValidationError('');
  }, []);

  const handleToggleEnabled = useCallback(() => {
    setEnabled((prev) => !prev);
  }, []);

  const handleSliderChange = useCallback((val) => {
    const next = clampRadius(val);
    setRadius(next);
    setRadiusInput(String(next));
    setRadiusError('');
    setValidationError('');
  }, []);

  const handleRadiusInputChange = useCallback((raw) => {
    setRadiusInput(raw);
    const err = validateRadius(raw);
    setRadiusError(err);
    if (!err) {
      setRadius(Math.round(Number(raw)));
      setValidationError('');
    }
  }, []);

  const isDirty = useMemo(() => {
    if (!savedSnapshot) return Boolean(position);
    return (
      savedSnapshot.enabled !== enabled ||
      savedSnapshot.radius !== radius ||
      savedSnapshot.latitude !== (position ? position.lat : null) ||
      savedSnapshot.longitude !== (position ? position.lng : null)
    );
  }, [savedSnapshot, enabled, radius, position]);

  const handleSave = async () => {
    if (!position) {
      const msg = 'Please select your restaurant location on the map before saving.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    if (!isValidLatLng(position.lat, position.lng)) {
      const msg = 'Invalid coordinates. Please place the marker at a valid location.';
      setValidationError(msg);
      toast.error(msg);
      return;
    }

    const rErr = validateRadius(radiusInput);
    if (rErr) {
      setRadiusError(rErr);
      setValidationError(rErr);
      toast.error(rErr);
      return;
    }

    setValidationError('');
    setRadiusError('');

    const payload = {
      enabled: Boolean(enabled),
      latitude: Number(position.lat.toFixed(6)),
      longitude: Number(position.lng.toFixed(6)),
      radius: Math.round(Number(radiusInput)),
    };

    try {
      setSaving(true);
      const res = await onSave(payload);
      const saved = res?.geofence || res?.data?.geofence || payload;
      const savedRadius = clampRadius(saved.radius);
      setRadius(savedRadius);
      setRadiusInput(String(savedRadius));
      setSavedSnapshot({
        enabled: Boolean(saved.enabled),
        latitude: Number(saved.latitude),
        longitude: Number(saved.longitude),
        radius: savedRadius,
      });
      toast.success('Restaurant location updated successfully.');
    } catch {
      toast.error('Unable to save restaurant location. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const hasSavedLocation =
    savedSnapshot?.latitude !== null &&
    savedSnapshot?.latitude !== undefined &&
    savedSnapshot?.longitude !== null &&
    savedSnapshot?.longitude !== undefined;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xs"
    >
      <div className="p-5 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#16A34A]">
              <FiRadio className="w-3.5 h-3.5" />
              QR Geofencing Setup
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold font-display tracking-tight text-slate-900">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start">
            {isDirty && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-700">
                <FiAlertCircle className="w-3.5 h-3.5" />
                Unsaved
              </span>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#16A34A] hover:bg-[#15803d] active:scale-[0.98] px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-all disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
            >
              {saving ? <FiLoader className="w-4 h-4 animate-spin" /> : <FiSave className="w-4 h-4" />}
              <span>{saving ? 'Saving...' : 'Save Location'}</span>
            </button>
          </div>
        </div>

        {/* Search Bar + Use Current Location */}
        <div className="flex flex-col md:flex-row gap-3">
          <LocationSearchBar onSelectLocation={handleSelectSearchLocation} />

          <button
            type="button"
            onClick={() => detectCurrentLocation({ silentOnFailure: false })}
            disabled={locating}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-[#16A34A]/50 px-5 py-3 text-xs sm:text-sm font-bold text-slate-700 whitespace-nowrap shadow-2xs transition-all disabled:opacity-60 cursor-pointer"
          >
            {locating ? (
              <FiLoader className="w-4 h-4 text-[#16A34A] animate-spin" />
            ) : (
              <FiCrosshair className="w-4 h-4 text-[#16A34A]" />
            )}
            <span>{locating ? 'Detecting...' : 'Use Current Location'}</span>
          </button>
        </div>

        {/* Free Light OpenStreetMap */}
        <LocationMap
          loading={loading}
          position={position}
          radius={radius}
          enabled={enabled}
          mapTarget={mapTarget}
          onPickLocation={handlePickLocation}
        />

        {/* Validation Error Banner */}
        <AnimatePresence>
          {validationError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700 flex items-center gap-2.5">
                <FiAlertCircle className="w-4 h-4 shrink-0 text-red-500" />
                <span>{validationError}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Information Summary Card Below Map */}
        <LocationSummaryCard
          position={position}
          radius={radius}
          enabled={enabled}
          hasSavedLocation={hasSavedLocation}
        />

        {/* Toggle + Synchronized Radius Controls */}
        <LocationControls
          enabled={enabled}
          onToggleEnabled={handleToggleEnabled}
          radius={radius}
          radiusInput={radiusInput}
          radiusError={radiusError}
          onSliderChange={handleSliderChange}
          onInputChange={handleRadiusInputChange}
        />
      </div>
    </motion.section>
  );
};

export default RestaurantLocationSettings;
