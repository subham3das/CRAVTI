import { memo } from 'react';
import { FiAlertCircle } from 'react-icons/fi';
import {
  MIN_RADIUS,
  MAX_RADIUS,
  DEFAULT_RADIUS,
  RADIUS_STEP,
  ACCENT_ORANGE,
} from './locationUtils';

export const RadiusControl = memo(({
  radius,
  radiusInput,
  radiusError,
  onSliderChange,
  onInputChange,
}) => {
  const sliderValue = Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, Number(radius) || DEFAULT_RADIUS));
  const sliderProgress = ((sliderValue - MIN_RADIUS) / (MAX_RADIUS - MIN_RADIUS)) * 100;

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col justify-between gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Radius</h3>
          <p className="text-xs text-slate-500">
            Adjust coverage zone ({MIN_RADIUS}–{MAX_RADIUS} meters)
          </p>
        </div>
        <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-[#16A34A] tabular-nums whitespace-nowrap">
          Radius: {sliderValue} m
        </span>
      </div>

      <div className="flex items-center gap-3">
        <input
          type="range"
          min={MIN_RADIUS}
          max={MAX_RADIUS}
          step={RADIUS_STEP}
          value={sliderValue}
          onChange={(e) => onSliderChange(Number(e.target.value))}
          aria-label="Geofence radius slider in meters"
          className="craviti-radius-slider flex-1"
          style={{
            background: `linear-gradient(to right, ${ACCENT_ORANGE} 0%, ${ACCENT_ORANGE} ${sliderProgress}%, #cbd5e1 ${sliderProgress}%, #cbd5e1 100%)`,
          }}
        />

        <div className="relative flex items-center shrink-0">
          <input
            type="number"
            min={MIN_RADIUS}
            max={MAX_RADIUS}
            step={1}
            value={radiusInput}
            onChange={(e) => onInputChange(e.target.value)}
            aria-label="Geofence radius numeric input in meters"
            className={`w-24 rounded-xl border bg-white px-3 py-2 pr-7 text-sm font-mono font-bold text-slate-900 tabular-nums focus:outline-none focus:ring-2 transition-all ${
              radiusError
                ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20'
                : 'border-slate-200 focus:border-[#16A34A] focus:ring-[#16A34A]/20'
            }`}
          />
          <span className="pointer-events-none absolute right-2.5 text-xs font-semibold text-slate-400">
            m
          </span>
        </div>
      </div>

      {radiusError ? (
        <div className="flex items-center gap-2 text-xs font-semibold text-red-600">
          <FiAlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{radiusError}</span>
        </div>
      ) : (
        <div className="flex justify-between text-[11px] font-medium text-slate-500 tabular-nums">
          <span>{MIN_RADIUS} m</span>
          <span>Default: {DEFAULT_RADIUS} m</span>
          <span>{MAX_RADIUS} m</span>
        </div>
      )}
    </div>
  );
});

RadiusControl.displayName = 'RadiusControl';
