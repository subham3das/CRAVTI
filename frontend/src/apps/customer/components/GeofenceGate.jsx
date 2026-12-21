import { motion, AnimatePresence } from 'framer-motion';
import { FiMapPin, FiRefreshCw, FiArrowLeft, FiAlertTriangle } from 'react-icons/fi';

const ACCENT_BG = 'bg-[#FF6A00] hover:bg-[#e85f00]';

export const GeofenceGate = ({
  status,
  distance,
  radius,
  accuracy = null,
  acceptableAccuracy = 100,
  goodReadingsCount = 0,
  requiredReadings = 3,
  isRetrying,
  onRetry,
  onGoBack,
}) => {
  if (status === 'checking') {
    return (
      <div className="min-h-screen w-full bg-[#09090B] text-[#FFFFFF] flex flex-col items-center justify-center p-6 text-center">
        <motion.div
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ repeat: Infinity, duration: 1.5 }}
          className="w-20 h-20 rounded-2xl bg-[#FF6A00]/15 border border-[#FF6A00]/40 text-[#FF6A00] flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(255,106,0,0.2)]"
        >
          <FiMapPin className="w-9 h-9" />
        </motion.div>
        <h2 className="text-xl font-extrabold tracking-tight text-white">
          Verifying Location...
        </h2>
        <p className="text-xs sm:text-sm text-zinc-400 mt-2 max-w-xs leading-relaxed">
          Waiting for a stable, accurate GPS signal before loading the menu.
        </p>

        <div className="mt-5 w-full max-w-xs rounded-2xl border border-white/10 bg-zinc-900/80 p-3.5 text-xs space-y-2">
          {typeof accuracy === 'number' && (
            <div className="flex items-center justify-between">
              <span className="text-zinc-400">Current GPS Accuracy</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  accuracy <= acceptableAccuracy ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                ±{accuracy} m
              </span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Signal Stability</span>
            <span className="font-mono font-semibold text-zinc-200 tabular-nums">
              {goodReadingsCount}/{requiredReadings} readings
            </span>
          </div>
          <div className="flex gap-1.5 pt-0.5">
            {Array.from({ length: requiredReadings }).map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                  idx < goodReadingsCount ? 'bg-[#FF6A00]' : 'bg-white/10'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (status === 'stabilizing') {
    return (
      <div className="min-h-screen w-full bg-[#09090B] text-[#FFFFFF] flex flex-col items-center justify-center p-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="w-full max-w-sm rounded-3xl border border-white/10 bg-zinc-900/90 p-7 shadow-2xl space-y-5"
        >
          <div className="w-16 h-16 rounded-2xl bg-[#FF6A00]/15 border border-[#FF6A00]/40 text-[#FF6A00] flex items-center justify-center mx-auto">
            <FiMapPin className="w-8 h-8" />
          </div>

          <div className="space-y-2.5">
            <h2 className="text-xl font-extrabold tracking-tight text-white">
              Unable to obtain an accurate GPS signal.
            </h2>
            <p className="text-sm text-zinc-200 leading-relaxed">
              Please move near a window or open area.
            </p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              You can retry location.
            </p>
            {typeof accuracy === 'number' && (
              <div className="rounded-2xl border border-white/10 bg-[#09090B]/70 px-4 py-3 mt-3">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Current GPS Accuracy
                </span>
                <span className="mt-1 block text-xl font-extrabold font-mono text-amber-400 tabular-nums">
                  ±{accuracy} m
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className={`w-full py-3 px-4 rounded-xl ${ACCENT_BG} text-white font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer`}
          >
            <FiRefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>{isRetrying ? 'Checking Location...' : 'Retry Location'}</span>
          </button>
        </motion.div>
      </div>
    );
  }

  let title = '';
  let subtitle = '';
  let helper = '';
  let showStats = false;
  let showGoBack = false;
  let retryLabel = 'Retry';

  switch (status) {
    case 'denied':
      title = '📍 Location Required';
      subtitle = 'Please allow location access to continue.';
      helper = 'Craviti verifies that customers are inside the restaurant before allowing orders.';
      break;
    case 'unsupported':
      title = 'Location Not Supported';
      subtitle = 'Location is not supported on this device.';
      helper = 'Please open this QR menu in Chrome, Edge, or Safari on a device with GPS.';
      break;
    case 'not_configured':
      title = 'Restaurant Location Not Configured';
      subtitle = 'Restaurant location has not been configured.';
      helper = 'Please contact the restaurant.';
      break;
    case 'outside':
      title = 'Outside Restaurant Area';
      subtitle = 'Ordering is available only when you are inside the restaurant.';
      showStats = true;
      showGoBack = true;
      retryLabel = 'Retry Location';
      break;
    case 'unavailable':
    default:
      title = 'Location Unavailable';
      subtitle = 'Unable to determine your location.';
      helper = 'Please enable GPS and try again.';
      break;
  }

  return (
    <div className="min-h-screen w-full bg-[#09090B] text-[#FFFFFF] flex flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-sm rounded-3xl border border-white/10 bg-zinc-900/90 p-7 shadow-2xl space-y-5"
      >
        <div className="w-16 h-16 rounded-2xl bg-[#FF6A00]/15 border border-[#FF6A00]/40 text-[#FF6A00] flex items-center justify-center mx-auto">
          {status === 'outside' ? (
            <FiAlertTriangle className="w-8 h-8" />
          ) : (
            <FiMapPin className="w-8 h-8" />
          )}
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-extrabold tracking-tight text-white">{title}</h2>
          <p className="text-sm text-zinc-200 leading-relaxed">{subtitle}</p>
          {helper && <p className="text-xs text-zinc-400 leading-relaxed">{helper}</p>}
        </div>

        {showStats && (
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-2xl border border-white/10 bg-[#09090B]/70 p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Distance from Restaurant
              </span>
              <span className="mt-1 block text-lg font-extrabold text-[#FF6A00] tabular-nums">
                {typeof distance === 'number' ? `${distance} m` : '--'}
              </span>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#09090B]/70 p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Allowed Radius
              </span>
              <span className="mt-1 block text-lg font-extrabold text-white tabular-nums">
                {typeof radius === 'number' ? `${radius} m` : '--'}
              </span>
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className={`w-full py-3 px-4 rounded-xl ${ACCENT_BG} text-white font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer`}
          >
            <FiRefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>{isRetrying ? 'Checking Location...' : retryLabel}</span>
          </button>

          {showGoBack && (
            <button
              type="button"
              onClick={onGoBack}
              className="w-full py-2.5 px-4 rounded-xl border border-white/15 bg-transparent hover:bg-white/5 text-zinc-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FiArrowLeft className="w-4 h-4" />
              <span>Go Back</span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export const LocationPausedOverlay = ({
  isVisible,
  distance,
  radius,
  isRetrying,
  onRetry,
}) => (
  <AnimatePresence>
    {isVisible && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[70] bg-[#09090B]/85 backdrop-blur-sm flex items-center justify-center p-5"
      >
        <motion.div
          initial={{ scale: 0.94, opacity: 0, y: 12 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.94, opacity: 0, y: 12 }}
          className="w-full max-w-sm rounded-3xl border border-[#FF6A00]/40 bg-[#09090B] text-[#FFFFFF] p-7 text-center shadow-2xl space-y-5"
        >
          <div className="w-16 h-16 rounded-2xl bg-[#FF6A00]/15 border border-[#FF6A00]/40 text-[#FF6A00] flex items-center justify-center mx-auto">
            <FiAlertTriangle className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xl font-extrabold text-white">Location Changed</h3>
            <p className="text-sm text-zinc-200">
              You are now outside the restaurant.
            </p>
            <p className="text-xs text-zinc-400">
              Ordering has been paused. Your existing cart is saved and will resume automatically when you return inside.
            </p>
          </div>

          {typeof distance === 'number' && typeof radius === 'number' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-zinc-900/90 p-3">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Distance
                </span>
                <span className="mt-1 block text-base font-extrabold text-[#FF6A00] tabular-nums">
                  {distance} m
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-zinc-900/90 p-3">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Allowed Radius
                </span>
                <span className="mt-1 block text-base font-extrabold text-white tabular-nums">
                  {radius} m
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className={`w-full py-3 px-4 rounded-xl ${ACCENT_BG} text-white font-bold text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer`}
          >
            <FiRefreshCw className={`w-4 h-4 ${isRetrying ? 'animate-spin' : ''}`} />
            <span>{isRetrying ? 'Checking Location...' : 'Retry Location'}</span>
          </button>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);
