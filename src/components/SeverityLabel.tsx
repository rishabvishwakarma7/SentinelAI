import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Radio,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import type {
  AlertStatus,
  IncidentStatus,
  LiveConnectionState,
  SensorStatus,
  SeverityLevel,
} from '../types/sentinel.ts';

export function SeverityIndicator({ severity }: { severity: SeverityLevel }) {
  switch (severity) {
    case 'critical':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400 whitespace-nowrap">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Critical
        </span>
      );
    case 'high':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          High
        </span>
      );
    case 'medium':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Medium
        </span>
      );
    case 'low':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300 whitespace-nowrap">
          <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Low
        </span>
      );
    case 'informational':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
          <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Info
        </span>
      );
  }
}

export function StatusText({ status }: { status: AlertStatus | IncidentStatus | SensorStatus }) {
  const labelMap: Record<string, { label: string; colorClass: string }> = {
    open: { label: 'Open', colorClass: 'text-red-400' },
    acknowledged: { label: 'Acknowledged', colorClass: 'text-amber-300' },
    investigating: { label: 'Investigating', colorClass: 'text-indigo-300' },
    triage: { label: 'Triage', colorClass: 'text-violet-300' },
    contained: { label: 'Contained', colorClass: 'text-[#BEF264]' },
    resolved: { label: 'Resolved', colorClass: 'text-emerald-300' },
    closed: { label: 'Closed', colorClass: 'text-slate-400' },
    connected: { label: 'Connected', colorClass: 'text-emerald-300' },
    pending: { label: 'Pending Registration', colorClass: 'text-amber-300' },
    disconnected: { label: 'Disconnected', colorClass: 'text-slate-400' },
    degraded: { label: 'Degraded', colorClass: 'text-orange-400' },
  };
  const cfg = labelMap[status] ?? { label: status, colorClass: 'text-slate-300' };
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${cfg.colorClass}`}>
      {status === 'resolved' || status === 'connected' ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : null}
      {cfg.label}
    </span>
  );
}

export function LiveConnectionStateLabel({ state }: { state: LiveConnectionState }) {
  switch (state) {
    case 'Connected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 whitespace-nowrap">
          <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Connected
        </span>
      );
    case 'Connecting':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D9F99D] whitespace-nowrap">
          <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" aria-hidden="true" />
          Connecting
        </span>
      );
    case 'Error':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Error
        </span>
      );
    case 'Disconnected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 whitespace-nowrap">
          <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Disconnected
        </span>
      );
  }
}
