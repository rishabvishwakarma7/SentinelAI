import { useState } from 'react';
import type {
  AttackCategory,
  DetectionTimelinePoint,
  EntityTrafficSummary,
  PcapProtocolBreakdown,
  ProtocolDistItem,
  SeverityLevel,
  TrafficTimelinePoint,
} from '../../types/sentinel.ts';
import { formatBytesCompact } from '../../utils/securityLogic.ts';

export function KpiSparkline({
  values,
  stroke = '#BEF264',
}: {
  values: number[];
  stroke?: string;
}) {
  if (values.length < 2) {
    return (
      <svg viewBox="0 0 96 28" className="w-24 h-7 shrink-0" aria-hidden="true">
        <line
          x1="2"
          y1="14"
          x2="94"
          y2="14"
          stroke="rgba(148, 163, 184, 0.35)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      </svg>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values, min + 1);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 92 + 2;
      const y = 24 - ((v - min) / (max - min)) * 20;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const areaPts = `2,26 ${pts} 94,26`;

  return (
    <svg viewBox="0 0 96 28" className="w-24 h-7 shrink-0" aria-hidden="true">
      <polygon points={areaPts} fill={stroke} fillOpacity="0.18" />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

interface TrafficTimelineChartProps {
  data: TrafficTimelinePoint[];
  isDemo: boolean;
}

export function TrafficTimelineChart({ data, isDemo }: TrafficTimelineChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-52 flex items-center justify-center text-sm text-slate-400">
        No network traffic timeline points recorded yet.
      </div>
    );
  }

  const width = 680;
  const height = 215;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const maxFlows = Math.max(...data.map((d) => d.totalFlows), 4);
  const maxThreats = Math.max(...data.map((d) => d.threatsDetected), 2);

  const flowPoints = data.map((d, i) => {
    const x = padLeft + (i / Math.max(1, data.length - 1)) * innerW;
    const y = padTop + innerH - (d.totalFlows / maxFlows) * innerH;
    return { x, y, ...d };
  });

  const threatPoints = data.map((d, i) => {
    const x = padLeft + (i / Math.max(1, data.length - 1)) * innerW;
    const y = padTop + innerH - (d.threatsDetected / maxThreats) * (innerH * 0.72);
    return { x, y };
  });

  const flowLinePath = flowPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const flowAreaPath = `${flowLinePath} L ${flowPoints[flowPoints.length - 1].x.toFixed(1)} ${padTop + innerH} L ${flowPoints[0].x.toFixed(1)} ${padTop + innerH} Z`;

  const threatLinePath = threatPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const hovered = hoveredIdx !== null ? flowPoints[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
            <span className="w-3 h-0.5 bg-[#BEF264] inline-block" aria-hidden="true" />
            Total Flows
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-200 font-medium">
            <span className="w-3 h-0.5 bg-indigo-400 inline-block" aria-hidden="true" />
            Flagged Threats
          </span>
        </div>
        <span className="font-mono tabular-nums text-slate-400">
          {isDemo ? 'DEMO DATA · 24h UTC' : 'LIVE TELEMETRY'}
        </span>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-52 overflow-visible"
          role="img"
          aria-label="Network traffic timeline chart"
        >
          <defs>
            <linearGradient id="flowAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#BEF264" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = padTop + innerH * (1 - tick);
            const val = Math.round(maxFlows * tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(255, 255, 255, 0.06)"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                </text>
              </g>
            );
          })}

          <path d={flowAreaPath} fill="url(#flowAreaGrad)" />
          <path d={flowLinePath} fill="none" stroke="#BEF264" strokeWidth="2.2" />
          <path d={threatLinePath} fill="none" stroke="#818CF8" strokeWidth="1.9" strokeDasharray="4 2" />

          {flowPoints.map((pt, idx) => (
            <g key={pt.label}>
              {idx % 2 === 0 && (
                <text
                  x={pt.x}
                  y={height - 6}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {pt.label}
                </text>
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 4.5 : 2.5}
                className={hoveredIdx === idx ? 'fill-[#ECFCCB]' : 'fill-[#BEF264]'}
              />
              <rect
                x={pt.x - innerW / Math.max(2, data.length * 2)}
                y={padTop}
                width={innerW / Math.max(1, data.length)}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}

          {hovered && (
            <line
              x1={hovered.x}
              y1={padTop}
              x2={hovered.x}
              y2={padTop + innerH}
              stroke="#BEF264"
              strokeOpacity="0.45"
              strokeWidth="1"
            />
          )}
        </svg>

        {hovered && (
          <div className="mt-1 flex items-center justify-between text-xs font-mono tabular-nums text-slate-200 soc-subpanel rounded-md px-3 py-1.5">
            <span>Window: {hovered.label} UTC</span>
            <span className="text-[#D9F99D] font-semibold">Flows: {hovered.totalFlows.toLocaleString()}</span>
            <span className="text-indigo-300 font-semibold">Threats: {hovered.threatsDetected}</span>
          </div>
        )}
      </div>
    </div>
  );
}

interface DetectionActivityChartProps {
  data: DetectionTimelinePoint[];
  isDemo: boolean;
}

export function DetectionActivityChart({ data, isDemo }: DetectionActivityChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400">
        No detection activity buckets recorded yet.
      </div>
    );
  }

  const maxTotal = Math.max(
    ...data.map((d) => d.critical + d.high + d.medium + d.low + d.informational),
    1
  );
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-3" data-testid="detection-activity-chart">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-xs bg-red-500 inline-block" aria-hidden="true" />
            Crit
          </span>
          <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-xs bg-orange-400 inline-block" aria-hidden="true" />
            High
          </span>
          <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-xs bg-violet-400 inline-block" aria-hidden="true" />
            Med
          </span>
          <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-xs bg-sky-400 inline-block" aria-hidden="true" />
            Low
          </span>
          <span className="inline-flex items-center gap-1 text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-xs bg-slate-500 inline-block" aria-hidden="true" />
            Info
          </span>
        </div>
        <span className="font-mono tabular-nums text-[11px] text-slate-400">
          {isDemo ? 'DEMO · Alert Buckets' : 'LIVE DETECTIONS'}
        </span>
      </div>

      <div className="h-40 flex items-end gap-2 pt-3 pb-1 border-b border-white/[0.08]">
        {data.map((pt, idx) => {
          const total = pt.critical + pt.high + pt.medium + pt.low + pt.informational;
          const heightPct = total > 0 ? Math.max(14, Math.round((total / maxTotal) * 100)) : 2;
          return (
            <button
              key={pt.label}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              aria-label={`${pt.label}: ${pt.critical} critical, ${pt.high} high, ${pt.medium} medium, ${pt.low} low, ${pt.informational} informational`}
              className="flex-1 h-full flex flex-col justify-end items-center gap-1.5 group focus:outline-none"
            >
              <div
                className="w-full max-w-[28px] rounded-t-xs overflow-hidden flex flex-col-reverse bg-white/[0.06] border border-white/[0.08] transition-opacity group-hover:opacity-90"
                style={{ height: `${heightPct}%` }}
              >
                {pt.informational > 0 && (
                  <div
                    className="w-full bg-slate-500"
                    style={{ height: `${(pt.informational / Math.max(total, 1)) * 100}%` }}
                  />
                )}
                {pt.low > 0 && (
                  <div
                    className="w-full bg-sky-400"
                    style={{ height: `${(pt.low / Math.max(total, 1)) * 100}%` }}
                  />
                )}
                {pt.medium > 0 && (
                  <div
                    className="w-full bg-violet-400"
                    style={{ height: `${(pt.medium / Math.max(total, 1)) * 100}%` }}
                  />
                )}
                {pt.high > 0 && (
                  <div
                    className="w-full bg-orange-400"
                    style={{ height: `${(pt.high / Math.max(total, 1)) * 100}%` }}
                  />
                )}
                {pt.critical > 0 && (
                  <div
                    className="w-full bg-red-500"
                    style={{ height: `${(pt.critical / Math.max(total, 1)) * 100}%` }}
                  />
                )}
              </div>
              <span className="text-[10px] font-mono tabular-nums text-slate-400 group-hover:text-white">
                {pt.label.slice(0, 2)}h
              </span>
            </button>
          );
        })}
      </div>

      {hovered && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-200 soc-subpanel rounded-md px-3 py-1.5">
          <span>{hovered.label} UTC</span>
          <span className="text-red-400 font-semibold">Crit: {hovered.critical}</span>
          <span className="text-orange-300 font-semibold">High: {hovered.high}</span>
          <span className="text-violet-300 font-semibold">Med: {hovered.medium}</span>
          <span className="text-sky-300 font-semibold">Low: {hovered.low}</span>
          <span className="text-slate-400">Info: {hovered.informational}</span>
        </div>
      )}
    </div>
  );
}

interface AttackDistributionChartProps {
  items: Array<{ category: AttackCategory; count: number; percentage: number }>;
  onSelectCategory?: (category: AttackCategory) => void;
}

const CATEGORY_COLORS: Record<AttackCategory, string> = {
  BENIGN: 'bg-gradient-to-r from-[#BEF264] to-emerald-400',
  DoS: 'bg-gradient-to-r from-orange-500 to-amber-400',
  DDoS: 'bg-gradient-to-r from-red-500 to-rose-400',
  PortScan: 'bg-gradient-to-r from-indigo-500 to-violet-400',
  'Brute Force': 'bg-gradient-to-r from-amber-500 to-yellow-400',
  'Web Attacks': 'bg-gradient-to-r from-rose-500 to-pink-400',
  Botnet: 'bg-gradient-to-r from-fuchsia-500 to-purple-400',
  Anomaly: 'bg-gradient-to-r from-cyan-400 to-teal-300',
};

export function AttackDistributionChart({ items, onSelectCategory }: AttackDistributionChartProps) {
  const maxCount = Math.max(...items.map((i) => i.count), 1);

  return (
    <div className="space-y-2.5" data-testid="attack-distribution-chart">
      {items.map((item) => {
        const barWidth = item.count > 0 ? Math.max(4, Math.round((item.count / maxCount) * 100)) : 0;
        return (
          <button
            key={item.category}
            type="button"
            onClick={() => onSelectCategory?.(item.category)}
            disabled={!onSelectCategory}
            className={`w-full text-left space-y-1 ${onSelectCategory ? 'hover:opacity-90 cursor-pointer' : 'cursor-default'}`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-200 font-medium">{item.category}</span>
              <span className="font-mono tabular-nums text-slate-400">
                {item.count.toLocaleString()} · {item.percentage.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 w-full bg-white/[0.06] rounded-full overflow-hidden border border-white/[0.07]">
              <div
                className={`h-full ${CATEGORY_COLORS[item.category]} transition-all duration-200`}
                style={{ width: `${barWidth}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

interface SeverityDistributionChartProps {
  items: Array<{ severity: SeverityLevel; count: number; percentage: number }>;
}

const SEVERITY_BAR_CLASS: Record<SeverityLevel, string> = {
  critical: 'bg-red-500',
  high: 'bg-orange-400',
  medium: 'bg-violet-400',
  low: 'bg-sky-400',
  informational: 'bg-slate-500',
};

const SEVERITY_LABEL: Record<SeverityLevel, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  informational: 'Informational',
};

export function SeverityDistributionChart({ items }: SeverityDistributionChartProps) {
  const total = items.reduce((acc, i) => acc + i.count, 0);

  return (
    <div className="space-y-3.5">
      <div className="h-3 w-full bg-white/[0.06] rounded-full overflow-hidden flex border border-white/[0.08]">
        {total === 0 ? (
          <div className="w-full h-full bg-white/[0.06]" />
        ) : (
          items.map((item) =>
            item.count > 0 ? (
              <div
                key={item.severity}
                className={`${SEVERITY_BAR_CLASS[item.severity]} h-full`}
                style={{ width: `${(item.count / total) * 100}%` }}
                title={`${SEVERITY_LABEL[item.severity]}: ${item.count}`}
              />
            ) : null
          )
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {items.map((item) => (
          <div
            key={item.severity}
            className="flex items-center justify-between py-1.5 border-b border-white/[0.08]"
          >
            <div className="flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-xs ${SEVERITY_BAR_CLASS[item.severity]}`} aria-hidden="true" />
              <span className="text-xs text-slate-300">{SEVERITY_LABEL[item.severity]}</span>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-100 font-medium">
              {item.count} <span className="text-slate-400 font-normal">({item.percentage.toFixed(0)}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const PROTOCOL_COLORS = ['#BEF264', '#818CF8', '#38BDF8', '#34D399', '#FB923C'];

export function ProtocolDistributionChart({ items }: { items: ProtocolDistItem[] }) {
  if (items.length === 0) {
    return <div className="text-xs text-slate-400">No protocol distribution data available.</div>;
  }

  return (
    <div className="space-y-2.5" data-testid="protocol-distribution-chart">
      {items.map((item, idx) => {
        const stroke = PROTOCOL_COLORS[idx % PROTOCOL_COLORS.length];
        const radius = 15;
        const circ = 2 * Math.PI * radius;
        const offset = circ - (Math.min(100, item.percentage) / 100) * circ;
        return (
          <div
            key={item.protocol}
            className="flex items-center justify-between gap-3 rounded-lg soc-subpanel px-3 py-2"
          >
            <div className="flex items-center gap-3">
              <svg viewBox="0 0 38 38" className="w-9 h-9 shrink-0 -rotate-90" aria-hidden="true">
                <circle cx="19" cy="19" r={radius} fill="none" stroke="rgba(255,255,255,0.10)" strokeWidth="3.5" />
                <circle
                  cx="19"
                  cy="19"
                  r={radius}
                  fill="none"
                  stroke={stroke}
                  strokeWidth="3.5"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                  strokeLinecap="round"
                />
              </svg>
              <div>
                <div className="text-xs font-semibold text-slate-100 font-mono">{item.protocol}</div>
                <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                  {formatBytesCompact(item.bytesTotal)}
                </div>
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-xs font-semibold text-slate-100">{item.percentage.toFixed(1)}%</div>
              <div className="text-[11px] text-slate-400">{item.count} flows</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TopEntitiesBarList({
  items,
  accent = 'cyan',
  emptyText = 'No entity metrics recorded yet.',
}: {
  items: EntityTrafficSummary[];
  accent?: 'cyan' | 'purple';
  emptyText?: string;
}) {
  if (items.length === 0) {
    return <div className="text-xs text-slate-400">{emptyText}</div>;
  }
  const max = Math.max(...items.map((i) => i.count), 1);

  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const pct = Math.max(6, Math.round((item.count / max) * 100));
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-mono text-slate-200 font-medium truncate">{item.label}</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                {item.count} flows
                {item.threatCount > 0 ? (
                  <span className="text-red-400 font-medium"> · {item.threatCount} threat</span>
                ) : null}
              </span>
            </div>
            <div className="h-1.5 w-full bg-white/[0.06] rounded-full overflow-hidden">
              <div
                className={
                  accent === 'purple'
                    ? 'h-full bg-gradient-to-r from-indigo-500 to-violet-400'
                    : 'h-full bg-gradient-to-r from-[#BEF264] to-emerald-400'
                }
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const PCAP_PROTO_KEYS: Array<{
  key: keyof Omit<PcapProtocolBreakdown, 'raw'>;
  color: string;
  barClass: string;
}> = [
  { key: 'TCP', color: '#38BDF8', barClass: 'bg-sky-400' },
  { key: 'UDP', color: '#BEF264', barClass: 'bg-[#BEF264]' },
  { key: 'DNS', color: '#A78BFA', barClass: 'bg-violet-400' },
  { key: 'HTTP', color: '#FB923C', barClass: 'bg-orange-400' },
  { key: 'HTTPS/TLS', color: '#34D399', barClass: 'bg-emerald-400' },
  { key: 'ICMP', color: '#FB7185', barClass: 'bg-rose-400' },
  { key: 'Other', color: '#94A3B8', barClass: 'bg-slate-400' },
];

export function PcapProtocolBreakdownChart({
  breakdown,
  selectedProtocol,
  onSelectProtocol,
}: {
  breakdown: PcapProtocolBreakdown | null | undefined;
  selectedProtocol?: string | 'all';
  onSelectProtocol?: (proto: string) => void;
}) {
  if (!breakdown) {
    return (
      <div className="py-6 text-center text-xs text-slate-400 soc-subpanel rounded-md">
        Protocol breakdown unavailable from detection engine.
      </div>
    );
  }

  const total = PCAP_PROTO_KEYS.reduce((acc, item) => acc + (breakdown[item.key] ?? 0), 0);

  return (
    <div className="space-y-3" data-testid="pcap-protocol-breakdown-chart">
      <div className="h-3 w-full bg-white/[0.06] rounded-full overflow-hidden flex border border-white/[0.08]">
        {total === 0 ? (
          <div className="w-full h-full bg-white/[0.06]" />
        ) : (
          PCAP_PROTO_KEYS.map((item) => {
            const val = breakdown[item.key] ?? 0;
            if (val <= 0) return null;
            return (
              <div
                key={item.key}
                className={`${item.barClass} h-full transition-opacity`}
                style={{ width: `${(val / total) * 100}%` }}
                title={`${item.key}: ${val.toLocaleString()}`}
              />
            );
          })
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {PCAP_PROTO_KEYS.map((item) => {
          const val = breakdown[item.key];
          const pct = total > 0 && val !== null ? (val / total) * 100 : 0;
          const isSelected = selectedProtocol === item.key;
          return (
            <button
              key={item.key}
              type="button"
              disabled={!onSelectProtocol}
              onClick={() => onSelectProtocol?.(isSelected ? 'all' : item.key)}
              className={`text-left rounded-md border px-3 py-2 transition-colors ${
                isSelected
                  ? 'border-[#BEF264]/50 bg-[#BEF264]/10'
                  : 'soc-subpanel hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="inline-flex items-center gap-2 font-mono font-medium text-slate-100">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  {item.key}
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  {val !== null ? val.toLocaleString() : 'Unavailable'}
                  {val !== null && total > 0 ? (
                    <span className="text-slate-400"> ({pct.toFixed(1)}%)</span>
                  ) : null}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-white/[0.06] rounded-xs overflow-hidden">
                <div
                  className={`${item.barClass} h-full`}
                  style={{ width: `${val !== null && val > 0 ? Math.max(3, pct) : 0}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
