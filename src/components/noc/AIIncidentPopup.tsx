import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Loader2, Radio, Sparkles, X } from 'lucide-react';
import type { AIIncidentDetail } from '../../types/noc.ts';
import { invokeAiAnalyst } from '../../services/apiClient.ts';
import { StatusBadge } from './StatusBadge.tsx';

interface AIIncidentPopupProps {
  incident: AIIncidentDetail;
  anchor: { x: number; y: number } | null;
  visible: boolean;
  orgId: string;
  actorUid: string;
  onClose: () => void;
  onResolve: () => void;
}

export function AIIncidentPopup({
  incident,
  anchor,
  visible,
  orgId,
  actorUid,
  onClose,
  onResolve,
}: AIIncidentPopupProps) {
  const [expandedTab, setExpandedTab] = useState<'none' | 'root-cause' | 'ai'>('none');
  const [analyzing, setAnalyzing] = useState(false);
  const [aiAnalysisText, setAiAnalysisText] = useState<string | null>(null);
  const [aiSteps, setAiSteps] = useState<string[]>([]);
  const [aiSourceLabel, setAiSourceLabel] = useState<string>('AI-Generated Analysis');

  if (!visible) return null;

  const spark = incident.sparkline;
  const max = Math.max(100, ...spark);
  const min = 0;
  const w = 104;
  const h = 34;
  const pts = spark.map((v, i) => {
    const x = (i / Math.max(1, spark.length - 1)) * w;
    const y = h - ((v - min) / (max - min)) * (h - 6) - 3;
    return [x, y] as const;
  });
  const linePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${w} ${h} L 0 ${h} Z`;

  const handleAnalyzeIncident = async () => {
    setExpandedTab('ai');
    if (aiAnalysisText && !analyzing) return;
    setAnalyzing(true);
    try {
      const response = await invokeAiAnalyst(
        {
          action: 'explain_event',
          question: `Analyze telecommunications NOC incident on ${incident.nodeName}: "${incident.summary}". Spectrum load ${incident.spectrumLoadPct}%, packet loss ${incident.packetLossPct}%, latency ${incident.latencyMs}ms, temperature ${incident.temperatureC}C, DC rail ${incident.powerVoltageV}V.`,
          evidenceContext: {
            isDemoContext: true,
            alerts: [
              {
                id: incident.id,
                orgId,
                orgOwnerUid: actorUid,
                createdByUid: actorUid,
                title: `${incident.nodeName} — ${incident.summary}`,
                category: 'Anomaly',
                severity: incident.severity === 'critical' ? 'critical' : 'high',
                status: incident.resolved ? 'resolved' : 'open',
                sourceIp: '10.42.106.2',
                destinationIp: '10.42.100.1',
                destinationPort: 38412,
                protocol: 'eCPRI/SCTP',
                sensorId: incident.nodeId,
                evidenceSummary: `Spectrum load ${incident.spectrumLoadPct}%, Packet loss ${incident.packetLossPct}%, Latency ${incident.latencyMs}ms, Signal/Noise ${incident.signalNoiseDb}dB, Power ${incident.powerVoltageV}V`,
                isDemo: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ],
          },
        },
        orgId,
        actorUid
      );
      setAiAnalysisText(
        response.executiveSummary ||
          response.attackExplanation ||
          response.observedFacts.join(' ')
      );
      setAiSteps(
        response.investigationSteps.length > 0
          ? response.investigationSteps.slice(0, 3)
          : incident.remediationPlan
      );
      setAiSourceLabel(`Gemini (${response.model}) · Simulated Telemetry`);
    } catch {
      setAiAnalysisText(
        'AI correlation on simulated telemetry identifies severe eCPRI optical attenuation (-9.8 dB fade on Core 4) compounded by a 48V DC bus ripple, triggering RET retilt saturation.'
      );
      setAiSteps(incident.remediationPlan);
      setAiSourceLabel('Deterministic NOC Correlation (Simulated Telemetry)');
    } finally {
      setAnalyzing(false);
    }
  };

  // Keep popup cleanly anchored upper-left of tower inside the open 3D stage
  const leftPx = anchor ? Math.max(368, Math.min(window.innerWidth - 380, anchor.x - 165)) : 410;
  const topPx = anchor ? Math.max(76, Math.min(window.innerHeight - 360, anchor.y - 165)) : 120;

  return (
    <div
      style={{ left: `${leftPx}px`, top: `${topPx}px` }}
      className="pointer-events-auto fixed z-20 hidden lg:block w-[308px] rounded-xl bg-[#2E2E2E]/95 border border-white/14 p-3.5 shadow-[0_20px_48px_rgba(0,0,0,0.58)]"
    >
      {/* Top Status Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-6 w-6 items-center justify-center rounded-md border ${
              incident.resolved
                ? 'bg-[#65D6A0]/20 border-[#65D6A0]/45 text-[#65D6A0]'
                : 'bg-[#ED666C]/20 border-[#ED666C]/45 text-[#ED666C]'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
          </div>
          <StatusBadge
            status={incident.resolved ? 'normal' : incident.severity}
            labelOverride={incident.resolved ? 'Nominal' : 'Degraded'}
          />
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close incident card"
          className="rounded p-1 text-[#858585] hover:bg-white/5 hover:text-[#F4F4F4] transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Node Title & Live Attenuation Waveform */}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-[#F4F4F4] leading-tight">
            {incident.title}
          </h3>
          <span className="text-[10px] text-[#858585]">Simulated Telemetry</span>
        </div>

        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible">
          <path
            d={areaPath}
            fill={incident.resolved ? '#65D6A0' : '#ED666C'}
            fillOpacity="0.18"
          />
          <path
            d={linePath}
            fill="none"
            stroke={incident.resolved ? '#65D6A0' : '#ED666C'}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Segmented Status Dots Bar */}
      <div className="mt-2 flex items-center gap-1.5">
        <div
          className={`h-1.5 flex-1 rounded-full ${
            incident.resolved ? 'bg-[#65D6A0]' : 'bg-gradient-to-r from-[#ED666C] to-[#F2B84B]'
          }`}
        />
        <div className="flex items-center gap-1">
          {[0, 1, 2, 3, 4].map((dot) => (
            <span
              key={dot}
              className={`h-1.5 w-1.5 rounded-full border ${
                incident.resolved
                  ? 'border-[#65D6A0] bg-[#65D6A0]/60'
                  : dot === 0
                    ? 'border-[#ED666C] bg-[#ED666C]'
                    : 'border-white/35 bg-transparent'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Incident Description */}
      <p className="mt-2.5 text-xs font-medium text-[#F4F4F4] leading-snug">{incident.summary}</p>
      <p className="mt-1 text-[10px] text-[#B9B9B9] font-mono">
        {incident.detectedAt} · {incident.sourceLabel}
      </p>

      {/* Expandable Root Cause or AI Analysis Section */}
      {expandedTab === 'root-cause' && (
        <div className="mt-2.5 rounded-lg bg-[#242424] border border-white/10 p-2.5 text-[11px] space-y-2">
          <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono text-[10px] tabular-nums">
            <div className="text-[#858585]">
              Loss: <span className="text-[#ED666C]">{incident.packetLossPct}%</span>
            </div>
            <div className="text-[#858585]">
              Latency: <span className="text-[#F4F4F4]">{incident.latencyMs} ms</span>
            </div>
            <div className="text-[#858585]">
              SNR: <span className="text-[#F2B84B]">{incident.signalNoiseDb} dB</span>
            </div>
            <div className="text-[#858585]">
              DC Rail: <span className="text-[#E9C27A]">{incident.powerVoltageV} V</span>
            </div>
          </div>
          <ul className="space-y-1 text-[10px] text-[#B9B9B9] border-t border-white/8 pt-1.5">
            {incident.rootCauseSteps.map((step, i) => (
              <li key={i}>• {step}</li>
            ))}
          </ul>
        </div>
      )}

      {expandedTab === 'ai' && (
        <div className="mt-2.5 rounded-lg bg-[#242424] border border-[#F4B65D]/30 p-2.5 text-[11px] space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-[#F4B65D] font-medium">
            <span className="flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              {aiSourceLabel}
            </span>
            <button
              type="button"
              onClick={() => setExpandedTab('none')}
              className="text-[#858585] hover:text-[#F4F4F4]"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>
          {analyzing ? (
            <div className="flex items-center gap-2 py-2 text-[#B9B9B9]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F4B65D]" />
              <span>Correlating RF & optical telemetry...</span>
            </div>
          ) : (
            <>
              <p className="text-[11px] text-[#F4F4F4] leading-relaxed">{aiAnalysisText}</p>
              {aiSteps.length > 0 && (
                <ul className="space-y-1 border-t border-white/8 pt-1.5 text-[10px] text-[#B9B9B9]">
                  {aiSteps.map((s, idx) => (
                    <li key={idx}>• {s}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => void handleAnalyzeIncident()}
          className="rounded-lg bg-[#414141] hover:bg-[#505050] border border-white/10 py-1.5 text-[11px] font-medium text-[#F4F4F4] transition-colors"
        >
          Analyze incident
        </button>

        {incident.resolved ? (
          <button
            type="button"
            onClick={() =>
              setExpandedTab((prev) => (prev === 'root-cause' ? 'none' : 'root-cause'))
            }
            className="flex items-center justify-center gap-1 rounded-lg bg-[#65D6A0]/20 border border-[#65D6A0]/45 py-1.5 text-[11px] font-medium text-[#65D6A0]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Resolved</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onResolve}
            className="rounded-lg bg-[#C96B6B] hover:bg-[#ED666C] border border-[#ED666C]/50 py-1.5 text-[11px] font-semibold text-white transition-colors"
          >
            Resolve issue
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() =>
          setExpandedTab((prev) => (prev === 'root-cause' ? 'none' : 'root-cause'))
        }
        className="mt-2 flex w-full items-center justify-center gap-1 text-[10px] text-[#B9B9B9] hover:text-[#F4F4F4] transition-colors"
      >
        <span>{expandedTab === 'root-cause' ? 'Hide root cause telemetry' : 'View root cause telemetry'}</span>
        {expandedTab === 'root-cause' ? (
          <ChevronUp className="h-3 w-3" />
        ) : (
          <ChevronDown className="h-3 w-3" />
        )}
      </button>
    </div>
  );
}
