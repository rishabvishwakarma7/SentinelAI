import type { NodeHealthStatus } from '../../types/noc.ts';

interface NetworkHealthIndicatorProps {
  status: NodeHealthStatus;
  priorityLevel: string;
  autoRefreshEnabled: boolean;
  secondsRemaining: number;
  onToggleAutoRefresh: () => void;
}

const HEALTH_STYLE: Record<NodeHealthStatus, { label: string; color: string }> = {
  normal: { label: 'OPTIMAL', color: '#65D6A0' },
  degraded: { label: 'DEGRADED', color: '#F2B84B' },
  critical: { label: 'CRITICAL', color: '#ED666C' },
  offline: { label: 'OFFLINE', color: '#777777' },
};

export function NetworkHealthIndicator({
  status,
  priorityLevel,
  autoRefreshEnabled,
  secondsRemaining,
  onToggleAutoRefresh,
}: NetworkHealthIndicatorProps) {
  const health = HEALTH_STYLE[status];

  return (
    <div className="hidden xl:flex items-center gap-2">
      <div className="flex flex-col justify-center rounded-lg bg-[#353535]/90 border border-white/10 px-2.5 py-1 whitespace-nowrap shrink-0">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-[#F4F4F4]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#B9B9B9]" />
          <span>{priorityLevel}</span>
        </div>
        <span className="text-[10px] text-[#858585] leading-tight">Task priority</span>
      </div>

      <div className="flex flex-col justify-center rounded-lg bg-[#353535]/90 border border-white/10 px-2.5 py-1 whitespace-nowrap shrink-0">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide">
          <span
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{ backgroundColor: health.color }}
          />
          <span style={{ color: health.color }}>{health.label}</span>
        </div>
        <span className="text-[10px] text-[#858585] leading-tight">Network status</span>
      </div>

      <button
        type="button"
        onClick={onToggleAutoRefresh}
        title="Click to pause or resume 30s simulated telemetry refresh"
        className="flex flex-col justify-center rounded-lg bg-[#353535]/90 hover:bg-[#454545] border border-white/10 px-2.5 py-1 text-left transition-colors whitespace-nowrap shrink-0"
      >
        <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-[#F4F4F4] tabular-nums">
          <span
            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
              autoRefreshEnabled ? 'bg-[#65D6A0]' : 'bg-[#858585]'
            }`}
          />
          <span>
            {autoRefreshEnabled ? `EVERY 30S (${secondsRemaining}s)` : 'PAUSED'}
          </span>
        </div>
        <span className="text-[10px] text-[#858585] leading-tight">Auto-refresh</span>
      </button>
    </div>
  );
}
