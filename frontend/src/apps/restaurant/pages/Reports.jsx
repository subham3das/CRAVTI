import { lazy, Suspense, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiGrid, FiBarChart2, FiDollarSign, FiFileText } from 'react-icons/fi';
import { Loader } from '../../../shared/components/Loader';

const ReportsOverviewTab = lazy(() =>
  import('../components/reports/ReportsOverviewTab').then((m) => ({ default: m.ReportsOverviewTab }))
);
const Analytics = lazy(() =>
  import('./Analytics').then((m) => ({ default: m.Analytics }))
);
const ReportsFinanceTab = lazy(() =>
  import('../components/reports/ReportsFinanceTab').then((m) => ({ default: m.ReportsFinanceTab }))
);
const ReportsGstTab = lazy(() =>
  import('../components/reports/ReportsGstTab').then((m) => ({ default: m.ReportsGstTab }))
);

const TABS = [
  { id: 'overview', label: 'Overview', icon: FiGrid },
  { id: 'analytics', label: 'Analytics', icon: FiBarChart2 },
  { id: 'finance', label: 'Finance', icon: FiDollarSign },
  { id: 'gst', label: 'GST Reports', icon: FiFileText },
];

const VALID_TAB_IDS = new Set(TABS.map((t) => t.id));

export const Reports = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = String(searchParams.get('tab') || 'overview').toLowerCase();
  const activeTab = VALID_TAB_IDS.has(rawTab) ? rawTab : 'overview';

  // Shared in-memory cache across tabs to prevent duplicate API calls when switching tabs
  const cacheRef = useRef({
    analytics: new Map(),
    values: new Map(),
  });

  const sharedCache = useMemo(
    () => ({
      getAnalytics: (key) => cacheRef.current.analytics.get(key) || null,
      setAnalytics: (key, data) => {
        if (key && data) cacheRef.current.analytics.set(key, data);
      },
      get: (key) => cacheRef.current.values.get(key) ?? null,
      set: (key, data) => {
        if (key) cacheRef.current.values.set(key, data);
      },
    }),
    []
  );

  const handleTabChange = useCallback(
    (tabId) => {
      if (!VALID_TAB_IDS.has(tabId)) return;
      const next = new URLSearchParams(searchParams);
      if (tabId === 'overview') {
        next.delete('tab');
      } else {
        next.set('tab', tabId);
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header + Tab Bar */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-5 space-y-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 tracking-tight font-display">
                Reports
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#16A34A] text-xs font-bold border border-emerald-200/80">
                Unified Hub
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              View combined restaurant performance, detailed sales analytics, and finance &amp; billing records.
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 bg-slate-100/80 p-1 rounded-xl w-fit max-w-full overflow-x-auto scrollbar-none">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="reportsActiveTab"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 bg-white rounded-lg shadow-xs border border-slate-200/70"
                  />
                )}
                <Icon className={`w-4 h-4 relative z-10 ${isActive ? 'text-[#16A34A]' : ''}`} />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lazy-loaded Tab Body */}
      <Suspense fallback={<Loader message="Loading report view..." />}>
        {activeTab === 'overview' && (
          <ReportsOverviewTab sharedCache={sharedCache} onSwitchTab={handleTabChange} />
        )}
        {activeTab === 'analytics' && (
          <Analytics embedded sharedCache={sharedCache} />
        )}
        {activeTab === 'finance' && (
          <ReportsFinanceTab sharedCache={sharedCache} />
        )}
        {activeTab === 'gst' && (
          <ReportsGstTab />
        )}
      </Suspense>
    </div>
  );
};

export default Reports;
