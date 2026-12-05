import { useState } from 'react';
import { RefreshCw, Search, Server, ServerOff } from 'lucide-react';
import { ML_REFERENCE_CATALOG } from '../data/demoData.ts';
import {
  ATTACK_CATEGORIES,
  type AttackCategory,
  type MlModelInfo,
  type MlServiceHealth,
} from '../types/sentinel.ts';

interface MlModelsPageProps {
  mlHealth: MlServiceHealth | null;
  models: MlModelInfo[];
  loading: boolean;
  onRefresh: () => void;
}

function formatMetric(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Unavailable';
  return `${(value <= 1 ? value * 100 : value).toFixed(2)}%`;
}

export function MlModelsPage({
  mlHealth,
  models,
  loading,
  onRefresh,
}: MlModelsPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<AttackCategory | 'ALL'>('ALL');

  const displayModels =
    mlHealth?.connected && models.length > 0 ? models : ML_REFERENCE_CATALOG;

  const filteredModels = displayModels.filter((m) => {
    if (categoryFilter !== 'ALL' && !m.supportedCategories.includes(categoryFilter)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.framework.toLowerCase().includes(q) ||
      m.version.toLowerCase().includes(q) ||
      (m.modelType?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <div className="space-y-6">
      {/* Live FastAPI Health Card */}
      <section className="soc-panel rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {mlHealth?.connected ? (
            <Server className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <ServerOff className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-slate-100">
              External Python FastAPI ML Service
            </h2>
            <p className="text-xs text-slate-400">
              Endpoint: <code className="text-[#D9F99D] font-medium">{mlHealth?.serviceUrl ?? 'http://localhost:8000'}</code> ·{' '}
              Status:{' '}
              <span className={mlHealth?.connected ? 'text-emerald-300 font-medium' : 'text-amber-300 font-medium'}>
                {mlHealth?.connected ? 'Connected' : 'Detection Engine Disconnected'}
              </span>
              {typeof mlHealth?.latencyMs === 'number' && (
                <>
                  {' '}· Probe latency: <span className="font-mono tabular-nums text-slate-200">{mlHealth.latencyMs}ms</span>
                </>
              )}
              {mlHealth?.version && (
                <>
                  {' '}· Version: <span className="font-mono text-slate-200">{mlHealth.version}</span>
                </>
              )}
            </p>
            {mlHealth?.error && (
              <p className="text-xs text-slate-400">{mlHealth.error}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-white/12 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] hover:text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Check Service Health
        </button>
      </section>

      {/* Model Catalog & Telemetry Metrics */}
      <section className="soc-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Detection Models &amp; Validation Metrics
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {mlHealth?.connected && models.length > 0
                ? 'Live metadata queried from GET /api/v1/models.'
                : 'Showing SentinelAI architecture catalog (XGBoost, Isolation Forest, Rule Engine). Precision, Recall, F1, and False Positive Rate display Unavailable while external FastAPI is disconnected.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" aria-hidden="true" />
              <input
                type="text"
                aria-label="Filter ML models"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search model or framework..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg soc-input"
              />
            </div>
            <select
              aria-label="Filter models by attack category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as AttackCategory | 'ALL')}
              className="px-2.5 py-1.5 text-xs rounded-lg soc-input"
            >
              <option value="ALL">All Categories</option>
              {ATTACK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="soc-table-shell overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] font-medium text-[#94A3B8]">
                <th className="py-2.5 px-3.5">Model / Type</th>
                <th className="py-2.5 px-3">Version</th>
                <th className="py-2.5 px-3">Last Trained</th>
                <th className="py-2.5 px-3 text-right">Precision</th>
                <th className="py-2.5 px-3 text-right">Recall</th>
                <th className="py-2.5 px-3 text-right">F1 Score</th>
                <th className="py-2.5 px-3 text-right">FPR</th>
                <th className="py-2.5 px-3.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.07] text-xs">
              {filteredModels.map((m) => (
                <tr key={m.id} className="hover:bg-slate-800/50 transition-colors duration-150">
                  <td className="py-2.5 px-3.5">
                    <div className="font-medium text-[#F1F5F9]">{m.name}</div>
                    <div className="text-[11px] text-[#94A3B8]">
                      {m.modelType ?? m.framework} · {m.supportedCategories.join(', ')}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">{m.version}</td>
                  <td className="py-2.5 px-3 font-mono text-[#94A3B8] whitespace-nowrap">
                    {m.lastTrainedAt ?? 'Unavailable'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                    {formatMetric(m.precision)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                    {formatMetric(m.recall)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                    {formatMetric(m.f1Score)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-200">
                    {formatMetric(m.falsePositiveRate)}
                  </td>
                  <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                    <span
                      className={
                        m.status === 'loaded'
                          ? 'text-[#34D399] font-medium'
                          : 'text-[#F59E0B] font-medium'
                      }
                    >
                      {m.status === 'loaded' ? 'Active' : 'Disconnected'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pipeline & Service Architecture Contracts */}
      <section className="soc-panel-violet rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">
            External Detection &amp; Ingestion Contracts
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Typed REST, Zeek sensor ingestion, PostgreSQL archival, and Redis Stream architecture contracts.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="soc-subpanel rounded-lg p-4 space-y-2">
            <div className="font-mono text-[#D9F99D] font-semibold">POST /api/v1/analyze/pcap</div>
            <p className="text-slate-300 leading-relaxed">
              Multipart upload (<code className="text-slate-100 font-medium">file</code>, <code className="text-slate-100 font-medium">org_id</code>).
              Returns <code className="text-slate-100 font-medium">packet_count</code>, <code className="text-slate-100 font-medium">flow_count</code>,{' '}
              <code className="text-slate-100 font-medium">classifications</code>, <code className="text-slate-100 font-medium">anomalies</code>, and <code className="text-slate-100 font-medium">flagged_flows</code>.
            </p>
          </div>
          <div className="soc-subpanel rounded-lg p-4 space-y-2">
            <div className="font-mono text-[#D9F99D] font-semibold">POST /api/v1/detect/flow</div>
            <p className="text-slate-300 leading-relaxed">
              JSON flow feature vector inference returning <code className="text-slate-100 font-medium">classification</code>,{' '}
              <code className="text-slate-100 font-medium">confidence</code>, and <code className="text-slate-100 font-medium">anomaly_score</code>.
            </p>
          </div>
          <div className="soc-subpanel rounded-lg p-4 space-y-2">
            <div className="font-mono text-indigo-300 font-semibold">Zeek Collector &amp; Redis Streams</div>
            <p className="text-slate-300 leading-relaxed">
              Ingest contract (<code className="text-slate-100 font-medium">ZeekSensorIngestContract</code>) forwards{' '}
              <code className="text-slate-100 font-medium">conn.log / http.log / dns.log</code> to{' '}
              <code className="text-slate-100 font-medium">POST /api/sensors/ingest</code> backed by Redis Streams (<code className="text-slate-100 font-medium">RedisStreamContract</code>).
            </p>
          </div>
          <div className="soc-subpanel rounded-lg p-4 space-y-2">
            <div className="font-mono text-indigo-300 font-semibold">PostgreSQL Retention Schema</div>
            <p className="text-slate-300 leading-relaxed">
              High-volume telemetry contract (<code className="text-slate-100 font-medium">PostgresPersistenceContract</code>) spans{' '}
              <code className="text-slate-100 font-medium">network_flows, security_alerts, incidents, pcap_jobs, sensors, audit_logs</code>.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
