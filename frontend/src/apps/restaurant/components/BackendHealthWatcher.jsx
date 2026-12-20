import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { FiCloudOff, FiRefreshCw } from 'react-icons/fi';
import { isRestaurantPath } from '../../../shared/utils/appPaths';
import { isDesktopApp, networkMonitor } from '../../../offline';
import env from '../../../config/env.js';

export const BackendHealthWatcher = () => {
  const { pathname } = useLocation();
  const desktop = isDesktopApp();
  const enabled = isRestaurantPath(pathname);
  const [isOffline, setIsOffline] = useState(() =>
    desktop ? networkMonitor.isOffline() : false
  );
  const [retrying, setRetrying] = useState(false);

  // Keep Desktop offline state synchronized with networkMonitor (single source of truth)
  useEffect(() => {
    if (!desktop) return undefined;
    setIsOffline(networkMonitor.isOffline());
    return networkMonitor.subscribe((state) => {
      setIsOffline(!state?.online);
    });
  }, [desktop]);

  const checkHealth = useCallback(async () => {
    if (!enabled) {
      setIsOffline(false);
      return;
    }
    try {
      if (desktop) {
        const ok = await networkMonitor.verifyConnectivity({ timeoutMs: 4000, force: true });
        setIsOffline(!ok);
        return;
      }

      const apiUrl = env.API_BASE_URL;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(`${apiUrl}/health`, {
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      setIsOffline(!res.ok);
    } catch {
      setIsOffline(true);
      if (desktop) networkMonitor.setOnline(false);
    } finally {
      setRetrying(false);
    }
  }, [desktop, enabled]);

  useEffect(() => {
    if (!enabled) {
      setIsOffline(false);
      return;
    }
    checkHealth();
    // Fast reconnect probe while offline on Desktop so Online + Sync resume automatically
    const intervalMs = desktop && isOffline ? 4000 : 60000;
    const interval = setInterval(checkHealth, intervalMs);
    return () => clearInterval(interval);
  }, [checkHealth, enabled, desktop, isOffline]);

  const handleManualRetry = () => {
    setRetrying(true);
    checkHealth();
  };

  // Desktop App shows unified non-blocking Online/Syncing/Offline indicator in Navbar
  if (desktop || !enabled || !isOffline) return null;

  const apiHost = (() => {
    try {
      return new URL(env.API_BASE_URL).host;
    } catch {
      return env.API_BASE_URL;
    }
  })();

  return (
    <div className="bg-slate-900 text-white px-4 py-2.5 text-xs font-medium flex items-center justify-between shadow-lg sticky top-0 z-50 border-b border-slate-800">
      <div className="flex items-center gap-2.5 max-w-5xl mx-auto flex-1">
        <div className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
        <FiCloudOff className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          Connecting to Craviti API (<code className="text-amber-300 font-mono">{apiHost}</code>). Services may be warming up.
        </span>
      </div>
      <button
        type="button"
        onClick={handleManualRetry}
        disabled={retrying}
        className="flex items-center gap-1.5 px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors shrink-0 disabled:opacity-50"
      >
        <FiRefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
        <span>{retrying ? 'Connecting...' : 'Retry'}</span>
      </button>
    </div>
  );
};

export default BackendHealthWatcher;

