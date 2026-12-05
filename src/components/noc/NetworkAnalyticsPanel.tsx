import { useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';
import type { AnalyticsSeriesPoint } from '../../types/noc.ts';

interface NetworkAnalyticsPanelProps {
  series: AnalyticsSeriesPoint[];
  expanded: boolean;
  onToggleExpanded: () => void;
}

type ChartMetricKey =
  | 'trafficGbps'
  | 'bandwidthPct'
  | 'latencyMs'
  | 'packetLossPct'
  | 'incidents'
  | 'availabilityPct'
  | 'powerKw';

const METRIC_TABS: Array<{
  key: ChartMetricKey;
  label: string;
  unit: string;
  color: string;
}> = [
  { key: 'trafficGbps', label: 'Network Traffic', unit: 'Gbps', color: '#F4B65D' },
  { key: 'bandwidthPct', label: 'Bandwidth Utilization', unit: '%', color: '#6FB9E8' },
  { key: 'latencyMs', label: 'Latency Trends', unit: 'ms', color: '#F2B84B' },
  { key: 'packetLossPct', label: 'Packet Loss History', unit: '%', color: '#ED666C' },
  { key: 'incidents', label: 'Incident Frequency', unit: '', color: '#ED666C' },
  { key: 'availabilityPct', label: 'Device Availability', unit: '%', color: '#65D6A0' },
  { key: 'powerKw', label: 'Power Consumption', unit: 'kW', color: '#E9C27A' },
];

function SvgMetricChart({
  series,
  metricKey,
  label,
  unit,
  color,
}: {
  series: AnalyticsSeriesPoint[];
  metricKey: ChartMetricKey;
  label: string;
  unit: string;
  color: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 440;
  const h = 112;
  const padX = 28;
  const padY = 14;

  const vals = series.map((s) => s[metricKey]);
  const rawMax = Math.max(...vals);
  const rawMin = Math.min(...vals);
  const min = metricKey === 'availabilityPct' ? Math.max(90, Math.floor(rawMin - 1)) : 0;
  const max = Math.max(min + 1, rawMax * 1.15);

  const points = series.map((s, idx) => {
    const x = padX + (idx / Math.max(1, series.length - 1)) * (w - padX * 2);
    const y =
      h - padY - ((s[metricKey] - min) / (max - min)) * (h - padY * 2);
    return { x, y, point: s };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${h - padY} L ${points[0].x.toFixed(1)} ${h - padY} Z`
      : '';

  const activePoint =
    hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];

  return (
    <div className="rounded-lg bg-[#252525]/90 border border-white/8 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#F4F4F4]">{label}</span>
        {activePoint && (
          <span className="font-mono text-xs font-semibold tabular-nums" style={{ color }}>
            {activePoint.point[metricKey]} {unit} · {activePoint.point.time}
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 h-28 w-full overflow-visible">
        {[0.25, 0.5, 0.75].map((ratio) => {
          const gy = padY + ratio * (h - padY * 2);
          return (
            <line
              key={ratio}
              x1={padX}
              y1={gy}
              x2={w - padX}
              y2={gy}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 3"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill={color} fillOpacity="0.14" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, idx) => (
          <g
            key={p.point.time + idx}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-pointer"
          >
            <circle cx={p.x} cy={p.y} r="9" fill="transparent" />
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === idx ? 4.2 : 2.5}
              fill={color}
              stroke="#252525"
              strokeWidth="1.2"
            />
            {(idx === 0 || idx === points.length - 1 || idx % 2 === 0) && (
              <text
                x={p.x}
                y={h - 1}
                textAnchor="middle"
                className="fill-[#858585] font-mono text-[9px]"
              >
                {p.point.time}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function NetworkAnalyticsPanel({
  series,
  expanded,
  onToggleExpanded,
}: NetworkAnalyticsPanelProps) {
  const [selectedTab, setSelectedTab] = useState<ChartMetricKey>('trafficGbps');
  const activeMeta = METRIC_TABS.find((t) => t.key === selectedTab) ?? METRIC_TABS[0];

  return (
    <div className="pointer-events-auto">
      {!expanded ? (
        <button
          type="button"
          onClick={onToggleExpanded}
          className="flex items-center gap-2 rounded-xl bg-[#2E2E2E]/92 hover:bg-[#3B3B3B] border border-white/12 px-3.5 py-2 text-xs font-medium text-[#F4F4F4] shadow-[0_12px_28px_rgba(0,0,0,0.45)] transition-colors"
        >
          <BarChart3 className="h-3.5 w-3.5 text-[#F4B65D]" />
          <span>Network Analytics</span>
          <ChevronUp className="h-3.5 w-3.5 text-[#858585]" />
        </button>
      ) : (
        <section className="w-[min(780px,calc(100vw-380px))] rounded-xl bg-[#2E2E2E]/96 border border-white/14 p-3.5 shadow-[0_22px_54px_rgba(0,0,0,0.65)]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#F4B65D]" />
              <h3 className="font-display text-sm font-semibold text-[#F4F4F4]">
                Real-Time Network Performance Analytics
              </h3>
              <span className="rounded bg-[#3D3D3D] px-1.5 py-0.5 text-[10px] text-[#B9B9B9]">
                Simulated Stream
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleExpanded}
              className="flex items-center gap-1 rounded-md bg-[#3D3D3D] hover:bg-[#505050] px-2.5 py-1 text-[11px] text-[#F4F4F4] transition-colors"
            >
              <span>Collapse</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Metric Selector Tabs */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {METRIC_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSelectedTab(tab.key)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  selectedTab === tab.key
                    ? 'bg-[#505050] text-[#F4F4F4] border border-[#F4B65D]/50'
                    : 'bg-[#383838] text-[#B9B9B9] hover:text-[#F4F4F4] border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Dual Analytics Comparison Grid */}
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            <SvgMetricChart
              series={series}
              metricKey={activeMeta.key}
              label={activeMeta.label}
              unit={activeMeta.unit}
              color={activeMeta.color}
            />
            <SvgMetricChart
              series={series}
              metricKey={selectedTab === 'latencyMs' ? 'packetLossPct' : 'latencyMs'}
              label={selectedTab === 'latencyMs' ? 'Packet Loss History' : 'Latency Trends'}
              unit={selectedTab === 'latencyMs' ? '%' : 'ms'}
              color={selectedTab === 'latencyMs' ? '#ED666C' : '#F2B84B'}
            />
          </div>
        </section>
      )}
    </div>
  );
}
