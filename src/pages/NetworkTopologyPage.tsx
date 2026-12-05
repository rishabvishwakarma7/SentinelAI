import { useMemo, useState } from 'react';
import { Bot, Network, Search, ShieldAlert } from 'lucide-react';
import { NetworkTopologyCanvas } from '../components/topology/NetworkTopologyCanvas.tsx';
import type {
  NavPageId,
  NetworkFlow,
  NetworkSensor,
  SecurityAlert,
  TopologyRiskState,
} from '../types/sentinel.ts';
import {
  buildTopologySnapshot,
  formatBytesCompact,
} from '../utils/securityLogic.ts';

interface NetworkTopologyPageProps {
  flows: NetworkFlow[];
  alerts: SecurityAlert[];
  sensors: NetworkSensor[];
  realSensorCount: number;
  onNavigate: (page: NavPageId, queryHint?: string) => void;
  onInvestigateAlert: (alert: SecurityAlert) => void;
}

const RISK_FILTER_LABELS: Array<{ id: TopologyRiskState | 'all'; label: string }> = [
  { id: 'all', label: 'All Hosts' },
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High Risk' },
  { id: 'suspicious', label: 'Suspicious' },
  { id: 'normal', label: 'Normal' },
];

export function NetworkTopologyPage({
  flows,
  alerts,
  sensors,
  realSensorCount,
  onNavigate,
  onInvestigateAlert,
}: NetworkTopologyPageProps) {
  const isDemo = realSensorCount === 0;
  const [riskFilter, setRiskFilter] = useState<TopologyRiskState | 'all'>('all');
  const [search, setSearch] = useState('');

  const snapshot = useMemo(
    () => buildTopologySnapshot(flows, alerts, sensors, isDemo),
    [flows, alerts, sensors, isDemo]
  );

  const riskCounts = useMemo(() => {
    return {
      total: snapshot.nodes.length,
      critical: snapshot.nodes.filter((n) => n.riskState === 'critical').length,
      high: snapshot.nodes.filter((n) => n.riskState === 'high').length,
      suspicious: snapshot.nodes.filter((n) => n.riskState === 'suspicious').length,
      paths: snapshot.connections.length,
    };
  }, [snapshot]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.nodes
      .filter((node) => {
        if (riskFilter !== 'all' && node.riskState !== riskFilter) return false;
        if (!q) return true;
        return (
          node.hostname.toLowerCase().includes(q) ||
          node.ip.toLowerCase().includes(q) ||
          node.subnet.toLowerCase().includes(q) ||
          node.deviceType.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.threatScore - a.threatScore || b.trafficBytes - a.trafficBytes);
  }, [snapshot.nodes, riskFilter, search]);

  return (
    <div className="space-y-6">
      {/* Topology Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="soc-panel-lime soc-card-interactive rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Discovered Nodes</span>
            <Network className="w-4 h-4 text-[#BEF264]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums text-[#F1F5F9]">
            {riskCounts.total}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            {isDemo ? 'DEMO DATA · 3 Tiers' : 'Observed Active Hosts'}
          </div>
        </div>

        <div className="soc-panel-success soc-card-interactive rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Active Vectors</span>
            <span className="text-[11px] font-mono font-semibold text-[#34D399]">FLOW MAP</span>
          </div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums text-[#BEF264]">
            {riskCounts.paths}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            Aggregated source-to-target links
          </div>
        </div>

        <div className="soc-panel-danger soc-card-interactive rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Critical / High Hosts</span>
            <ShieldAlert className="w-4 h-4 text-[#F87171]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums text-red-200">
            {riskCounts.critical + riskCounts.high}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            {riskCounts.critical} critical · {riskCounts.high} high risk
          </div>
        </div>

        <div className="soc-panel-violet soc-card-interactive rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Suspicious Nodes</span>
            <span className="text-[11px] font-mono font-semibold text-[#818CF8]">WATCH</span>
          </div>
          <div className="mt-1.5 text-2xl font-display font-semibold tabular-nums text-indigo-200">
            {riskCounts.suspicious}
          </div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">
            Anomalous or scan-correlated endpoints
          </div>
        </div>
      </section>

      {/* Full-Width Interactive Topology Canvas */}
      <NetworkTopologyCanvas
        snapshot={snapshot}
        alerts={alerts}
        compact={false}
        onInspectAlert={onInvestigateAlert}
      />

      {/* Host & Risk Inventory */}
      <section className="soc-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-100">
              Topology Host &amp; Endpoint Inventory
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Click any IP to cross-filter Security Alerts or pivot directly to AI Security Analyst triage.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search topology hosts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Host, IP, subnet..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
              />
            </div>

            <div className="inline-flex flex-wrap gap-1 rounded-lg border border-white/12 bg-slate-800/45 p-0.5">
              {RISK_FILTER_LABELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRiskFilter(item.id)}
                  className={`px-2.5 py-1 text-[11px] rounded transition-colors ${
                    riskFilter === item.id
                      ? 'bg-[#BEF264]/20 text-[#ECFCCB] font-semibold'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="soc-table-shell overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                <th className="py-2.5 px-3.5">Hostname / IP</th>
                <th className="py-2.5 px-3">Type &amp; Subnet</th>
                <th className="py-2.5 px-3">Risk State</th>
                <th className="py-2.5 px-3 text-right">Threat Score</th>
                <th className="py-2.5 px-3">Open Ports</th>
                <th className="py-2.5 px-3 text-right">Volume</th>
                <th className="py-2.5 px-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] text-xs">
              {filteredNodes.map((node) => {
                const matchedAlert = alerts.find((a) => node.associatedAlertIds.includes(a.id));
                const riskClass =
                  node.riskState === 'critical'
                    ? 'text-[#F87171]'
                    : node.riskState === 'high'
                      ? 'text-orange-300'
                      : node.riskState === 'suspicious'
                        ? 'text-[#818CF8]'
                        : node.riskState === 'disconnected'
                          ? 'text-[#94A3B8]'
                          : 'text-[#BEF264]';
                return (
                  <tr key={node.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                    <td className="py-2.5 px-3.5">
                      <div className="font-medium text-[#F1F5F9]">{node.hostname}</div>
                      <div className="font-mono text-[11px] text-[#BEF264]">{node.ip}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="capitalize text-slate-300">{node.deviceType}</div>
                      <div className="text-[11px] text-[#94A3B8]">{node.subnet}</div>
                    </td>
                    <td className={`py-2.5 px-3 font-medium capitalize ${riskClass}`}>
                      {node.riskState}
                    </td>
                    <td className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${riskClass}`}>
                      {node.threatScore}/100
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-300">
                      {node.openPorts.length > 0 ? node.openPorts.join(', ') : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {formatBytesCompact(node.trafficBytes)} ({node.flowCount} flows)
                    </td>
                    <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('security-alerts', node.ip)}
                          className="text-xs text-slate-300 hover:text-[#BEF264] underline"
                        >
                          Alerts ({node.associatedAlertIds.length})
                        </button>
                        {matchedAlert && (
                          <button
                            type="button"
                            onClick={() => onInvestigateAlert(matchedAlert)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#818CF8]/20 border border-[#818CF8]/35 text-[11px] font-medium text-indigo-200 hover:bg-[#818CF8]/30 transition-colors"
                          >
                            <Bot className="w-3 h-3" aria-hidden="true" />
                            AI Triage
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
