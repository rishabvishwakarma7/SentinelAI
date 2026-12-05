import { useMemo, useState } from 'react';
import { BellRing, CheckCircle2 } from 'lucide-react';
import type { AlertSeverity, NocAlert } from '../../types/noc.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface NetworkAlertsPanelProps {
  alerts: NocAlert[];
  onFocusNode: (nodeId: string) => void;
  onResolveAlert: (alertId: string) => void;
}

const FILTER_OPTIONS: Array<{ id: 'all' | AlertSeverity; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'critical', label: 'Critical' },
  { id: 'warning', label: 'Warning' },
  { id: 'info', label: 'Info' },
  { id: 'resolved', label: 'Resolved' },
];

function MiniTrendSparkline({
  series,
  severity,
}: {
  series: number[];
  severity: AlertSeverity;
}) {
  const w = 68;
  const h = 22;
  const max = Math.max(100, ...series);
  const min = Math.min(0, ...series);
  const span = Math.max(1, max - min);

  const pts = series.map((val, idx) => {
    const x = (idx / Math.max(1, series.length - 1)) * w;
    const y = h - ((val - min) / span) * (h - 4) - 2;
    return [x, y] as const;
  });

  const linePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${w} ${h} L 0 ${h} Z`;
  const stroke =
    severity === 'critical'
      ? '#ED666C'
      : severity === 'warning'
        ? '#F2B84B'
        : severity === 'info'
          ? '#6FB9E8'
          : '#65D6A0';

  const lastPt = pts[pts.length - 1] ?? [w, h / 2];

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible">
      <path d={areaPath} fill={stroke} fillOpacity="0.16" />
      <path d={linePath} fill="none" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx={lastPt[0]} cy={lastPt[1]} r="2.2" fill={stroke} />
    </svg>
  );
}

export function NetworkAlertsPanel({
  alerts,
  onFocusNode,
  onResolveAlert,
}: NetworkAlertsPanelProps) {
  const [filter, setFilter] = useState<'all' | AlertSeverity>('all');

  const filteredAlerts = useMemo(() => {
    if (filter === 'all') return alerts;
    return alerts.filter((a) => a.severity === filter);
  }, [alerts, filter]);

  const activeCount = alerts.filter((a) => a.severity !== 'resolved').length;

  return (
    <section className="rounded-xl bg-[#2E2E2E]/90 border border-white/10 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.42)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellRing className="h-3.5 w-3.5 text-[#F4F4F4]" />
          <h2 className="font-display text-sm font-semibold text-[#F4F4F4]">Alerts</h2>
        </div>
        <span className="font-mono text-[10px] text-[#B9B9B9] tabular-nums">
          {activeCount} active
        </span>
      </div>

      {/* Filter Tabs */}
      <div className="mt-2 flex items-center gap-1 overflow-x-auto pb-1">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`rounded-md px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors ${
              filter === opt.id
                ? 'bg-[#505050] text-[#F4F4F4] border border-white/15'
                : 'bg-[#363636] text-[#858585] hover:text-[#F4F4F4] border border-transparent'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Scrollable Alert List */}
      <div className="mt-1.5 max-h-[178px] space-y-2 overflow-y-auto pr-0.5">
        {filteredAlerts.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#858585]">No alerts in this category.</p>
        ) : (
          filteredAlerts.map((alert) => (
            <div
              key={alert.id}
              onClick={() => onFocusNode(alert.affectedNodeId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onFocusNode(alert.affectedNodeId);
                }
              }}
              className="group cursor-pointer rounded-lg bg-[#383838]/90 hover:bg-[#444444] border border-white/8 p-2.5 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-medium text-[#F4F4F4] leading-snug line-clamp-1">
                  {alert.title}
                </p>
                <span className="shrink-0 font-mono text-[10px] text-[#858585] tabular-nums">
                  {alert.timestamp}
                </span>
              </div>

              <div className="mt-1.5 flex items-end justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge
                      status={alert.severity}
                      labelOverride={
                        alert.severity === 'critical'
                          ? 'Disconnected'
                          : alert.severity === 'warning'
                            ? 'Degraded'
                            : undefined
                      }
                      compact
                    />
                    <span className="truncate text-[10px] text-[#B9B9B9]">
                      {alert.affectedNodeName}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[#B9B9B9] tabular-nums">
                    {alert.prevThroughputGbps.toFixed(1)} Gbps → {alert.currThroughputGbps.toFixed(1)} Gbps
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1">
                  <MiniTrendSparkline series={alert.trendSeries} severity={alert.severity} />
                  {alert.severity !== 'resolved' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onResolveAlert(alert.id);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] font-medium text-[#65D6A0] hover:underline"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Resolve</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
