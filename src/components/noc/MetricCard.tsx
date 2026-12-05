import type { NocKpiIndicator } from '../../types/noc.ts';

interface MetricCardProps {
  indicator: NocKpiIndicator;
  active?: boolean;
  onSelect: (indicator: NocKpiIndicator) => void;
}

const DOT_COLOR: Record<NocKpiIndicator['status'], string> = {
  normal: '#65D6A0',
  degraded: '#F2B84B',
  critical: '#ED666C',
  offline: '#777777',
  info: '#6FB9E8',
};

export function MetricCard({ indicator, active = false, onSelect }: MetricCardProps) {
  const accent = DOT_COLOR[indicator.status];
  const barColor =
    indicator.status === 'critical'
      ? '#ED666C'
      : indicator.status === 'degraded'
        ? '#F2B84B'
        : '#65D6A0';

  return (
    <button
      type="button"
      onClick={() => onSelect(indicator)}
      title={indicator.description}
      className={`group relative flex flex-col justify-between rounded-lg p-2.5 text-left transition-colors duration-150 ${
        active
          ? 'bg-[#505050]/95 border border-[#F4B65D]/60'
          : 'bg-[#353535]/90 hover:bg-[#454545]/95 border border-white/8'
      }`}
    >
      <div className="flex items-start justify-between gap-1.5">
        <span className="text-[11px] leading-tight text-[#B9B9B9] font-medium line-clamp-1">
          {indicator.label}
        </span>
        <span
          className="mt-0.5 h-2 w-2 rounded-full shrink-0"
          style={{
            backgroundColor: accent,
            boxShadow: `0 0 8px ${accent}`,
          }}
        />
      </div>

      <div className="mt-2 flex items-end justify-between">
        {indicator.kind === 'dial' ? (
          <div className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#2B2B2B]">
            <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full -rotate-90">
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="2.5"
              />
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="none"
                stroke={barColor}
                strokeWidth="2.5"
                strokeDasharray={`${Math.max(8, indicator.progressPct * 0.94)} 100`}
                strokeLinecap="round"
              />
            </svg>
            <span className="relative font-display text-base font-semibold text-[#F4F4F4] tabular-nums">
              {indicator.value}
            </span>
          </div>
        ) : (
          <div className="flex items-baseline gap-0.5">
            <span className="font-display text-2xl font-semibold leading-none text-[#F4F4F4] tabular-nums">
              {indicator.value}
            </span>
            {indicator.unit && (
              <span className="text-xs font-medium text-[#B9B9B9]">{indicator.unit}</span>
            )}
          </div>
        )}
      </div>

      {/* Bottom slim status progress rail matching reference */}
      <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${Math.max(12, Math.min(100, indicator.progressPct))}%`,
            backgroundColor: barColor,
          }}
        />
      </div>
    </button>
  );
}
