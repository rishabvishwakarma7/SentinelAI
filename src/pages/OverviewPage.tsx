import { useMemo } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  Info,
  Layers,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  AttackDistributionChart,
  DetectionActivityChart,
  KpiSparkline,
  ProtocolDistributionChart,
  SeverityDistributionChart,
  TopEntitiesBarList,
  TrafficTimelineChart,
} from '../components/charts/SocCharts.tsx';
import { SeverityIndicator, StatusText } from '../components/SeverityLabel.tsx';
import { NetworkTopologyCanvas } from '../components/topology/NetworkTopologyCanvas.tsx';
import type {
  MlServiceHealth,
  NavPageId,
  NetworkFlow,
  NetworkSensor,
  SecurityAlert,
} from '../types/sentinel.ts';
import {
  buildTopologySnapshot,
  computeAttackDistribution,
  computeDetectionActivityTimeline,
  computeKpiTrendPercent,
  computeProtocolDistribution,
  computeSeverityDistribution,
  computeThreatIntelSummary,
  computeTopDestinationPorts,
  computeTopSourceIps,
  computeTrafficTimeline,
} from '../utils/securityLogic.ts';

interface OverviewPageProps {
  flows: NetworkFlow[];
  alerts: SecurityAlert[];
  sensors: NetworkSensor[];
  realSensorCount: number;
  mlHealth: MlServiceHealth | null;
  onNavigate: (page: NavPageId, queryHint?: string) => void;
  onInvestigateAlert: (alert: SecurityAlert) => void;
}

export function OverviewPage({
  flows,
  alerts,
  sensors,
  realSensorCount,
  mlHealth,
  onNavigate,
  onInvestigateAlert,
}: OverviewPageProps) {
  const isDemoMode = realSensorCount === 0;

  const timeline = useMemo(() => computeTrafficTimeline(flows), [flows]);
  const detectionActivity = useMemo(
    () => computeDetectionActivityTimeline(alerts),
    [alerts]
  );
  const attackDist = useMemo(() => computeAttackDistribution(flows), [flows]);
  const protocolDist = useMemo(() => computeProtocolDistribution(flows), [flows]);
  const severityDist = useMemo(() => computeSeverityDistribution(alerts), [alerts]);
  const topSourceIps = useMemo(() => computeTopSourceIps(flows, 5), [flows]);
  const topDestPorts = useMemo(() => computeTopDestinationPorts(flows, 5), [flows]);
  const threatIntel = useMemo(
    () => computeThreatIntelSummary(flows, alerts),
    [flows, alerts]
  );
  const topologySnapshot = useMemo(
    () => buildTopologySnapshot(flows, alerts, sensors, isDemoMode),
    [flows, alerts, sensors, isDemoMode]
  );

  // Reconciled KPIs directly from flows, alerts, and sensors
  const totalFlows = flows.length;
  const totalThreats = flows.filter((f) => f.classification !== 'BENIGN').length;
  const criticalAlerts = alerts.filter(
    (a) => a.severity === 'critical' && a.status !== 'resolved'
  ).length;
  const openAlerts = alerts.filter((a) => a.status !== 'resolved').length;
  const uniqueSourcesCount = new Set(flows.map((f) => f.sourceIp)).size;
  const mitreCoverageCount = threatIntel.activeMitreTechniques.length;

  const flowSeries = timeline.map((p) => p.totalFlows);
  const threatSeries = timeline.map((p) => p.threatsDetected);
  const criticalSeries = detectionActivity.map((p) => p.critical + p.high);
  const flowTrend = computeKpiTrendPercent(flowSeries);
  const threatTrend = computeKpiTrendPercent(threatSeries);
  const recentEvents = alerts.slice(0, 6);

  return (
    <div className="space-y-6">
      {isDemoMode && (
        <div
          role="region"
          aria-label="Demo telemetry notice"
          className="soc-panel rounded-xl px-4 py-3 border-[#F59E0B]/30 bg-amber-500/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs text-amber-100 leading-relaxed">
              <span className="font-semibold text-amber-200">DEMO DATA ACTIVE:</span>{' '}
              0 physical or virtual sensors connected. Every KPI, topology link, and chart below is computed
              directly from deterministic evaluation fixtures ({totalFlows} flows, {alerts.length} alerts).
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('sensor-management')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full soc-btn-lime whitespace-nowrap shrink-0"
          >
            Connect Sensor
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Atmospheric ambient lighting stage behind KPI cards & main SOC command center */}
      <div className="soc-ambient-stage space-y-6">
        <div className="soc-ambient-glow" aria-hidden="true" />

        {/* 4 Primary SOC KPI Cards */}
        <section
          aria-label="Security Operations Key Metrics"
          className="relative z-10 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          <div className="soc-panel-lime soc-card-interactive rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-2 font-medium text-[#F1F5F9]">
                <span className="w-7 h-7 rounded-lg bg-[#BEF264]/14 border border-[#BEF264]/30 flex items-center justify-center">
                  <Activity className="w-3.5 h-3.5 text-[#BEF264]" aria-hidden="true" />
                </span>
                Total Network Flows
              </span>
              <span className="font-mono text-[10px] text-[#94A3B8]">
                {isDemoMode ? 'DEMO DATA' : 'LIVE'}
              </span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-2xl font-display font-bold tabular-nums text-[#F1F5F9]">
                  {totalFlows.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#BEF264] mt-0.5">
                  {flowTrend === null
                    ? 'Baseline window'
                    : `${flowTrend >= 0 ? '+' : ''}${flowTrend}% vs first half`}
                </div>
              </div>
              <KpiSparkline values={flowSeries} stroke="#BEF264" />
            </div>
          </div>

          <div className="soc-panel-violet soc-card-interactive rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-2 font-medium text-[#F1F5F9]">
                <span className="w-7 h-7 rounded-lg bg-[#818CF8]/18 border border-[#818CF8]/35 flex items-center justify-center">
                  <Target className="w-3.5 h-3.5 text-[#818CF8]" aria-hidden="true" />
                </span>
                Threats Detected
              </span>
              <span className="font-mono text-[10px] text-[#94A3B8]">
                {isDemoMode ? 'DEMO DATA' : 'LIVE'}
              </span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-2xl font-display font-bold tabular-nums text-indigo-200">
                  {totalThreats.toLocaleString()}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-300 mt-0.5">
                  {threatTrend === null
                    ? 'Across 7 malicious classes + Anomaly'
                    : `${threatTrend >= 0 ? '+' : ''}${threatTrend}% threat shift`}
                </div>
              </div>
              <KpiSparkline values={threatSeries} stroke="#818CF8" />
            </div>
          </div>

          <div className="soc-panel-danger soc-card-interactive rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-2 font-medium text-[#F1F5F9]">
                <span className="w-7 h-7 rounded-lg bg-[#F87171]/16 border border-[#F87171]/35 flex items-center justify-center">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#F87171]" aria-hidden="true" />
                </span>
                Critical Alerts
              </span>
              <span className="font-mono text-[10px] text-[#F87171] font-semibold">
                {isDemoMode ? 'DEMO DATA' : 'ACTIVE'}
              </span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-2xl font-display font-bold tabular-nums text-red-200">
                  {criticalAlerts}
                </div>
                <div className="text-[11px] text-[#94A3B8] mt-0.5 whitespace-nowrap">
                  Unresolved critical
                </div>
              </div>
              <KpiSparkline values={criticalSeries} stroke="#F87171" />
            </div>
          </div>

          <div className="soc-panel-success soc-card-interactive rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-2 font-medium text-[#F1F5F9]">
                <span className="w-7 h-7 rounded-lg bg-[#34D399]/16 border border-[#34D399]/32 flex items-center justify-center">
                  <Radio className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                </span>
                Active Network Sensors
              </span>
              <span className="font-mono text-[10px] text-[#34D399] font-semibold">PASSIVE</span>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div>
                <div className="text-2xl font-display font-bold tabular-nums text-[#F1F5F9]">
                  {realSensorCount}
                </div>
                <div className="text-[11px] text-[#94A3B8] mt-0.5 whitespace-nowrap">
                  {realSensorCount === 0
                    ? `${sensors.length} templates · Auto-block OFF`
                    : 'Live telemetry active'}
                </div>
              </div>
              <span className="text-[11px] font-mono text-slate-300 whitespace-nowrap">
                {mlHealth?.connected ? 'ML Ready' : 'ML Offline'}
              </span>
            </div>
          </div>
        </section>

        {/* Command Posture Trio */}
        <section aria-label="Command Posture Summary" className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="soc-panel-lime soc-card-interactive rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ECFCCB]">
                <Layers className="w-3.5 h-3.5 text-[#BEF264] shrink-0" aria-hidden="true" />
                Unify Telemetry
              </div>
              <p className="text-xs text-slate-300 leading-snug">
                {uniqueSourcesCount} active source IP(s) across {protocolDist.length} protocols correlated into {topologySnapshot.nodes.length} topology nodes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pcap-analyzer')}
              className="px-3 py-1.5 text-[11px] font-medium rounded-lg border border-[#BEF264]/30 bg-[#BEF264]/12 text-[#ECFCCB] hover:bg-[#BEF264]/20 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              PCAP Forensics
            </button>
          </div>

          <div className="soc-panel-violet soc-card-interactive rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-100">
                <TrendingUp className="w-3.5 h-3.5 text-[#818CF8] shrink-0" aria-hidden="true" />
                Surface Real Threats
              </div>
              <p className="text-xs text-slate-300 leading-snug">
                {openAlerts} unresolved alert(s) mapped across {mitreCoverageCount} active MITRE ATT&amp;CK technique(s).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('security-alerts')}
              className="px-3 py-1.5 text-[11px] font-medium rounded-lg border border-[#818CF8]/35 bg-[#818CF8]/18 text-indigo-100 hover:bg-[#818CF8]/28 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Review Queue
            </button>
          </div>

          <div className="soc-panel soc-card-interactive rounded-xl p-4 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F1F5F9]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" aria-hidden="true" />
                Act with Grounded Confidence
              </div>
              <p className="text-xs text-slate-300 leading-snug">
                Passive visibility enforced · AI Analyst separates verified telemetry from hypotheses.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('ai-analyst')}
              className="px-3 py-1.5 text-[11px] font-medium rounded-lg border border-white/15 bg-slate-800/50 text-[#F1F5F9] hover:bg-slate-800/80 transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              AI Analyst
            </button>
          </div>
        </section>

        {/* Main Command Center Split: Interactive Topology (left) + Threat Intel & Activity Feed (right) */}
        <div className="relative z-10 grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-8">
            <NetworkTopologyCanvas
              snapshot={topologySnapshot}
              alerts={alerts}
              compact
              onInspectAlert={onInvestigateAlert}
              onViewAllTopology={() => onNavigate('network-topology')}
            />
          </div>

          <aside className="xl:col-span-4 flex flex-col gap-5">
            {/* Threat Intelligence Summary */}
            <section className="soc-panel-violet rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Threat Intelligence Summary
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('threat-intelligence')}
                  className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
                >
                  View All
                </button>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8] border-b border-white/[0.08] pb-1.5">
                  <span>Top Attacking Source</span>
                  <span className="font-mono font-semibold text-[#F87171]">
                    {threatIntel.topAttackingIps[0]?.ip ?? 'None'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8] border-b border-white/[0.08] pb-1.5">
                  <span>Most Targeted Host</span>
                  <span className="font-mono font-semibold text-[#BEF264]">
                    {threatIntel.mostTargetedHosts[0]?.ip ?? 'None'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#94A3B8]">
                  Active MITRE ATT&amp;CK Correlations
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {threatIntel.activeMitreTechniques.slice(0, 4).map((tech) => (
                    <button
                      key={tech.techniqueId}
                      type="button"
                      onClick={() => onNavigate('security-alerts', tech.techniqueId)}
                      className="text-left rounded-lg soc-subpanel hover:border-[#818CF8]/55 hover:bg-slate-800/65 p-2.5 transition-all duration-150"
                    >
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-[#818CF8] font-semibold">{tech.techniqueId}</span>
                        <span className="text-[#94A3B8] tabular-nums">{tech.alertCount}</span>
                      </div>
                      <div className="text-[11px] text-slate-200 truncate mt-0.5">{tech.name}</div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Security Activity Stream */}
            <section className="soc-panel rounded-xl p-4 space-y-3 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                  Security Activity Stream
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('security-alerts')}
                  className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
                >
                  Alert Queue
                </button>
              </div>

              <div className="divide-y divide-white/[0.07] flex-1 overflow-y-auto max-h-[285px]">
                {recentEvents.map((alert) => (
                  <div
                    key={alert.id}
                    className="py-2.5 px-1.5 -mx-1.5 rounded-md hover:bg-slate-800/45 transition-colors duration-150 first:pt-1.5 last:pb-1.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SeverityIndicator severity={alert.severity} />
                      <span className="font-mono text-[10px] text-[#94A3B8] tabular-nums">
                        {alert.createdAt.slice(11, 19)} UTC
                      </span>
                    </div>
                    <div className="text-xs font-medium text-[#F1F5F9] leading-snug">
                      {alert.title}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-[#94A3B8] truncate">
                        {alert.sourceIp} → {alert.destinationIp}:{alert.destinationPort}
                      </span>
                      <button
                        type="button"
                        onClick={() => onInvestigateAlert(alert)}
                        className="inline-flex items-center gap-1 font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors shrink-0"
                      >
                        <Bot className="w-3 h-3" aria-hidden="true" />
                        Analyze
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>

      {/* Analytics Row 1: Traffic Timeline + Attack Classification + Protocol Gauges */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-5 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Network Traffic Over Time
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {totalFlows} flows bucketed across 24h ({isDemoMode ? 'DEMO DATA' : 'Live'})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('live-monitoring')}
              className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
            >
              Live Monitor
            </button>
          </div>
          <TrafficTimelineChart data={timeline} isDemo={isDemoMode} />
        </section>

        <section className="xl:col-span-4 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Attack Classification Distribution
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                8-class ML taxonomy ({isDemoMode ? 'DEMO DATA' : 'Observed'})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('threat-detection')}
              className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
            >
              Explore Flows
            </button>
          </div>
          <AttackDistributionChart
            items={attackDist}
            onSelectCategory={() => onNavigate('threat-detection')}
          />
        </section>

        <section className="xl:col-span-3 soc-panel rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Protocol Distribution
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Share across {totalFlows} observed flows
            </p>
          </div>
          <ProtocolDistributionChart items={protocolDist} />
        </section>
      </div>

      {/* Analytics Row 2: Severity (5 levels) + Top Source IPs + Top Destination Ports */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-4 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Severity Distribution
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Breakdown across {alerts.length} recorded alert(s)
              </p>
            </div>
            <span className="font-mono text-[10px] text-[#94A3B8]">
              {isDemoMode ? 'DEMO DATA' : 'LIVE'}
            </span>
          </div>
          <SeverityDistributionChart items={severityDist} />

          <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between text-xs gap-2">
            <span className="text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#BEF264] shrink-0" aria-hidden="true" />
              Python ML Service
            </span>
            <span className={mlHealth?.connected ? 'text-[#34D399] font-semibold' : 'text-[#F59E0B] font-semibold'}>
              {mlHealth?.connected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
        </section>

        <section className="xl:col-span-4 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Top Source IPs
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Ranked by threat activity &amp; flow volume
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('threat-intelligence')}
              className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
            >
              Threat Intel
            </button>
          </div>
          <TopEntitiesBarList items={topSourceIps} accent="purple" />
        </section>

        <section className="xl:col-span-4 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Top Destination Ports
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Targeted services across perimeter &amp; DMZ
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('threat-detection')}
              className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
            >
              Inspect Flows
            </button>
          </div>
          <TopEntitiesBarList items={topDestPorts} accent="cyan" />
        </section>
      </div>

      {/* Bottom Row: Detection Activity Trends + Sensor Health Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-6 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Detection Activity Trends
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Hourly alert intensity across all 5 severity tiers ({isDemoMode ? 'DEMO DATA' : 'Live'})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('security-alerts')}
              className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
            >
              Inspect Queue
            </button>
          </div>
          <DetectionActivityChart data={detectionActivity} isDemo={isDemoMode} />
        </section>

        <section className="xl:col-span-6 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Sensor Health &amp; Telemetry Posture
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {realSensorCount === 0
                  ? 'Showing demo probe templates · 0 real sensors connected'
                  : `${realSensorCount} active sensor(s) streaming`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sensor-management')}
              className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors whitespace-nowrap"
            >
              Manage Sensors
            </button>
          </div>

          <div className="soc-table-shell overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                  <th className="py-2.5 px-3.5">Sensor</th>
                  <th className="py-2.5 px-3.5">Interface</th>
                  <th className="py-2.5 px-3.5">Location</th>
                  <th className="py-2.5 px-3.5 text-right">Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07] text-xs">
                {sensors.map((sensor) => (
                  <tr key={sensor.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                    <td className="py-2.5 px-3.5 font-medium text-[#F1F5F9] whitespace-nowrap">
                      {sensor.name}
                    </td>
                    <td className="py-2.5 px-3.5 font-mono text-slate-300 whitespace-nowrap">
                      {sensor.interfaceName}
                    </td>
                    <td className="py-2.5 px-3.5 text-[#94A3B8] whitespace-nowrap">
                      {sensor.location}
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <StatusText status={sensor.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
