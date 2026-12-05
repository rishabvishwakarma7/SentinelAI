import { Maximize2, TrendingUp } from 'lucide-react';
import type { NocKpiIndicator } from '../../types/noc.ts';
import { MetricCard } from './MetricCard.tsx';

interface NetworkIndicatorsPanelProps {
  indicators: NocKpiIndicator[];
  activeIndicatorId: string | null;
  onSelectIndicator: (indicator: NocKpiIndicator) => void;
  onOpenAnalytics: () => void;
}

export function NetworkIndicatorsPanel({
  indicators,
  activeIndicatorId,
  onSelectIndicator,
  onOpenAnalytics,
}: NetworkIndicatorsPanelProps) {
  return (
    <section className="rounded-xl bg-[#2E2E2E]/90 border border-white/10 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.42)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-3.5 w-3.5 text-[#F4F4F4]" />
          <h2 className="font-display text-sm font-semibold text-[#F4F4F4]">Indicators</h2>
        </div>

        <button
          type="button"
          onClick={onOpenAnalytics}
          title="Open Network Performance Analytics"
          className="flex h-6 w-6 items-center justify-center rounded-md bg-[#3B3B3B] hover:bg-[#4B4B4B] border border-white/10 text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {indicators.map((ind) => (
          <MetricCard
            key={ind.id}
            indicator={ind}
            active={activeIndicatorId === ind.id}
            onSelect={onSelectIndicator}
          />
        ))}
      </div>
    </section>
  );
}
