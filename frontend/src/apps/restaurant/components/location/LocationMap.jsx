import { useEffect, useMemo, useRef, memo } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  Marker,
  Circle,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-control-geocoder/dist/Control.Geocoder.css';
import { FiLoader } from 'react-icons/fi';
import {
  OSM_TILE_URL,
  OSM_TILE_ATTRIBUTION,
  DEFAULT_CENTER,
  DEFAULT_UNSET_ZOOM,
  LOCATED_ZOOM,
  ACCENT_ORANGE,
  isValidLatLng,
} from './locationUtils';

const createRestaurantPinIcon = () =>
  L.divIcon({
    className: 'craviti-geofence-pin-wrapper',
    html: `
      <div class="craviti-geofence-pin" aria-label="Restaurant location marker">
        <span class="craviti-geofence-pin__pulse"></span>
        <span class="craviti-geofence-pin__core">
          <span class="craviti-geofence-pin__dot"></span>
        </span>
      </div>
    `,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });

const MapViewportController = ({ target }) => {
  const map = useMap();

  useEffect(() => {
    if (!target || !isValidLatLng(target.lat, target.lng)) return;
    const zoom = target.zoom ?? LOCATED_ZOOM;
    map.flyTo([target.lat, target.lng], zoom, { duration: 0.7 });
  }, [map, target]);

  // Ensure Leaflet measures container accurately after lazy load / tab switch
  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [map]);

  return null;
};

const MapClickPicker = ({ onPick }) => {
  useMapEvents({
    click(e) {
      if (e?.latlng && isValidLatLng(e.latlng.lat, e.latlng.lng)) {
        onPick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
};

export const LocationMap = memo(({
  loading,
  position,
  radius,
  enabled,
  mapTarget,
  onPickLocation,
}) => {
  const markerRef = useRef(null);
  const pinIcon = useMemo(() => createRestaurantPinIcon(), []);

  const markerEventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (!marker) return;
        const latlng = marker.getLatLng();
        if (latlng && isValidLatLng(latlng.lat, latlng.lng)) {
          onPickLocation(latlng.lat, latlng.lng);
        }
      },
    }),
    [onPickLocation]
  );

  const initialCenter = position ? [position.lat, position.lng] : DEFAULT_CENTER;
  const initialZoom = position ? LOCATED_ZOOM : DEFAULT_UNSET_ZOOM;

  return (
    <div className="craviti-geofence-map relative overflow-hidden rounded-2xl border border-slate-200 shadow-xs">
      {loading ? (
        <div className="h-[360px] sm:h-[440px] lg:h-[480px] flex flex-col items-center justify-center gap-3 bg-slate-50 text-slate-500">
          <FiLoader className="w-6 h-6 text-[#16A34A] animate-spin" />
          <p className="text-xs font-medium text-slate-500">Loading OpenStreetMap...</p>
        </div>
      ) : (
        <div className="h-[360px] sm:h-[440px] lg:h-[480px] w-full relative z-0">
          <MapContainer
            center={initialCenter}
            zoom={initialZoom}
            scrollWheelZoom={true}
            doubleClickZoom={true}
            touchZoom={true}
            dragging={true}
            zoomControl={false}
            className="h-full w-full"
          >
            <TileLayer
              url={OSM_TILE_URL}
              attribution={OSM_TILE_ATTRIBUTION}
              maxZoom={19}
            />
            <ZoomControl position="bottomright" />
            <MapViewportController target={mapTarget} />
            <MapClickPicker onPick={onPickLocation} />

            {position && isValidLatLng(position.lat, position.lng) && (
              <>
                <Circle
                  center={[position.lat, position.lng]}
                  radius={radius}
                  pathOptions={{
                    color: enabled ? ACCENT_ORANGE : '#64748B',
                    weight: enabled ? 2.5 : 2,
                    opacity: enabled ? 0.95 : 0.75,
                    fillColor: enabled ? ACCENT_ORANGE : '#94A3B8',
                    fillOpacity: enabled ? 0.18 : 0.12,
                    dashArray: enabled ? undefined : '6 6',
                  }}
                />
                <Marker
                  ref={markerRef}
                  position={[position.lat, position.lng]}
                  icon={pinIcon}
                  draggable={true}
                  eventHandlers={markerEventHandlers}
                />
              </>
            )}
          </MapContainer>

          <div className="pointer-events-none absolute top-3 left-3 z-[400] flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm">
            <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
            <span>
              {position
                ? 'Drag the marker or click anywhere to fine-tune'
                : 'Search an address, use current location, or click the map'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
});

LocationMap.displayName = 'LocationMap';
