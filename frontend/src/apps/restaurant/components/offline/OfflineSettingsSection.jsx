import { useState, useEffect, useCallback } from 'react';
import { FiHardDrive, FiRefreshCw, FiCheckCircle, FiAlertCircle } from 'react-icons/fi';
import { Card } from '../Card';
import { formatDateTime } from '../../../../shared/utils/formatters';
import { getOfflineBootstrapState, isDesktopApp } from '../../../../offline';

export const OfflineSettingsSection = () => {
  const [setupState, setSetupState] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadState = useCallback(async () => {
    if (!isDesktopApp()) return;
    try {
      setLoading(true);
      const res = await getOfflineBootstrapState();
      setSetupState(res?.setupState || null);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
    const onUpdated = () => loadState();
    window.addEventListener('craviti:offline-setup-updated', onUpdated);
    return () => window.removeEventListener('craviti:offline-setup-updated', onUpdated);
  }, [loadState]);

  if (!isDesktopApp()) return null;

  const isCompleted = Boolean(setupState?.completed);

  const handleTriggerSetup = () => {
    window.dispatchEvent(new CustomEvent('craviti:open-offline-setup', { detail: { force: true } }));
  };

  return (
    <Card
      title="Desktop Offline Mode"
      subtitle="Manage local SQLite cache, menu images, tables, and store settings for offline POS operation"
    >
      {loading ? (
        <p className="text-xs text-slate-500">Checking local offline status...</p>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Offline Mode Status
              </span>
              <div className="mt-1.5 flex items-center gap-2">
                {isCompleted ? (
                  <>
                    <FiCheckCircle className="w-4 h-4 text-[#16A34A]" />
                    <span className="text-sm font-extrabold text-[#16A34A]">Completed</span>
                  </>
                ) : (
                  <>
                    <FiAlertCircle className="w-4 h-4 text-amber-600" />
                    <span className="text-sm font-extrabold text-amber-700">Not Setup</span>
                  </>
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Last Sync Time
              </span>
              <p className="mt-1.5 text-sm font-bold text-slate-900">
                {setupState?.lastSyncTime ? formatDateTime(setupState.lastSyncTime) : 'Never synced'}
              </p>
              {setupState?.version && (
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                  Version {setupState.version} • {setupState.checksum || ''}
                </p>
              )}
            </div>
          </div>

          {setupState?.counts && (
            <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap gap-4 text-xs text-slate-600">
              <span>
                Categories: <strong className="text-slate-900">{setupState.counts.categories ?? 0}</strong>
              </span>
              <span>
                Menu Items: <strong className="text-slate-900">{setupState.counts.menuItems ?? 0}</strong>
              </span>
              <span>
                Tables: <strong className="text-slate-900">{setupState.counts.tables ?? 0}</strong>
              </span>
            </div>
          )}

          <div className="pt-1 flex items-center gap-3">
            <button
              type="button"
              onClick={handleTriggerSetup}
              className="px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
            >
              {isCompleted ? (
                <FiRefreshCw className="w-4 h-4" />
              ) : (
                <FiHardDrive className="w-4 h-4" />
              )}
              <span>{isCompleted ? 'Refresh Offline Data' : 'Setup Offline Mode'}</span>
            </button>
          </div>
        </div>
      )}
    </Card>
  );
};

export default OfflineSettingsSection;
