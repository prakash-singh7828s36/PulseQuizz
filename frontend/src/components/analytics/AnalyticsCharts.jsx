export function HorizontalMetricBars({ items = [], emptyMessage = 'No data recorded in this range.' }) {
  if (!items.length) {
    return <p className="py-6 text-center text-xs text-slate-500">{emptyMessage}</p>;
  }

  const maxValue = Math.max(1, ...items.map((item) => Number(item.value || 0)));

  return (
    <div className="space-y-3.5" role="list">
      {items.map((item, idx) => {
        const val = Number(item.value || 0);
        const widthPct = Math.round((val / maxValue) * 100);
        return (
          <div key={`${item.label}-${idx}`} role="listitem" className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="font-medium text-slate-800 truncate">{item.label}</span>
              <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-900">
                {item.displayValue !== undefined ? item.displayValue : val}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full pulse-gradient-bg transition-all duration-300"
                style={{ width: `${val > 0 ? Math.max(3, widthPct) : 0}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function VerticalBarChart({
  data = [],
  unit = '',
  maxDomain,
  emptyMessage = 'No chart metrics recorded yet.',
}) {
  if (!data.length) {
    return <p className="py-8 text-center text-xs text-slate-500">{emptyMessage}</p>;
  }

  const computedMax =
    typeof maxDomain === 'number' && maxDomain > 0
      ? maxDomain
      : Math.max(1, ...data.map((d) => Number(d.value || 0)));

  const svgWidth = Math.max(320, data.length * 68);
  const svgHeight = 190;
  const topPad = 24;
  const bottomPad = 36;
  const chartHeight = svgHeight - topPad - bottomPad;
  const barWidth = Math.min(36, Math.max(20, Math.floor(svgWidth / (data.length * 1.9))));

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full min-w-[280px] h-auto"
        role="img"
        aria-label="Performance bar chart"
      >
        <defs>
          <linearGradient id="pulseChartGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="55%" stopColor="#8b5cf6" />
            <stop offset="100%" stopColor="#ec4899" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = topPad + chartHeight * (1 - ratio);
          return (
            <line
              key={ratio}
              x1="12"
              y1={y}
              x2={svgWidth - 12}
              y2={y}
              stroke="#e2e8f0"
              strokeDasharray={ratio === 0 ? undefined : '3 3'}
              strokeWidth="1"
            />
          );
        })}

        {data.map((item, idx) => {
          const val = Number(item.value || 0);
          const barH = val > 0 ? Math.max(4, (val / computedMax) * chartHeight) : 0;
          const slotWidth = svgWidth / data.length;
          const xCenter = slotWidth * idx + slotWidth / 2;
          const xBar = xCenter - barWidth / 2;
          const yBar = topPad + chartHeight - barH;
          const shortLabel =
            String(item.label).length > 11
              ? `${String(item.label).slice(0, 10)}…`
              : String(item.label);

          return (
            <g key={`${item.label}-${idx}`}>
              <title>{`${item.label}: ${val}${unit}`}</title>
              <rect
                x={xBar}
                y={yBar}
                width={barWidth}
                height={barH}
                rx="6"
                fill="url(#pulseChartGradient)"
              />
              <text
                x={xCenter}
                y={Math.max(14, yBar - 6)}
                textAnchor="middle"
                className="fill-slate-800 text-[11px] font-mono font-semibold"
              >
                {val}
                {unit}
              </text>
              <text
                x={xCenter}
                y={svgHeight - 12}
                textAnchor="middle"
                className="fill-slate-500 text-[11px]"
              >
                {shortLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const TONE_HEX = {
  amber: '#d97706',
  violet: '#7c3aed',
  emerald: '#059669',
  rose: '#e11d48',
};

export function QaStatusDonutChart({ items = [] }) {
  const total = items.reduce((sum, item) => sum + Number(item.value || 0), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label="Q&A status breakdown">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="transparent"
            stroke="#e2e8f0"
            strokeWidth="16"
          />
          {total > 0
            ? items.map((item) => {
                const value = Number(item.value || 0);
                if (value <= 0) return null;
                const dash = (value / total) * circumference;
                const offset = -cumulativeOffset;
                cumulativeOffset += dash;
                return (
                  <circle
                    key={item.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="transparent"
                    stroke={TONE_HEX[item.tone] || '#7c3aed'}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                  />
                );
              })
            : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-display text-2xl font-bold tabular-nums text-slate-900">
            {total}
          </span>
          <span className="text-[11px] text-slate-500">Questions</span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5">
        {items.map((item) => {
          const val = Number(item.value || 0);
          const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
          return (
            <div
              key={item.label}
              className="flex items-center justify-between gap-3 border-b border-slate-200/70 pb-2 last:border-b-0 last:pb-0 text-xs"
            >
              <span className="flex items-center gap-2 font-medium text-slate-800">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: TONE_HEX[item.tone] || '#7c3aed' }}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-700">
                <strong className="text-slate-900">{val}</strong> ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
