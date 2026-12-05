import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  Radio,
  Search,
} from 'lucide-react';
import { LiveConnectionStateLabel, SeverityIndicator } from '../components/SeverityLabel.tsx';
import type { LiveTransportMode } from '../services/wsClient.ts';
import type {
  LiveConnectionState,
  NavPageId,
  NetworkFlow,
  NetworkSensor,
  SeverityLevel,
} from '../types/sentinel.ts';
import { formatBytes } from '../utils/pcapValidator.ts';
import {
  deriveFlowSeverity,
  filterFlows,
  formatBytesCompact,
} from '../utils/securityLogic.ts';

interface LiveMonitoringPageProps {
  wsConnected: boolean;
  wsTransport?: LiveTransportMode;
  liveSensors: NetworkSensor[];
  liveFlows: NetworkFlow[];
  demoFlows: NetworkFlow[];
  onNavigate: (page: NavPageId) => void;
}

export function LiveMonitoringPage({
  wsConnected,
  wsTransport = 'offline',
  liveSensors,
  liveFlows,
  demoFlows,
  onNavigate,
}: LiveMonitoringPageProps) {
  const [showDemoPreview, setShowDemoPreview] = useState(false);
  const [paused, setPaused] = useState(false);
  const [frozenLiveFlows, setFrozenLiveFlows] = useState<NetworkFlow[]>([]);
  const [search, setSearch] = useState('');
  const [protocolFilter, setProtocolFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<SeverityLevel | 'ALL'>('ALL');

  useEffect(() => {
    if (!paused) {
      setFrozenLiveFlows(liveFlows);
    }
  }, [liveFlows, paused]);

  const connectionState: LiveConnectionState =
    wsConnected && liveSensors.length > 0
      ? 'Connected'
      : wsConnected
        ? 'Disconnected'
        : 'Connecting';

  const displayedLiveFlows = paused ? frozenLiveFlows : liveFlows;
  const bufferedCount = paused ? Math.max(0, liveFlows.length - frozenLiveFlows.length) : 0;

  const activeStreamSource =
    liveSensors.length > 0 ? displayedLiveFlows : showDemoPreview ? demoFlows : [];
  const isShowingDemo = liveSensors.length === 0 && showDemoPreview;

  const filteredStream = filterFlows(activeStreamSource, {
    search,
    category: 'ALL',
    protocol: protocolFilter,
  }).filter((flow) => {
    if (severityFilter === 'ALL') return true;
    const sev = flow.severity ?? deriveFlowSeverity(flow.classification);
    return sev === severityFilter;
  });

  const telemetryTotals = useMemo(() => {
    const inbound = activeStreamSource.reduce((acc, f) => acc + f.bytesReceived, 0);
    const outbound = activeStreamSource.reduce((acc, f) => acc + f.bytesSent, 0);
    const packets = activeStreamSource.reduce((acc, f) => acc + f.packetCount, 0);
    return { inbound, outbound, packets };
  }, [activeStreamSource]);

  return (
    <div className="space-y-6">
      {/* Live Stream Control Header */}
      <div className="soc-panel rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Real-Time Sensor Telemetry Channel
            </h2>
            <LiveConnectionStateLabel state={connectionState} />
          </div>
          <p className="text-xs text-slate-400">
            Telemetry Broker:{' '}
            {wsConnected
              ? wsTransport === 'sse'
                ? 'Connected (HTTPS Stream /api/stream)'
                : 'Connected (/ws)'
              : 'Connecting...'} · Active Sensors:{' '}
            <span className="font-mono tabular-nums text-slate-100 font-semibold">{liveSensors.length}</span> ·
            Passive observation only (no auto-blocking).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            disabled={liveSensors.length === 0 && !showDemoPreview}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            {paused ? (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                Resume Stream{bufferedCount > 0 ? ` (${bufferedCount} buffered)` : ''}
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                Pause Stream
              </>
            )}
          </button>

          {liveSensors.length === 0 && (
            <button
              type="button"
              onClick={() => setShowDemoPreview((prev) => !prev)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white transition-colors whitespace-nowrap"
            >
              {showDemoPreview ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                  Hide Demo Preview
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  Preview Demo Layout
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('sensor-management')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full soc-btn-lime transition-all whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            Register Sensor
          </button>
        </div>
      </div>

      {/* Bandwidth & Flow Telemetry Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="soc-panel-lime soc-card-interactive rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Inbound Traffic Observed</span>
            <ArrowDownLeft className="w-4 h-4 text-[#BEF264]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-xl font-display font-semibold tabular-nums text-[#F1F5F9]">
            {activeStreamSource.length > 0 ? formatBytesCompact(telemetryTotals.inbound) : 'Unavailable'}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            {isShowingDemo
              ? 'DEMO DATA Preview Window'
              : liveSensors.length === 0
                ? 'No live sensor attached'
                : 'Aggregated from connected probes'}
          </div>
        </div>

        <div className="soc-panel-violet soc-card-interactive rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Outbound Traffic Observed</span>
            <ArrowUpRight className="w-4 h-4 text-[#818CF8]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-xl font-display font-semibold tabular-nums text-[#F1F5F9]">
            {activeStreamSource.length > 0 ? formatBytesCompact(telemetryTotals.outbound) : 'Unavailable'}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            {isShowingDemo
              ? 'DEMO DATA Preview Window'
              : liveSensors.length === 0
                ? 'No live sensor attached'
                : 'Egress bytes reported'}
          </div>
        </div>

        <div className="soc-panel-success soc-card-interactive rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Live Packets / Flows</span>
            <Activity className="w-4 h-4 text-[#34D399]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-xl font-display font-semibold tabular-nums text-[#F1F5F9]">
            {activeStreamSource.length > 0
              ? `${telemetryTotals.packets.toLocaleString()} pkts (${activeStreamSource.length} flows)`
              : '0 / Disconnected'}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            {isShowingDemo ? 'DEMO DATA Preview' : 'Live buffer limit: 200 recent flows'}
          </div>
        </div>
      </section>

      {liveSensors.length === 0 && !showDemoPreview && (
        <div className="soc-panel rounded-xl p-8 md:p-10 space-y-5">
          <div className="text-center space-y-2.5">
            <Activity className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
            <h3 className="font-display text-base font-semibold text-slate-100">
              Monitoring Unavailable — No Sensor Connected
            </h3>
            <p className="text-xs text-slate-400 max-w-2xl mx-auto leading-relaxed">
              SentinelAI never fabricates live network telemetry or packet captures when 0 sensors are
              connected. Attach a passive Zeek/SPAN collector probe via{' '}
              <code className="text-[#D9F99D] font-semibold">POST /api/sensors/ingest</code>, or upload an offline capture
              in the PCAP Analyzer.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('sensor-management')}
              className="px-4 py-2 text-xs font-semibold rounded-full soc-btn-lime transition-all whitespace-nowrap"
            >
              Configure Sensor
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pcap-analyzer')}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white transition-colors whitespace-nowrap"
            >
              Open PCAP Analyzer
            </button>
            <button
              type="button"
              onClick={() => setShowDemoPreview(true)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-indigo-400/35 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap"
            >
              Inspect Demo Flow Layout
            </button>
          </div>
        </div>
      )}

      {liveSensors.length > 0 && (
        <section className="soc-panel rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Connected Live Sensors ({liveSensors.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {liveSensors.map((s) => (
              <div key={s.id} className="soc-subpanel border-[#BEF264]/25 rounded-md p-4 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-100">{s.name}</span>
                  <span className="text-emerald-300 font-semibold">LIVE</span>
                </div>
                <div className="text-xs font-mono text-slate-300">
                  {s.interfaceName} · {s.location}
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Heartbeat: {s.lastHeartbeat ?? s.updatedAt}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(liveSensors.length > 0 || showDemoPreview) && (
        <section
          className={`soc-panel rounded-xl p-5 space-y-4 ${
            isShowingDemo ? 'border-amber-400/35' : ''
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-100">
                {isShowingDemo ? 'Demo Flow Stream Layout Preview' : 'Live Network Traffic Event Stream'}
              </h3>
              <p className={`text-xs mt-0.5 ${isShowingDemo ? 'text-amber-300' : 'text-slate-400'}`}>
                {isShowingDemo
                  ? 'DEMO DATA — Static evaluation flows shown strictly for layout preview (0 real sensors connected).'
                  : paused
                    ? `Stream paused for inspection (${bufferedCount} incoming flow batch item(s) buffered)`
                    : 'Streaming real-time flow events received via /api/sensors/ingest'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
                <input
                  type="text"
                  aria-label="Filter stream by IP or port"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter IP, port, sensor..."
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
                />
              </div>
              <select
                aria-label="Filter stream by protocol"
                value={protocolFilter}
                onChange={(e) => setProtocolFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
              >
                <option value="ALL">All Protocols</option>
                <option value="TCP">TCP</option>
                <option value="UDP">UDP</option>
                <option value="HTTP">HTTP</option>
                <option value="TLS">TLS</option>
                <option value="ICMP">ICMP</option>
              </select>
              <select
                aria-label="Filter stream by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value as SeverityLevel | 'ALL')}
                className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
              >
                <option value="ALL">All Severities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="informational">Informational</option>
              </select>
            </div>
          </div>

          {filteredStream.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#94A3B8] soc-subpanel rounded-md">
              {liveSensors.length > 0 && displayedLiveFlows.length === 0
                ? 'Sensor heartbeat connected. Waiting for network flow batches from collector...'
                : 'No network traffic events match the current filter criteria.'}
            </div>
          ) : (
            <div className="soc-table-shell overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                    <th className="py-2.5 px-3.5">Timestamp</th>
                    <th className="py-2.5 px-3">Source IP</th>
                    <th className="py-2.5 px-3">Destination IP</th>
                    <th className="py-2.5 px-3">Protocol &amp; Port</th>
                    <th className="py-2.5 px-3 text-right">Volume</th>
                    <th className="py-2.5 px-3">Detection Status</th>
                    <th className="py-2.5 px-3">Severity</th>
                    <th className="py-2.5 px-3.5 text-right">Origin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07] text-xs font-mono tabular-nums">
                  {filteredStream.map((flow) => {
                    const severity = flow.severity ?? deriveFlowSeverity(flow.classification);
                    return (
                      <tr key={flow.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                        <td className="py-2.5 px-3.5 text-[#94A3B8] whitespace-nowrap">
                          {flow.timestamp.replace('T', ' ').replace('Z', '')}
                        </td>
                        <td className="py-2.5 px-3 text-[#F1F5F9] whitespace-nowrap">
                          {flow.sourceIp}:{flow.sourcePort}
                        </td>
                        <td className="py-2.5 px-3 text-[#F1F5F9] whitespace-nowrap">
                          {flow.destinationIp}:{flow.destinationPort}
                        </td>
                        <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                          {flow.protocol} / {flow.destinationPort}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300 whitespace-nowrap">
                          {flow.packetCount} pkts · {formatBytes(flow.bytesSent + flow.bytesReceived)}
                        </td>
                        <td className="py-2.5 px-3 font-sans font-medium text-[#BEF264] whitespace-nowrap">
                          {flow.classification === 'BENIGN' ? 'Benign' : `Detected: ${flow.classification}`}
                        </td>
                        <td className="py-2.5 px-3 font-sans whitespace-nowrap">
                          <SeverityIndicator severity={severity} />
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-sans whitespace-nowrap font-medium">
                          <span className={flow.isDemo ? 'text-[#F59E0B]' : 'text-[#34D399]'}>
                            {flow.isDemo ? 'DEMO DATA' : 'LIVE'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
