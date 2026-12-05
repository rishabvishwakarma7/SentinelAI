import { useMemo } from 'react';
import { ArrowRight, Globe2, ShieldAlert, Target } from 'lucide-react';
import { AttackDistributionChart } from '../components/charts/SocCharts.tsx';
import { SeverityIndicator } from '../components/SeverityLabel.tsx';
import type { NavPageId, NetworkFlow, SecurityAlert } from '../types/sentinel.ts';
import { computeThreatIntelSummary } from '../utils/securityLogic.ts';

interface ThreatIntelligencePageProps {
  flows: NetworkFlow[];
  alerts: SecurityAlert[];
  realSensorCount: number;
  onNavigate: (page: NavPageId, queryHint?: string) => void;
}

export function ThreatIntelligencePage({
  flows,
  alerts,
  realSensorCount,
  onNavigate,
}: ThreatIntelligencePageProps) {
  const isDemo = realSensorCount === 0;
  const summary = useMemo(
    () => computeThreatIntelSummary(flows, alerts),
    [flows, alerts]
  );

  const criticalAlerts = useMemo(
    () => alerts.filter((a) => a.severity === 'critical' || a.severity === 'high'),
    [alerts]
  );

  return (
    <div className="space-y-6">
      <div className="soc-panel-violet rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-[#818CF8]" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-[#F1F5F9]">
              Threat Intelligence &amp; Adversary Profiling
            </h2>
          </div>
          <p className="text-xs text-[#94A3B8]">
            Observed hostile source indicators, targeted internal hosts, and active MITRE ATT&amp;CK correlations.{' '}
            <span className={isDemo ? 'text-[#F59E0B] font-medium' : 'text-[#34D399] font-medium'}>
              {isDemo ? 'DEMO DATA Scope (0 Sensors Connected)' : 'Live Observed Indicators'}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('network-topology')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full soc-btn-lime whitespace-nowrap shrink-0"
        >
          Inspect Attack Paths on Topology
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Top Attackers + Targeted Hosts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-6 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Top Attacking Source IPs
            </h3>
            <span className="text-[11px] font-mono text-[#94A3B8]">
              {summary.topAttackingIps.length} observed sources
            </span>
          </div>

          <div className="soc-table-shell overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                  <th className="py-2.5 px-3.5">Source IP</th>
                  <th className="py-2.5 px-3.5">Max Severity</th>
                  <th className="py-2.5 px-3.5">Categories</th>
                  <th className="py-2.5 px-3.5 text-right">Threat Flows</th>
                  <th className="py-2.5 px-3.5 text-right">Alerts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07] text-xs">
                {summary.topAttackingIps.map((item) => (
                  <tr key={item.ip} className="hover:bg-slate-800/50 transition-colors duration-150">
                    <td className="py-3 px-3.5 font-mono text-[#BEF264] font-medium whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate('security-alerts', item.ip)}
                        className="hover:underline text-left"
                      >
                        {item.ip}
                      </button>
                    </td>
                    <td className="py-3 px-3.5">
                      <SeverityIndicator severity={item.highestSeverity} />
                    </td>
                    <td className="py-3 px-3.5 text-slate-300">{item.categories.join(', ')}</td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-slate-200">
                      {item.threatFlows}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-[#F87171]">
                      {item.alertCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="xl:col-span-6 soc-panel rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
              Most Targeted Internal Hosts
            </h3>
            <span className="text-[11px] font-mono text-[#94A3B8]">
              {summary.mostTargetedHosts.length} exposed targets
            </span>
          </div>

          <div className="soc-table-shell overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                  <th className="py-2.5 px-3.5">Destination Host</th>
                  <th className="py-2.5 px-3.5">Targeted Ports</th>
                  <th className="py-2.5 px-3.5 text-right">Threat Flows</th>
                  <th className="py-2.5 px-3.5 text-right">Alerts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.07] text-xs">
                {summary.mostTargetedHosts.map((host) => (
                  <tr key={host.ip} className="hover:bg-slate-800/50 transition-colors duration-150">
                    <td className="py-3 px-3.5 font-mono font-medium text-[#F1F5F9] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onNavigate('security-alerts', host.ip)}
                        className="hover:text-[#BEF264] hover:underline text-left transition-colors"
                      >
                        {host.ip}
                      </button>
                    </td>
                    <td className="py-3 px-3.5 font-mono text-[#818CF8]">
                      {host.portsTargeted.length > 0 ? host.portsTargeted.join(', ') : '—'}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums text-slate-200">
                      {host.inboundThreatFlows}
                    </td>
                    <td className="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-[#F59E0B]">
                      {host.alertCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Attack Categories + Active MITRE + High/Critical Threat Indicators */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 soc-panel rounded-xl p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
            Active Attack Category Distribution
          </h3>
          <AttackDistributionChart
            items={summary.topAttackCategories}
            onSelectCategory={() => onNavigate('threat-detection')}
          />
        </section>

        <section className="lg:col-span-7 soc-panel-violet rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#818CF8]" aria-hidden="true" />
              <h3 className="font-display text-sm font-semibold text-[#F1F5F9]">
                Active MITRE ATT&amp;CK Correlations &amp; Indicators
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('mitre-attack')}
              className="text-xs font-medium text-[#BEF264] hover:text-[#ECFCCB] transition-colors"
            >
              Open Full Matrix
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {summary.activeMitreTechniques.map((tech) => (
              <button
                key={tech.techniqueId}
                type="button"
                onClick={() => onNavigate('security-alerts', tech.techniqueId)}
                className="soc-subpanel soc-card-interactive text-left rounded-lg hover:border-[#818CF8]/55 hover:bg-slate-800/65 p-3.5 space-y-1"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-[#818CF8] font-semibold">{tech.techniqueId}</span>
                  <span className="text-[#94A3B8] tabular-nums">{tech.alertCount} alert(s)</span>
                </div>
                <div className="text-xs font-medium text-[#F1F5F9]">{tech.name}</div>
                <div className="text-[11px] text-[#94A3B8]">Tactic: {tech.tactic}</div>
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-white/[0.08] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <ShieldAlert className="w-3.5 h-3.5 text-[#F87171]" aria-hidden="true" />
              High &amp; Critical Threat Indicators ({criticalAlerts.length})
            </div>
            <div className="divide-y divide-white/[0.07] text-xs">
              {criticalAlerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.id}
                  className="py-2.5 px-2 -mx-2 rounded-md hover:bg-slate-800/45 transition-colors duration-150 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#F1F5F9] truncate">{alert.title}</div>
                    <div className="font-mono text-[11px] text-[#94A3B8] truncate">
                      {alert.sourceIp} → {alert.destinationIp}:{alert.destinationPort} · {alert.mitreTechniqueId ?? 'Unmapped'}
                    </div>
                  </div>
                  <SeverityIndicator severity={alert.severity} />
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
