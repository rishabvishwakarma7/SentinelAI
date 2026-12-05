import type { AlertSeverity, NodeHealthStatus } from '../../types/noc.ts';

type BadgeTone = NodeHealthStatus | AlertSeverity;

const TONE_MAP: Record<BadgeTone, { bg: string; text: string; dot: string; label: string }> = {
  normal: {
    bg: 'bg-[#65D6A0]/15 border-[#65D6A0]/35',
    text: 'text-[#65D6A0]',
    dot: 'bg-[#65D6A0]',
    label: 'Normal',
  },
  resolved: {
    bg: 'bg-[#65D6A0]/15 border-[#65D6A0]/35',
    text: 'text-[#65D6A0]',
    dot: 'bg-[#65D6A0]',
    label: 'Resolved',
  },
  degraded: {
    bg: 'bg-[#F2B84B]/18 border-[#F2B84B]/40',
    text: 'text-[#F2B84B]',
    dot: 'bg-[#F2B84B]',
    label: 'Degraded',
  },
  warning: {
    bg: 'bg-[#F2B84B]/18 border-[#F2B84B]/40',
    text: 'text-[#F2B84B]',
    dot: 'bg-[#F2B84B]',
    label: 'Warning',
  },
  critical: {
    bg: 'bg-[#ED666C]/20 border-[#ED666C]/45',
    text: 'text-[#ED666C]',
    dot: 'bg-[#ED666C]',
    label: 'Critical',
  },
  offline: {
    bg: 'bg-[#777777]/20 border-[#777777]/40',
    text: 'text-[#B9B9B9]',
    dot: 'bg-[#777777]',
    label: 'Offline',
  },
  info: {
    bg: 'bg-[#6FB9E8]/18 border-[#6FB9E8]/40',
    text: 'text-[#6FB9E8]',
    dot: 'bg-[#6FB9E8]',
    label: 'Info',
  },
};

interface StatusBadgeProps {
  status: BadgeTone;
  labelOverride?: string;
  compact?: boolean;
}

export function StatusBadge({ status, labelOverride, compact = false }: StatusBadgeProps) {
  const tone = TONE_MAP[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border font-medium whitespace-nowrap ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${tone.bg} ${tone.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${tone.dot}`} />
      <span>{labelOverride ?? tone.label}</span>
    </span>
  );
}
