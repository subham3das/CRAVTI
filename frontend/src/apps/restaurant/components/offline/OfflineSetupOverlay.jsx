import { useState, useEffect, useCallback, useRef } from 'react';
import { FiCheckCircle, FiLoader, FiAlertCircle, FiRefreshCw, FiWifiOff } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import {
  isDesktopApp,
  networkMonitor,
  getOfflineBootstrapState,
  saveDesktopAuthSession,
  runOfflineBootstrap,
  runBackgroundDeltaRefresh,
} from '../../../../offline';
import toast from '../../utils/toast';

const SETUP_STEPS = [
  { key: 'restaurant', label: 'Restaurant data' },
  { key: 'menu', label: 'Menu downloaded' },
  { key: 'images', label: 'Images downloaded' },
  { key: 'tables', label: 'Tables synced' },
  { key: 'settings', label: 'Settings saved' },
];

const INITIAL_STEP_STATUS = {
  restaurant: 'pending',
  menu: 'pending',
  images: 'pending',
  tables: 'pending',
  settings: 'pending',
};

export const OfflineSetupOverlay = () => {
  const { user, restaurant, isAuthenticated, hasRestaurant, loading: authLoading } = useAuth();
  const [visible, setVisible] = useState(false);
  const [running, setRunning] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [stepStates, setStepStates] = useState(INITIAL_STEP_STATUS);
  const checkedSessionRef = useRef(false);
  const runningRef = useRef(false);
  const closeTimerRef = useRef(null);

  const executeSetup = useCallback(
    async ({ force = true } = {}) => {
      if (!isDesktopApp()) return;
      if (runningRef.current) return;

      if (networkMonitor.isOffline()) {
        setErrorMessage('Offline setup failed. Please retry when internet is available.');
        setVisible(true);
        return;
      }

      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }

      runningRef.current = true;
      console.info('[OfflineBootstrap] START');
      setVisible(true);
      setRunning(true);
      setErrorMessage('');
      setStepStates(INITIAL_STEP_STATUS);

      try {
        await runOfflineBootstrap({
          user,
          restaurant,
          force,
          onStep: (stepKey, status) => {
            setStepStates((prev) => ({ ...prev, [stepKey]: status }));
          },
        });

        console.info('[OfflineBootstrap] REFRESH_STATE');
        const refreshed = await getOfflineBootstrapState();
        if (!refreshed?.setupState?.completed) {
          throw new Error('Offline setup state failed to persist completed=true');
        }
        const activeToken =
          localStorage.getItem('restaurantAccessToken') ||
          localStorage.getItem('craviti_token') ||
          '';
        if (activeToken && user) {
          await saveDesktopAuthSession({
            user,
            restaurant: refreshed.restaurantProfile || restaurant || null,
            token: activeToken,
            refreshToken: localStorage.getItem('restaurantRefreshToken') || '',
          });
        }
        setErrorMessage('');
        window.dispatchEvent(new CustomEvent('craviti:offline-setup-updated'));

        console.info('[OfflineBootstrap] SHOW_SUCCESS');
        toast.success(
          'Offline Mode Setup Completed. You can now continue using Craviti POS without internet.'
        );

        closeTimerRef.current = setTimeout(() => {
          console.info('[OfflineBootstrap] CLOSE_OVERLAY');
          setVisible(false);
          closeTimerRef.current = null;
        }, 700);
      } catch (err) {
        console.error('[OfflineBootstrap] OVERLAY_EXCEPTION:', err?.message, err?.stack);
        setErrorMessage(
          err?.message || 'Offline setup failed. Please retry when internet is available.'
        );
      } finally {
        runningRef.current = false;
        setRunning(false);
      }
    },
    [user, restaurant]
  );

  // Automatic check after Desktop login
  useEffect(() => {
    if (!isDesktopApp()) return;
    if (authLoading || !isAuthenticated || !hasRestaurant) {
      checkedSessionRef.current = false;
      return;
    }
    if (checkedSessionRef.current) return;
    checkedSessionRef.current = true;

    const checkAndBootstrap = async () => {
      try {
        const state = await getOfflineBootstrapState();
        if (!state?.setupState?.completed) {
          if (networkMonitor.isOnline()) {
            await executeSetup({ force: true });
          }
        } else if (networkMonitor.isOnline()) {
          // Silent background delta check (updates SQLite only if data checksum changed)
          runBackgroundDeltaRefresh({ user, restaurant }).then((res) => {
            if (res && !res.unchanged) {
              window.dispatchEvent(new CustomEvent('craviti:offline-setup-updated'));
            }
          });
        }
      } catch {
        // never block login if SQLite check warns
      }
    };

    checkAndBootstrap();
  }, [authLoading, isAuthenticated, hasRestaurant, user, restaurant, executeSetup]);

  // Allow triggering manually from Desktop Settings ("Setup Offline Mode" / "Refresh Offline Data")
  useEffect(() => {
    if (!isDesktopApp()) return undefined;
    const handleOpen = (e) => {
      executeSetup({ force: e?.detail?.force !== false });
    };
    window.addEventListener('craviti:open-offline-setup', handleOpen);
    return () => window.removeEventListener('craviti:open-offline-setup', handleOpen);
  }, [executeSetup]);

  if (!isDesktopApp() || !visible) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              errorMessage
                ? 'bg-rose-50 text-rose-600'
                : 'bg-emerald-50 text-[#16A34A]'
            }`}
          >
            {errorMessage ? (
              <FiAlertCircle className="w-5 h-5" />
            ) : running ? (
              <FiLoader className="w-5 h-5 animate-spin" />
            ) : (
              <FiCheckCircle className="w-5 h-5" />
            )}
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {errorMessage ? 'Offline Setup Interrupted' : 'Setting up Offline Mode...'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Preparing Craviti POS Desktop cache so billing works even without internet.
            </p>
          </div>
        </div>

        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2.5">
          {SETUP_STEPS.map((step) => {
            const st = stepStates[step.key];
            return (
              <div key={step.key} className="flex items-center justify-between text-xs">
                <span
                  className={`font-semibold ${
                    st === 'done'
                      ? 'text-slate-900'
                      : st === 'in_progress'
                      ? 'text-[#16A34A]'
                      : 'text-slate-400'
                  }`}
                >
                  {step.label}
                </span>
                <span>
                  {st === 'done' ? (
                    <FiCheckCircle className="w-4 h-4 text-[#16A34A]" />
                  ) : st === 'in_progress' ? (
                    <FiLoader className="w-4 h-4 text-[#16A34A] animate-spin" />
                  ) : (
                    <span className="inline-block w-2 h-2 rounded-full bg-slate-300" />
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {errorMessage && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center gap-2">
            <FiWifiOff className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setVisible(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Continue Online Later
            </button>
            <button
              type="button"
              onClick={() => executeSetup({ force: true })}
              className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FiRefreshCw className="w-3.5 h-3.5" />
              <span>Retry Setup</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default OfflineSetupOverlay;
