import { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { geocoders } from 'leaflet-control-geocoder';
import toast from 'react-hot-toast';
import { FiSearch, FiMapPin, FiX, FiLoader, FiAlertCircle } from 'react-icons/fi';
import { isValidLatLng } from './locationUtils';

export const LocationSearchBar = memo(({ onSelectLocation }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const containerRef = useRef(null);
  const requestIdRef = useRef(0);

  // OpenStreetMap Nominatim geocoder (free, no API key required)
  const nominatim = useMemo(
    () =>
      geocoders.nominatim({
        geocodingQueryParams: {
          limit: 8,
          addressdetails: 1,
        },
      }),
    []
  );

  useEffect(() => {
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const executeSearch = useCallback(
    (rawQuery, { notifyOnEmpty = false } = {}) => {
      const trimmed = rawQuery.trim();
      if (trimmed.length < 2) {
        setResults([]);
        setMessage('');
        setSearching(false);
        return;
      }

      const requestId = ++requestIdRef.current;
      setSearching(true);
      setMessage('');
      setShowDropdown(true);

      try {
        nominatim.geocode(trimmed, (rawResults) => {
          if (requestId !== requestIdRef.current) return;
          const safeResults = Array.isArray(rawResults) ? rawResults : [];
          setResults(safeResults);
          setSearching(false);
          if (safeResults.length === 0) {
            setMessage('Search returned no results.');
            if (notifyOnEmpty) {
              toast.error('Search returned no results.');
            }
          }
        });
      } catch {
        if (requestId !== requestIdRef.current) return;
        setSearching(false);
        setResults([]);
        setMessage('Search returned no results.');
      }
    },
    [nominatim]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setResults([]);
      setMessage('');
      return undefined;
    }

    const timer = setTimeout(() => {
      executeSearch(trimmed);
    }, 450);

    return () => clearTimeout(timer);
  }, [query, executeSearch]);

  const handleSelect = (item) => {
    const lat = Number(item?.center?.lat ?? item?.properties?.lat);
    const lng = Number(item?.center?.lng ?? item?.properties?.lon);
    if (!isValidLatLng(lat, lng)) {
      toast.error('Search returned no results.');
      return;
    }

    setQuery(item?.name || '');
    setShowDropdown(false);
    setMessage('');
    onSelectLocation(Number(lat.toFixed(6)), Number(lng.toFixed(6)), item?.name || '');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    executeSearch(query, { notifyOnEmpty: true });
  };

  return (
    <div ref={containerRef} className="relative flex-1 z-30">
      <form onSubmit={handleSubmit} className="relative">
        <FiSearch className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowDropdown(true);
          }}
          onFocus={() => {
            if (results.length > 0 || message) setShowDropdown(true);
          }}
          placeholder="Search restaurant, area, road, landmark, city, or PIN code..."
          className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-11 pr-10 text-sm text-slate-900 placeholder-slate-400 shadow-2xs focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 transition-all"
        />
        {searching ? (
          <FiLoader className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#16A34A] animate-spin" />
        ) : (
          query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setMessage('');
                setShowDropdown(false);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Clear search"
            >
              <FiX className="w-3.5 h-3.5" />
            </button>
          )
        )}
      </form>

      <AnimatePresence>
        {showDropdown && (results.length > 0 || message) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="absolute left-0 right-0 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            {results.length > 0 ? (
              <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {results.map((item, idx) => (
                  <li key={`${item.name}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => handleSelect(item)}
                      className="w-full px-4 py-3 text-left flex items-start gap-3 hover:bg-emerald-50/70 transition-colors cursor-pointer"
                    >
                      <FiMapPin className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                      <span className="text-xs sm:text-sm text-slate-700 leading-snug line-clamp-2">
                        {item.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-3.5 text-xs sm:text-sm text-slate-500 flex items-center gap-2">
                <FiAlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{message}</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

LocationSearchBar.displayName = 'LocationSearchBar';
