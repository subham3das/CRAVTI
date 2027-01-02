import { formatCurrency } from '../../../../shared/utils/formatters';

const COLOR_PALETTE = ['#16A34A', '#2563EB', '#F59E0B', '#7C3AED', '#0EA5E9', '#EC4899'];

const SimpleLineAreaChart = ({ title, subtitle, data = [], color = '#16A34A', gradId }) => {
  const safe = Array.isArray(data) ? data : [];
  if (safe.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-5 h-56 flex flex-col">
        <h4 className="text-xs font-black text-slate-900">{title}</h4>
        <p className="text-[11px] text-slate-400">{subtitle}</p>
        <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
          No trend data in selected range
        </div>
      </div>
    );
  }

  const width = 460;
  const height = 150;
  const padX = 16;
  const padY = 16;
  const maxVal = Math.max(...safe.map((d) => Number(d.value) || 0), 1);

  const pts = safe.map((d, i) => {
    const x =
      safe.length === 1
        ? width / 2
        : padX + (i / (safe.length - 1)) * (width - padX * 2);
    const y = height - padY - ((Number(d.value) || 0) / maxVal) * (height - padY * 2);
    return { x, y, ...d };
  });

  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
      : '';

  const total = safe.reduce((s, d) => s + (Number(d.value) || 0), 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-black text-slate-900">{title}</h4>
          <p className="text-[11px] text-slate-400">{subtitle}</p>
        </div>
        <span className="text-xs font-black font-mono text-slate-900">
          {formatCurrency(total)}
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#E2E8F0" strokeWidth="1" />
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="#F1F5F9" strokeDasharray="3 3" strokeWidth="1" />
        {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, idx) => (
          <circle key={idx} cx={p.x} cy={p.y} r={pts.length > 20 ? 2 : 3.2} fill="#FFFFFF" stroke={color} strokeWidth="2">
            <title>{`${p.label}: ${formatCurrency(p.value)}`}</title>
          </circle>
        ))}
      </svg>

      <div className="flex justify-between text-[10px] text-slate-400 font-medium">
        <span>{safe[0]?.label}</span>
        {safe.length > 2 && <span>{safe[Math.floor(safe.length / 2)]?.label}</span>}
        {safe.length > 1 && <span>{safe[safe.length - 1]?.label}</span>}
      </div>
    </div>
  );
};

const DistributionBars = ({ title, subtitle, data = [], valueLabel = 'GST' }) => {
  const safe = (Array.isArray(data) ? data : []).filter((d) => Number(d.value) >= 0);
  const total = safe.reduce((s, d) => s + (Number(d.value) || 0), 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-5 flex flex-col gap-3">
      <div>
        <h4 className="text-xs font-black text-slate-900">{title}</h4>
        <p className="text-[11px] text-slate-400">{subtitle}</p>
      </div>

      {safe.length === 0 || total === 0 ? (
        <div className="flex-1 min-h-[120px] flex items-center justify-center text-xs text-slate-400">
          No {valueLabel.toLowerCase()} distribution data
        </div>
      ) : (
        <div className="space-y-3">
          {safe.map((item, idx) => {
            const val = Number(item.value) || 0;
            const pct = total > 0 ? Math.round((val / total) * 1000) / 10 : 0;
            const color = COLOR_PALETTE[idx % COLOR_PALETTE.length];
            return (
              <div key={item.label || idx} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700 truncate pr-2">{item.label}</span>
                  <span className="font-mono font-bold text-slate-900 shrink-0">
                    {formatCurrency(val)} <span className="text-slate-400 font-medium">({pct}%)</span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(2, pct)}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const MonthlyBarChart = ({ data = [] }) => {
  const safe = Array.isArray(data) ? data : [];
  const maxVal = Math.max(...safe.map((d) => Number(d.value) || 0), 1);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs p-5 flex flex-col gap-3 lg:col-span-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="text-xs font-black text-slate-900">Monthly GST Collection</h4>
          <p className="text-[11px] text-slate-400">Month-over-month GST collected from saved order snapshots</p>
        </div>
        <span className="text-xs font-black font-mono text-emerald-700">
          {formatCurrency(safe.reduce((s, d) => s + (Number(d.value) || 0), 0))}
        </span>
      </div>

      {safe.length === 0 ? (
        <div className="h-36 flex items-center justify-center text-xs text-slate-400">
          No monthly GST data in selected range
        </div>
      ) : (
        <div className="overflow-x-auto pt-2">
          <div className="flex items-end gap-3 h-40 min-w-fit">
            {safe.map((m) => {
              const val = Number(m.value) || 0;
              const pct = maxVal > 0 ? Math.max(6, Math.round((val / maxVal) * 100)) : 6;
              return (
                <div key={m.label} className="flex flex-col items-center gap-1.5 min-w-[54px] flex-1">
                  <span className="text-[10px] font-mono font-bold text-slate-600">
                    {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : Math.round(val)}
                  </span>
                  <div className="w-full max-w-[40px] h-28 bg-slate-100 rounded-lg flex items-end overflow-hidden">
                    <div
                      className="w-full bg-gradient-to-t from-emerald-600 to-emerald-400 rounded-t-md transition-all duration-500"
                      style={{ height: `${val > 0 ? pct : 0}%` }}
                      title={`${m.label}: ${formatCurrency(val)}`}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">
                    {m.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const ReportsGstCharts = ({ charts = {} }) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <SimpleLineAreaChart
        title="GST Collection Trend"
        subtitle="Daily GST collected"
        data={charts.gstTrend}
        color="#16A34A"
        gradId="gstTrendGrad"
      />
      <SimpleLineAreaChart
        title="Taxable Sales Trend"
        subtitle="Daily post-discount taxable sales"
        data={charts.taxableTrend}
        color="#2563EB"
        gradId="taxableTrendGrad"
      />
      <DistributionBars
        title="Payment Method Distribution"
        subtitle="Revenue breakdown by Cash, UPI, Card, Other"
        data={charts.paymentDistribution}
        valueLabel="Payment"
      />
      <DistributionBars
        title="GST Rate Distribution"
        subtitle="GST collected grouped by active rates"
        data={charts.gstRateDistribution}
        valueLabel="GST Rate"
      />
      <MonthlyBarChart data={charts.monthlyGst} />
    </div>
  );
};

export default ReportsGstCharts;
