import { memo } from 'react';
import { FiShield, FiCheckCircle, FiAlertCircle } from 'react-icons/fi';
import { RadiusControl } from './RadiusControl';

export const LocationControls = memo(({
  enabled,
  onToggleEnabled,
  radius,
  radiusInput,
  radiusError,
  onSliderChange,
  onInputChange,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Enable QR Geofencing Toggle Card */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FiShield className={`w-4 h-4 ${enabled ? 'text-[#16A34A]' : 'text-slate-400'}`} />
              <h3 className="text-sm font-bold text-slate-900">Enable QR Geofencing</h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Toggle geofence configuration for this restaurant location. Enforcement will be enabled separately.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Enable QR Geofencing"
            onClick={onToggleEnabled}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              enabled
                ? 'border-[#16A34A] bg-[#16A34A]'
                : 'border-slate-300 bg-slate-200'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-semibold">
          {enabled ? (
            <>
              <FiCheckCircle className="w-3.5 h-3.5 text-[#16A34A]" />
              <span className="text-emerald-700">Geofence enabled</span>
            </>
          ) : (
            <>
              <FiAlertCircle className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-500">Geofence disabled</span>
            </>
          )}
        </div>
      </div>

      {/* Synchronized Radius Slider + Numeric Input */}
      <RadiusControl
        radius={radius}
        radiusInput={radiusInput}
        radiusError={radiusError}
        onSliderChange={onSliderChange}
        onInputChange={onInputChange}
      />
    </div>
  );
});

LocationControls.displayName = 'LocationControls';
