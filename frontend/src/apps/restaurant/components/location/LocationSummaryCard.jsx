import { memo } from 'react';
import { FiMapPin, FiCheckCircle, FiPauseCircle } from 'react-icons/fi';

export const LocationSummaryCard = memo(({ position, radius, enabled, hasSavedLocation }) => {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FiMapPin className="w-4 h-4 text-[#16A34A]" />
          <h3 className="text-sm font-bold text-slate-900">Restaurant Location</h3>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${
            enabled
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-slate-100 text-slate-600'
          }`}
        >
          {enabled ? (
            <FiCheckCircle className="w-3.5 h-3.5" />
          ) : (
            <FiPauseCircle className="w-3.5 h-3.5" />
          )}
          <span>{enabled ? 'Enabled' : 'Disabled'}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Latitude
          </span>
          <span className="mt-1 block text-sm font-mono font-semibold text-slate-900 tabular-nums">
            {position ? position.lat.toFixed(6) : 'Not set'}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Longitude
          </span>
          <span className="mt-1 block text-sm font-mono font-semibold text-slate-900 tabular-nums">
            {position ? position.lng.toFixed(6) : 'Not set'}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Radius
          </span>
          <span className="mt-1 block text-sm font-mono font-semibold text-[#16A34A] tabular-nums">
            {radius} meters
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Status
          </span>
          <span
            className={`mt-1 block text-sm font-semibold ${
              enabled ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {enabled ? 'Enabled' : 'Disabled'}
          </span>
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        {hasSavedLocation
          ? 'Updates live as you drag or reposition the marker. Click Save Location to persist changes.'
          : 'No location saved yet — place the marker on the map and click Save Location.'}
      </p>
    </div>
  );
});

LocationSummaryCard.displayName = 'LocationSummaryCard';
