import {
  Activity,
  AlertTriangle,
  Bot,
  Cpu,
  Globe,
  Laptop,
  Network,
  Router,
  Server,
  ShieldAlert,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  NetworkConnection,
  NetworkNode,
  SecurityAlert,
  TopologyRiskState,
  TopologySnapshot,
} from '../../types/sentinel.ts';
import { formatBytesCompact } from '../../utils/securityLogic.ts';

interface NetworkTopologyCanvasProps {
  snapshot: TopologySnapshot;
  alerts: SecurityAlert[];
  compact?: boolean;
  onInspectAlert?: (alert: SecurityAlert) => void;
  onViewAllTopology?: () => void;
}

const RISK_STROKE: Record<TopologyRiskState, string> = {
  normal: '#BEF264',
  suspicious: '#A78BFA',
  high: '#FB923C',
  critical: '#F87171',
  disconnected: '#64748B',
};

const RISK_LABEL: Record<TopologyRiskState, string> = {
  normal: 'Normal',
  suspicious: 'Suspicious',
  high: 'High Risk',
  critical: 'Critical',
  disconnected: 'Disconnected',
};

const RISK_TEXT_CLASS: Record<TopologyRiskState, string> = {
  normal: 'text-[#D9F99D]',
  suspicious: 'text-violet-300',
  high: 'text-orange-300',
  critical: 'text-red-400',
  disconnected: 'text-slate-400',
};

function renderNodeIcon(type: NetworkNode['deviceType'], stroke: string) {
  const props = { className: 'w-4 h-4', style: { color: stroke }, 'aria-hidden': true as const };
  switch (type) {
    case 'gateway':
      return <ShieldCheck {...props} />;
    case 'router':
      return <Router {...props} />;
    case 'server':
      return <Server {...props} />;
    case 'workstation':
      return <Laptop {...props} />;
    case 'device':
      return <Cpu {...props} />;
    case 'subnet':
      return <Network {...props} />;
    case 'attacker':
      return <ShieldAlert {...props} />;
    case 'suspicious':
      return <AlertTriangle {...props} />;
    case 'external':
      return <Globe {...props} />;
  }
}

export function NetworkTopologyCanvas({
  snapshot,
  alerts,
  compact = false,
  onInspectAlert,
  onViewAllTopology,
}: NetworkTopologyCanvasProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'threats'>('all');
  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    snapshot.nodes.find((n) => n.riskState === 'critical')?.id ?? null
  );
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);

  const nodeById = useMemo(
    () => new Map(snapshot.nodes.map((n) => [n.id, n])),
    [snapshot.nodes]
  );

  const visibleConnections = useMemo(() => {
    if (filterMode === 'threats') {
      return snapshot.connections.filter((c) => c.classification !== 'BENIGN');
    }
    return snapshot.connections;
  }, [snapshot.connections, filterMode]);

  const visibleNodeIds = useMemo(() => {
    if (filterMode === 'all') return new Set(snapshot.nodes.map((n) => n.id));
    const ids = new Set<string>();
    for (const c of visibleConnections) {
      ids.add(c.sourceNodeId);
      ids.add(c.targetNodeId);
    }
    for (const n of snapshot.nodes) {
      if (n.riskState !== 'normal') ids.add(n.id);
    }
    return ids;
  }, [snapshot.nodes, visibleConnections, filterMode]);

  const selectedNode = useMemo(
    () => snapshot.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [snapshot.nodes, selectedNodeId]
  );

  const selectedConnection = useMemo(
    () => snapshot.connections.find((c) => c.id === selectedConnectionId) ?? null,
    [snapshot.connections, selectedConnectionId]
  );

  const nodeAlerts = useMemo(() => {
    if (!selectedNode) return [];
    return alerts.filter((a) => selectedNode.associatedAlertIds.includes(a.id));
  }, [selectedNode, alerts]);

  return (
    <div className="soc-panel rounded-xl overflow-hidden flex flex-col h-full">
      {/* Header Bar */}
      <div className="px-4 py-3 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-slate-900/55">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-[#BEF264]/12 border border-[#BEF264]/30 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4 text-[#BEF264]" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-semibold text-[#F1F5F9] tracking-wide">
              Interactive Network Topology
            </h2>
            <p className="text-[11px] text-[#94A3B8]">
              {snapshot.nodes.length} nodes · {visibleConnections.length} communication paths · Click any host or vector to inspect
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
              snapshot.isDemo
                ? 'border-[#F59E0B]/35 bg-[#F59E0B]/12 text-amber-200'
                : 'border-[#34D399]/35 bg-[#34D399]/12 text-[#34D399]'
            }`}
          >
            {snapshot.isDemo ? 'DEMO DATA' : 'LIVE TELEMETRY'}
          </span>

          <div className="inline-flex rounded-lg border border-white/12 bg-slate-800/50 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-md transition-colors duration-150 ${
                filterMode === 'all'
                  ? 'bg-[#BEF264]/18 text-[#ECFCCB] font-semibold'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              All Paths
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('threats')}
              className={`px-2.5 py-1 rounded-md transition-colors duration-150 ${
                filterMode === 'threats'
                  ? 'bg-[#F87171]/20 text-red-200 font-semibold'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Threats Only
            </button>
          </div>

          <div className="inline-flex items-center rounded-lg border border-white/12 bg-slate-800/50">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.8, Math.round((z - 0.1) * 10) / 10))}
              aria-label="Zoom out topology"
              className="p-1.5 text-[#94A3B8] hover:text-white transition-colors duration-150"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[10px] font-mono tabular-nums text-slate-200 font-medium">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.3, Math.round((z + 0.1) * 10) / 10))}
              aria-label="Zoom in topology"
              className="p-1.5 text-[#94A3B8] hover:text-white transition-colors duration-150"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {onViewAllTopology && (
            <button
              type="button"
              onClick={onViewAllTopology}
              className="px-2.5 py-1 rounded-lg border border-[#BEF264]/35 bg-[#BEF264]/12 text-[11px] font-medium text-[#ECFCCB] hover:bg-[#BEF264]/20 transition-colors duration-150"
            >
              Expand View
            </button>
          )}
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative soc-grid-bg overflow-x-auto">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 68% 58% at 50% 48%, rgba(52, 211, 153, 0.08) 0%, rgba(129, 140, 248, 0.11) 42%, rgba(7, 11, 18, 0.45) 85%)',
          }}
          aria-hidden="true"
        />

        <div className="min-w-[740px] relative">
          <svg
            viewBox="0 0 980 455"
            className={`w-full ${compact ? 'h-[360px] lg:h-[405px]' : 'h-[440px] lg:h-[480px]'} select-none`}
            role="img"
            aria-label="Interactive SOC Network Topology Map"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'center center',
              transition: 'transform 160ms ease-out',
            }}
          >
            <defs>
              {(['normal', 'suspicious', 'high', 'critical', 'disconnected'] as TopologyRiskState[]).map(
                (state) => (
                  <marker
                    key={state}
                    id={`arrow-${state}`}
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill={RISK_STROKE[state]} />
                  </marker>
                )
              )}
              <filter id="nodeGlowLime" x="-35%" y="-35%" width="170%" height="170%">
                <feDropShadow dx="0" dy="2" stdDeviation="4" floodColor="#BEF264" floodOpacity="0.28" />
              </filter>
              <filter id="nodeGlowViolet" x="-35%" y="-35%" width="170%" height="170%">
                <feDropShadow dx="0" dy="2" stdDeviation="4.5" floodColor="#818CF8" floodOpacity="0.34" />
              </filter>
              <filter id="nodeGlowOrange" x="-35%" y="-35%" width="170%" height="170%">
                <feDropShadow dx="0" dy="2" stdDeviation="4.5" floodColor="#FB923C" floodOpacity="0.36" />
              </filter>
              <filter id="nodeGlowRed" x="-35%" y="-35%" width="170%" height="170%">
                <feDropShadow dx="0" dy="2" stdDeviation="5.5" floodColor="#F87171" floodOpacity="0.48" />
              </filter>
            </defs>

            {/* Zone Guides */}
            <g opacity="0.96">
              <rect x="28" y="24" width="204" height="404" rx="12" fill="rgba(15, 23, 42, 0.52)" stroke="rgba(248, 113, 113, 0.30)" strokeDasharray="4 4" />
              <text x="42" y="44" className="fill-[#94A3B8] text-[10px] font-mono font-medium uppercase tracking-wider">
                External / Untrusted
              </text>

              <rect x="242" y="24" width="282" height="404" rx="12" fill="rgba(15, 23, 42, 0.48)" stroke="rgba(129, 140, 248, 0.32)" strokeDasharray="4 4" />
              <text x="256" y="44" className="fill-[#94A3B8] text-[10px] font-mono font-medium uppercase tracking-wider">
                Perimeter &amp; DMZ Tier
              </text>

              <rect x="534" y="24" width="312" height="404" rx="12" fill="rgba(15, 23, 42, 0.52)" stroke="rgba(190, 242, 100, 0.30)" strokeDasharray="4 4" />
              <text x="548" y="44" className="fill-[#94A3B8] text-[10px] font-mono font-medium uppercase tracking-wider">
                Core Subnets &amp; Endpoints
              </text>

              <rect x="856" y="24" width="104" height="404" rx="12" fill="rgba(15, 23, 42, 0.52)" stroke="rgba(248, 113, 113, 0.30)" strokeDasharray="4 4" />
              <text x="866" y="44" className="fill-[#94A3B8] text-[9.5px] font-mono font-medium uppercase tracking-wider">
                Egress / C2
              </text>
            </g>

            {/* Communication Edges */}
            {visibleConnections.map((conn, idx) => {
              const src = nodeById.get(conn.sourceNodeId);
              const dst = nodeById.get(conn.targetNodeId);
              if (!src || !dst) return null;

              const stroke = RISK_STROKE[conn.riskState];
              const isSelected = selectedConnectionId === conn.id;
              const isThreat = conn.classification !== 'BENIGN';

              const mx = (src.x + dst.x) / 2;
              const my = (src.y + dst.y) / 2 + ((idx % 2 === 0 ? -1 : 1) * 14);

              const dx = dst.x - src.x;
              const dy = dst.y - src.y;
              const dist = Math.hypot(dx, dy) || 1;
              const endX = dst.x - (dx / dist) * 28;
              const endY = dst.y - (dy / dist) * 28;
              const startX = src.x + (dx / dist) * 26;
              const startY = src.y + (dy / dist) * 26;

              const d = `M ${startX.toFixed(1)} ${startY.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`;

              return (
                <g
                  key={conn.id}
                  className="cursor-pointer group"
                  onClick={() => {
                    setSelectedConnectionId(conn.id);
                    setSelectedNodeId(null);
                  }}
                >
                  <path d={d} fill="none" stroke="transparent" strokeWidth="16" />
                  {/* Subtle connection halo for crisp legibility over grid */}
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeOpacity={isSelected ? 0.34 : isThreat ? 0.20 : 0.10}
                    strokeWidth={isSelected ? 7 : isThreat ? 5 : 3.5}
                    className="transition-opacity duration-150 group-hover:opacity-90"
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeOpacity={isSelected ? 1 : isThreat ? 0.94 : 0.62}
                    strokeWidth={isSelected ? 3 : isThreat ? 2.2 : 1.5}
                    markerEnd={`url(#arrow-${conn.riskState})`}
                    className={isThreat ? 'topology-flow-line-fast' : 'topology-flow-line'}
                  />
                  {isThreat && (
                    <g transform={`translate(${mx}, ${my})`}>
                      <rect
                        x="-28"
                        y="-9.5"
                        width="56"
                        height="17"
                        rx="4.5"
                        fill="rgba(15, 23, 42, 0.92)"
                        stroke={stroke}
                        strokeOpacity="0.82"
                      />
                      <text
                        x="0"
                        y="2"
                        textAnchor="middle"
                        className="font-mono text-[8px] font-semibold"
                        fill={stroke}
                      >
                        {conn.classification}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Host / Device Nodes */}
            {snapshot.nodes.map((node) => {
              if (!visibleNodeIds.has(node.id)) return null;
              const stroke = RISK_STROKE[node.riskState];
              const isSelected = selectedNodeId === node.id;
              const hasAlerts = node.associatedAlertIds.length > 0;
              const isThreatNode =
                node.riskState === 'critical' ||
                node.riskState === 'high' ||
                node.riskState === 'suspicious';
              const filterId =
                node.riskState === 'critical'
                  ? 'url(#nodeGlowRed)'
                  : node.riskState === 'high'
                    ? 'url(#nodeGlowOrange)'
                    : node.riskState === 'suspicious'
                      ? 'url(#nodeGlowViolet)'
                      : 'url(#nodeGlowLime)';

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer group"
                  onClick={() => {
                    setSelectedNodeId(node.id);
                    setSelectedConnectionId(null);
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={`Inspect topology node ${node.hostname} (${node.ip}), risk ${RISK_LABEL[node.riskState]}`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedNodeId(node.id);
                      setSelectedConnectionId(null);
                    }
                  }}
                >
                  {/* Hover halo ring */}
                  <circle
                    r="29"
                    fill={stroke}
                    fillOpacity="0.09"
                    stroke={stroke}
                    strokeWidth="1"
                    strokeOpacity="0.45"
                    className="opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                  />

                  {/* Highlight ring for threat nodes */}
                  {isThreatNode && !isSelected && (
                    <circle
                      r="27"
                      fill="none"
                      stroke={stroke}
                      strokeWidth="1.15"
                      strokeOpacity="0.42"
                    />
                  )}

                  {isSelected && (
                    <circle
                      r="32"
                      fill="none"
                      stroke={stroke}
                      strokeWidth="1.6"
                      strokeDasharray="4 3"
                      opacity="0.98"
                    />
                  )}
                  <circle
                    r="23"
                    fill="rgba(15, 23, 42, 0.92)"
                    stroke={stroke}
                    strokeWidth={isSelected ? 2.5 : isThreatNode ? 2.0 : 1.7}
                    filter={filterId}
                  />
                  <foreignObject x="-10" y="-10" width="20" height="20">
                    <div className="w-5 h-5 flex items-center justify-center">
                      {renderNodeIcon(node.deviceType, stroke)}
                    </div>
                  </foreignObject>

                  {hasAlerts && (
                    <g transform="translate(17, -17)">
                      <circle r="8.5" fill="#F87171" stroke="#070B12" strokeWidth="1.6" />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        className="fill-[#070B12] font-mono text-[8.5px] font-bold tabular-nums"
                      >
                        {node.associatedAlertIds.length}
                      </text>
                    </g>
                  )}

                  <text
                    x="0"
                    y="35"
                    textAnchor="middle"
                    className="fill-[#F1F5F9] text-[10px] font-semibold"
                  >
                    {node.hostname}
                  </text>
                  <text
                    x="0"
                    y="46"
                    textAnchor="middle"
                    className="fill-[#94A3B8] font-mono text-[8.5px]"
                  >
                    {node.ip}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Legend Strip */}
      <div className="px-4 py-2.5 border-t border-white/[0.08] bg-slate-900/55 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-300">
        <div className="flex flex-wrap items-center gap-4">
          {(['normal', 'suspicious', 'high', 'critical', 'disconnected'] as TopologyRiskState[]).map(
            (state) => (
              <span key={state} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs inline-block shadow-xs"
                  style={{
                    backgroundColor: RISK_STROKE[state],
                    boxShadow: `0 0 8px ${RISK_STROKE[state]}66`,
                  }}
                  aria-hidden="true"
                />
                <span className="font-medium text-slate-200">{RISK_LABEL[state]}</span>
              </span>
            )
          )}
        </div>
        <span className="font-mono text-[10px] text-[#94A3B8]">
          Passive visibility · Click nodes or vectors for details
        </span>
      </div>

      {/* Node / Connection Inspector Panel */}
      {(selectedNode || selectedConnection) && (
        <div className="p-4 border-t border-white/[0.08] bg-slate-900/55 space-y-3" data-testid="topology-inspector">
          <div className="flex items-start justify-between gap-3">
            {selectedNode ? (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-semibold text-[#F1F5F9]">
                    {selectedNode.hostname}
                  </span>
                  <span className="font-mono text-xs text-[#BEF264]">{selectedNode.ip}</span>
                  <span className={`text-xs font-medium ${RISK_TEXT_CLASS[selectedNode.riskState]}`}>
                    · {RISK_LABEL[selectedNode.riskState]}
                  </span>
                </div>
                <div className="text-xs text-[#94A3B8] mt-0.5 capitalize">
                  Device Type: {selectedNode.deviceType} · Subnet: {selectedNode.subnet}
                </div>
              </div>
            ) : selectedConnection ? (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#F1F5F9]">
                    {selectedConnection.sourceIp} → {selectedConnection.destinationIp}:{selectedConnection.destinationPort}
                  </span>
                  <span className={`text-xs font-medium ${RISK_TEXT_CLASS[selectedConnection.riskState]}`}>
                    · {selectedConnection.classification}
                  </span>
                </div>
                <div className="text-xs text-[#94A3B8] mt-0.5">
                  Protocol: {selectedConnection.protocol} · Last observed {selectedConnection.lastObservedAt.slice(0, 19).replace('T', ' ')} UTC
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setSelectedNodeId(null);
                setSelectedConnectionId(null);
              }}
              aria-label="Close topology inspector"
              className="p-1 text-[#94A3B8] hover:text-white hover:bg-white/[0.08] rounded-lg transition-colors duration-150"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedNode && (
            <>
              <div className={`grid grid-cols-2 sm:grid-cols-3 ${compact ? '' : 'lg:grid-cols-6'} gap-3 pt-1`}>
                <div className="rounded-lg soc-subpanel px-3 py-2">
                  <div className="text-[10px] text-[#94A3B8] uppercase">Threat Score</div>
                  <div className={`font-mono text-sm font-semibold tabular-nums ${RISK_TEXT_CLASS[selectedNode.riskState]}`}>
                    {selectedNode.threatScore}/100
                  </div>
                </div>
                <div className="rounded-lg soc-subpanel px-3 py-2">
                  <div className="text-[10px] text-[#94A3B8] uppercase">Traffic Volume</div>
                  <div className="font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
                    {formatBytesCompact(selectedNode.trafficBytes)}
                  </div>
                </div>
                <div className="rounded-lg soc-subpanel px-3 py-2">
                  <div className="text-[10px] text-[#94A3B8] uppercase">Flows</div>
                  <div className="font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
                    {selectedNode.flowCount}
                  </div>
                </div>
                <div className="rounded-lg soc-subpanel px-3 py-2">
                  <div className="text-[10px] text-[#94A3B8] uppercase">Open Ports</div>
                  <div className="font-mono text-xs text-slate-200">
                    {selectedNode.openPorts.length > 0 ? selectedNode.openPorts.join(', ') : 'None observed'}
                  </div>
                </div>
                <div className="rounded-lg soc-subpanel px-3 py-2">
                  <div className="text-[10px] text-[#94A3B8] uppercase">Protocols</div>
                  <div className="font-mono text-xs text-slate-200">
                    {selectedNode.protocols.length > 0 ? selectedNode.protocols.join(', ') : '—'}
                  </div>
                </div>
                <div className="rounded-lg soc-subpanel px-3 py-2">
                  <div className="text-[10px] text-[#94A3B8] uppercase">Last Observed</div>
                  <div className="font-mono text-xs text-slate-200 whitespace-nowrap">
                    {selectedNode.lastObservedAt.slice(11, 19)} UTC
                  </div>
                </div>
              </div>

              {nodeAlerts.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-medium text-slate-300">
                    Associated Security Alerts ({nodeAlerts.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {nodeAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className="rounded-lg border border-[#F87171]/25 bg-[#F87171]/10 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#F1F5F9] truncate">{alert.title}</div>
                          <div className="text-[11px] font-mono text-slate-300 truncate">
                            {alert.category} · {alert.severity.toUpperCase()} · {alert.sourceIp} → {alert.destinationIp}
                          </div>
                        </div>
                        {onInspectAlert && (
                          <button
                            type="button"
                            onClick={() => onInspectAlert(alert)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#818CF8]/20 border border-[#818CF8]/35 text-[11px] font-medium text-indigo-200 hover:bg-[#818CF8]/30 transition-colors duration-150 shrink-0"
                          >
                            <Bot className="w-3 h-3" aria-hidden="true" />
                            AI Triage
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {selectedConnection && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-lg soc-subpanel px-3 py-2">
                <div className="text-[10px] text-[#94A3B8] uppercase">Flows</div>
                <div className="font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
                  {selectedConnection.flowCount}
                </div>
              </div>
              <div className="rounded-lg soc-subpanel px-3 py-2">
                <div className="text-[10px] text-[#94A3B8] uppercase">Packets</div>
                <div className="font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
                  {selectedConnection.packetCount.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg soc-subpanel px-3 py-2">
                <div className="text-[10px] text-[#94A3B8] uppercase">Bytes Transferred</div>
                <div className="font-mono text-sm font-semibold text-[#F1F5F9] tabular-nums">
                  {formatBytesCompact(selectedConnection.bytesTotal)}
                </div>
              </div>
              <div className="rounded-lg soc-subpanel px-3 py-2">
                <div className="text-[10px] text-[#94A3B8] uppercase">State</div>
                <div className={`text-xs font-semibold ${RISK_TEXT_CLASS[selectedConnection.riskState]}`}>
                  {RISK_LABEL[selectedConnection.riskState]}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
